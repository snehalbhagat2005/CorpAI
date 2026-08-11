import sqlite3, uuid
from datetime import datetime
from pathlib import Path

DB_PATH = "corpai.db"

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn

def init_db():
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id           TEXT PRIMARY KEY,
            username     TEXT UNIQUE NOT NULL,
            email        TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role         TEXT NOT NULL DEFAULT 'employee',
            created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_login   TEXT
        );

        CREATE TABLE IF NOT EXISTS documents (
            id           TEXT PRIMARY KEY,
            user_id      TEXT NOT NULL,
            filename     TEXT NOT NULL,
            file_type    TEXT,
            file_size    INTEGER DEFAULT 0,
            chunk_count  INTEGER DEFAULT 0,
            uploaded_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            tags         TEXT DEFAULT '',
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS chat_sessions (
            id           TEXT PRIMARY KEY,
            user_id      TEXT NOT NULL,
            title        TEXT NOT NULL DEFAULT 'New chat',
            created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS messages (
            id           TEXT PRIMARY KEY,
            session_id   TEXT NOT NULL,
            role         TEXT NOT NULL CHECK(role IN ('user','assistant')),
            content      TEXT NOT NULL,
            sources      TEXT DEFAULT '[]',
            confidence   REAL DEFAULT 0.0,
            feedback     INTEGER DEFAULT 0,
            created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
        );

        CREATE TABLE IF NOT EXISTS usage_stats (
            id           TEXT PRIMARY KEY,
            user_id      TEXT NOT NULL,
            action       TEXT NOT NULL,
            meta         TEXT DEFAULT '{}',
            created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_docs_user     ON documents(user_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_user ON chat_sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_messages_sess ON messages(session_id);
        CREATE INDEX IF NOT EXISTS idx_usage_user    ON usage_stats(user_id);
    """)
    conn.commit()
    conn.close()

def log_usage(user_id: str, action: str, meta: dict = None):
    import json
    conn = get_db()
    conn.execute(
        "INSERT INTO usage_stats (id, user_id, action, meta) VALUES (?,?,?,?)",
        (str(uuid.uuid4()), user_id, action, json.dumps(meta or {}))
    )
    conn.commit()
    conn.close()
