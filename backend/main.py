import os, uuid, json
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Response, Cookie
from fastapi.middleware.cors import CORSMiddleware
from fpdf import FPDF

from database  import get_db, init_db, log_usage
from auth      import (
    hash_password, verify_password,
    create_access_token, create_refresh_token, decode_token,
    get_current_user, require_admin, require_manager_or_above,
    set_refresh_cookie, clear_refresh_cookie,
)
from models    import (
    RegisterRequest, LoginRequest,
    CreateSessionRequest, RenameSessionRequest,
    ChatRequest, FeedbackRequest,
    SummariseRequest, CompareRequest, UpdateRoleRequest,
)
from parsers   import extract_text, is_supported
from rag       import (
    ingest_document, delete_document,
    query_rag, summarise_document,
    extract_action_items, compare_documents,
)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)
init_db()

app = FastAPI(title="CorpAI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tighten to React URL in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ══════════════════════════════════════════════════════════════════════════════
# AUTH ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.post("/api/auth/register", status_code=201)
def register(body: RegisterRequest, response: Response):
    import sqlite3

    username = (body.username or "").strip().lower() or f"user_{uuid.uuid4().hex[:6]}"
    email = (body.email or "").strip().lower() or f"{username}@prototype.local"
    password = (body.password or "").strip() or "pass1234"

    conn = get_db()
    try:
        uid = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO users (id, username, email, password_hash, role) VALUES (?,?,?,?,?)",
            (uid, username, email, hash_password(password), "employee"),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        # Prototype mode: if already exists, continue with the existing user.
        row = conn.execute(
            "SELECT * FROM users WHERE username=? OR email=?",
            (username, email),
        ).fetchone()
        if not row:
            raise HTTPException(400, "Could not create account")
        uid = row["id"]
        username = row["username"]
        email = row["email"]
    finally:
        user = conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        conn.close()

    token_data = {
        "uid":      user["id"],
        "username": user["username"],
        "email":    user["email"],
        "role":     user["role"],
    }
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)
    set_refresh_cookie(response, refresh_token)

    return {
        "message": "Account ready",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "email": user["email"],
            "role": user["role"],
        },
    }


@app.post("/api/auth/login")
def login(body: LoginRequest, response: Response):
    conn = get_db()
    user = conn.execute(
        "SELECT * FROM users WHERE username = ?", (body.username.lower(),)
    ).fetchone()
    conn.close()

    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid username or password")

    # Update last_login
    conn = get_db()
    conn.execute("UPDATE users SET last_login=? WHERE id=?",
                 (datetime.utcnow().isoformat(), user["id"]))
    conn.commit(); conn.close()

    token_data = {
        "uid":      user["id"],
        "username": user["username"],
        "email":    user["email"],
        "role":     user["role"],
    }
    access_token  = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)
    set_refresh_cookie(response, refresh_token)

    log_usage(user["id"], "login")
    return {
        "access_token": access_token,
        "token_type":   "bearer",
        "user": {
            "id":       user["id"],
            "username": user["username"],
            "email":    user["email"],
            "role":     user["role"],
        },
    }


@app.post("/api/auth/refresh")
def refresh(response: Response, refresh_token: str = Cookie(None)):
    if not refresh_token:
        raise HTTPException(401, "No refresh token provided")
    payload = decode_token(refresh_token)
    if payload.get("type") != "refresh":
        raise HTTPException(401, "Invalid refresh token")
    new_access = create_access_token({
        "uid":      payload["uid"],
        "username": payload["username"],
        "email":    payload["email"],
        "role":     payload["role"],
    })
    return {"access_token": new_access}


@app.post("/api/auth/logout")
def logout(response: Response):
    clear_refresh_cookie(response)
    return {"message": "Logged out"}


@app.get("/api/auth/me")
def get_me(user=Depends(get_current_user)):
    conn = get_db()
    row  = conn.execute("SELECT * FROM users WHERE id=?", (user["uid"],)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "User not found")
    return {
        "id":         row["id"],
        "username":   row["username"],
        "email":      row["email"],
        "role":       row["role"],
        "created_at": row["created_at"],
        "last_login": row["last_login"],
    }

# ══════════════════════════════════════════════════════════════════════════════
# DOCUMENT ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.post("/api/documents/upload", status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    user=Depends(get_current_user),
):
    if not is_supported(file.filename):
        raise HTTPException(400, f"Unsupported file type: {Path(file.filename).suffix}")

    # Save file
    safe_name = Path(file.filename).name
    save_path = os.path.join(UPLOAD_DIR, f"{user['uid']}_{safe_name}")
    content   = await file.read()
    with open(save_path, "wb") as f:
        f.write(content)

    # Extract + ingest
    text       = extract_text(save_path, file.filename)
    doc_id     = str(uuid.uuid4())
    chunk_cnt  = ingest_document(text, file.filename, user["uid"], doc_id)

    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO documents (id, user_id, filename, file_type, file_size, chunk_count) "
            "VALUES (?,?,?,?,?,?)",
            (doc_id, user["uid"], file.filename,
             Path(file.filename).suffix.lower(),
             len(content), chunk_cnt),
        )
        conn.commit()
    except Exception:
        raise HTTPException(400, f"'{file.filename}' is already uploaded")
    finally:
        conn.close()

    log_usage(user["uid"], "upload", {"filename": file.filename, "chunks": chunk_cnt})
    return {
        "id":          doc_id,
        "filename":    file.filename,
        "file_type":   Path(file.filename).suffix.lower(),
        "chunk_count": chunk_cnt,
        "file_size":   len(content),
        "uploaded_at": datetime.utcnow().isoformat(),
    }


@app.get("/api/documents")
def list_documents(user=Depends(get_current_user)):
    conn = get_db()
    if user["role"] == "admin":
        rows = conn.execute(
            """SELECT d.*, u.username FROM documents d
               JOIN users u ON d.user_id = u.id
               ORDER BY d.uploaded_at DESC"""
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM documents WHERE user_id=? ORDER BY uploaded_at DESC",
            (user["uid"],),
        ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.delete("/api/documents/{doc_id}")
def delete_doc(doc_id: str, user=Depends(get_current_user)):
    conn = get_db()
    row  = conn.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found")
    if user["role"] != "admin" and row["user_id"] != user["uid"]:
        raise HTTPException(403, "Cannot delete another user's document")

    conn.execute("DELETE FROM documents WHERE id=?", (doc_id,))
    conn.commit(); conn.close()
    delete_document(doc_id, row["user_id"])

    # Remove physical file
    safe_name = Path(row["filename"]).name
    path      = os.path.join(UPLOAD_DIR, f"{row['user_id']}_{safe_name}")
    try:
        os.remove(path)
    except FileNotFoundError:
        pass

    log_usage(user["uid"], "delete_doc", {"doc_id": doc_id})
    return {"deleted": True}


@app.post("/api/documents/summarise")
def summarise(body: SummariseRequest, user=Depends(get_current_user)):
    result = summarise_document(body.filename, user["uid"])
    log_usage(user["uid"], "summarise", {"filename": body.filename})
    return {"result": result}


@app.post("/api/documents/compare")
def compare(body: CompareRequest, user=Depends(get_current_user)):
    result = compare_documents(body.file1, body.file2, user["uid"], body.aspect)
    log_usage(user["uid"], "compare", {"file1": body.file1, "file2": body.file2})
    return {"result": result}


@app.post("/api/documents/extract-actions")
def extract_actions(user=Depends(get_current_user)):
    result = extract_action_items(user["uid"])
    log_usage(user["uid"], "extract_actions")
    return {"result": result}

# ══════════════════════════════════════════════════════════════════════════════
# CHAT SESSION ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/api/sessions")
def list_sessions(user=Depends(get_current_user)):
    conn = get_db()
    rows = conn.execute(
        "SELECT * FROM chat_sessions WHERE user_id=? ORDER BY updated_at DESC",
        (user["uid"],),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.post("/api/sessions", status_code=201)
def create_session(body: CreateSessionRequest, user=Depends(get_current_user)):
    sid  = str(uuid.uuid4())
    now  = datetime.utcnow().isoformat()
    conn = get_db()
    conn.execute(
        "INSERT INTO chat_sessions (id, user_id, title, created_at, updated_at) VALUES (?,?,?,?,?)",
        (sid, user["uid"], body.title, now, now),
    )
    conn.commit(); conn.close()
    return {"id": sid, "title": body.title, "created_at": now, "updated_at": now}


@app.patch("/api/sessions/{sid}")
def rename_session(sid: str, body: RenameSessionRequest, user=Depends(get_current_user)):
    conn = get_db()
    conn.execute(
        "UPDATE chat_sessions SET title=? WHERE id=? AND user_id=?",
        (body.title, sid, user["uid"]),
    )
    conn.commit(); conn.close()
    return {"updated": True}


@app.delete("/api/sessions/{sid}")
def delete_session(sid: str, user=Depends(get_current_user)):
    conn = get_db()
    conn.execute("DELETE FROM messages WHERE session_id=?", (sid,))
    conn.execute(
        "DELETE FROM chat_sessions WHERE id=? AND user_id=?",
        (sid, user["uid"]),
    )
    conn.commit(); conn.close()
    return {"deleted": True}


@app.get("/api/sessions/{sid}/messages")
def get_messages(sid: str, user=Depends(get_current_user)):
    conn = get_db()
    # Verify session belongs to user
    sess = conn.execute(
        "SELECT id FROM chat_sessions WHERE id=? AND user_id=?",
        (sid, user["uid"]),
    ).fetchone()
    if not sess:
        raise HTTPException(404, "Session not found")
    rows = conn.execute(
        "SELECT * FROM messages WHERE session_id=? ORDER BY created_at",
        (sid,),
    ).fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict(r)
        try:
            d["sources"] = json.loads(d["sources"])
        except Exception:
            d["sources"] = []
        result.append(d)
    return result


@app.post("/api/sessions/{sid}/chat")
def chat(sid: str, body: ChatRequest, user=Depends(get_current_user)):
    conn = get_db()
    sess = conn.execute(
        "SELECT * FROM chat_sessions WHERE id=? AND user_id=?",
        (sid, user["uid"]),
    ).fetchone()
    if not sess:
        raise HTTPException(404, "Session not found")

    # Save user message
    mid_u = str(uuid.uuid4())
    now   = datetime.utcnow().isoformat()
    conn.execute(
        "INSERT INTO messages (id, session_id, role, content, created_at) VALUES (?,?,?,?,?)",
        (mid_u, sid, "user", body.message, now),
    )

    # Auto-title session from first message
    existing = conn.execute(
        "SELECT COUNT(*) FROM messages WHERE session_id=?", (sid,)
    ).fetchone()[0]
    if existing == 1:
        title = body.message[:45] + ("…" if len(body.message) > 45 else "")
        conn.execute(
            "UPDATE chat_sessions SET title=?, updated_at=? WHERE id=?",
            (title, now, sid),
        )
    else:
        conn.execute(
            "UPDATE chat_sessions SET updated_at=? WHERE id=?", (now, sid)
        )
    conn.commit(); conn.close()

    # RAG query
    answer, sources, confidence = query_rag(body.message, user["uid"])

    # Save assistant message
    mid_a = str(uuid.uuid4())
    conn  = get_db()
    conn.execute(
        "INSERT INTO messages (id, session_id, role, content, sources, confidence, created_at) "
        "VALUES (?,?,?,?,?,?,?)",
        (mid_a, sid, "assistant", answer, json.dumps(sources), confidence, now),
    )
    conn.commit(); conn.close()

    log_usage(user["uid"], "query", {"session_id": sid})
    return {
        "id":         mid_a,
        "role":       "assistant",
        "content":    answer,
        "sources":    sources,
        "confidence": confidence,
        "created_at": now,
    }


@app.post("/api/messages/{mid}/feedback")
def message_feedback(mid: str, body: FeedbackRequest, user=Depends(get_current_user)):
    conn = get_db()
    conn.execute("UPDATE messages SET feedback=? WHERE id=?", (body.value, mid))
    conn.commit(); conn.close()
    return {"updated": True}


@app.get("/api/sessions/{sid}/export")
def export_chat(sid: str, user=Depends(get_current_user)):
    conn = get_db()
    sess = conn.execute(
        "SELECT * FROM chat_sessions WHERE id=? AND user_id=?",
        (sid, user["uid"]),
    ).fetchone()
    if not sess:
        raise HTTPException(404, "Session not found")
    msgs = conn.execute(
        "SELECT * FROM messages WHERE session_id=? ORDER BY created_at",
        (sid,),
    ).fetchall()
    conn.close()

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, f"CorpAI Chat Export", ln=True)
    pdf.set_font("Helvetica", "", 11)
    pdf.cell(0, 7, f"Session: {sess['title']}", ln=True)
    pdf.cell(0, 6, f"Exported: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}", ln=True)
    pdf.ln(4)

    for msg in msgs:
        role = "You" if msg["role"] == "user" else "CorpAI"
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(0, 7, f"{role}  —  {msg['created_at'][:16]}", ln=True)
        pdf.set_font("Helvetica", "", 9)
        safe = msg["content"].encode("latin-1", "replace").decode("latin-1")
        pdf.multi_cell(0, 5, safe[:2000])
        pdf.ln(2)

    from fastapi.responses import Response as FastAPIResponse
    return FastAPIResponse(
        content=bytes(pdf.output()),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=chat_{sid[:8]}.pdf"},
    )

# ══════════════════════════════════════════════════════════════════════════════
# ADMIN ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/api/admin/stats")
def admin_stats(admin=Depends(require_admin)):
    conn = get_db()
    stats = {
        "total_users":    conn.execute("SELECT COUNT(*) FROM users").fetchone()[0],
        "total_docs":     conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0],
        "total_sessions": conn.execute("SELECT COUNT(*) FROM chat_sessions").fetchone()[0],
        "total_queries":  conn.execute("SELECT COUNT(*) FROM usage_stats WHERE action='query'").fetchone()[0],
        "total_uploads":  conn.execute("SELECT COUNT(*) FROM usage_stats WHERE action='upload'").fetchone()[0],
        "pos_feedback":   conn.execute("SELECT COUNT(*) FROM messages WHERE feedback=1").fetchone()[0],
        "neg_feedback":   conn.execute("SELECT COUNT(*) FROM messages WHERE feedback=-1").fetchone()[0],
    }
    conn.close()
    return stats


@app.get("/api/admin/users")
def admin_list_users(admin=Depends(require_admin)):
    conn = get_db()
    rows = conn.execute(
        """SELECT u.id, u.username, u.email, u.role, u.created_at, u.last_login,
                  COUNT(DISTINCT d.id)  AS docs,
                  COUNT(DISTINCT s.id)  AS sessions,
                  COUNT(DISTINCT us.id) AS actions
           FROM users u
           LEFT JOIN documents d    ON d.user_id  = u.id
           LEFT JOIN chat_sessions s ON s.user_id = u.id
           LEFT JOIN usage_stats us  ON us.user_id = u.id
           GROUP BY u.id
           ORDER BY actions DESC"""
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.patch("/api/admin/users/{uid}/role")
def update_user_role(uid: str, body: UpdateRoleRequest, admin=Depends(require_admin)):
    conn = get_db()
    conn.execute("UPDATE users SET role=? WHERE id=?", (body.role, uid))
    conn.commit(); conn.close()
    return {"updated": True}


@app.delete("/api/admin/users/{uid}")
def delete_user(uid: str, admin=Depends(require_admin)):
    if uid == admin["uid"]:
        raise HTTPException(400, "Cannot delete your own account")
    conn = get_db()
    conn.execute("DELETE FROM messages WHERE session_id IN "
                 "(SELECT id FROM chat_sessions WHERE user_id=?)", (uid,))
    conn.execute("DELETE FROM chat_sessions WHERE user_id=?", (uid,))
    conn.execute("DELETE FROM documents WHERE user_id=?", (uid,))
    conn.execute("DELETE FROM usage_stats WHERE user_id=?", (uid,))
    conn.execute("DELETE FROM users WHERE id=?", (uid,))
    conn.commit(); conn.close()
    return {"deleted": True}


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/api/health")
def health():
    return {"status": "ok", "version": "1.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
