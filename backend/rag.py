import os
from functools import lru_cache
from langchain_community.vectorstores import Chroma
from langchain_ollama import OllamaEmbeddings, OllamaLLM
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document

CHROMA_PATH  = "chroma_store"
OLLAMA_BASE  = "http://localhost:11434"

SYSTEM_PROMPT = (
    "You are a precise corporate document assistant. "
    "You answer ONLY using the context provided below — never from your own training knowledge. "
    "If the answer is not in the provided context, respond with exactly: "
    "'I could not find that information in the uploaded documents.' "
    "Always cite which document your answer comes from. "
    "Format answers clearly using bullet points where appropriate."
)

@lru_cache(maxsize=1)
def get_embeddings():
    return OllamaEmbeddings(
        model="nomic-embed-text",
        base_url=OLLAMA_BASE,
    )

@lru_cache(maxsize=1)
def get_llm():
    return OllamaLLM(
        model="llama3.2:1b",
        base_url=OLLAMA_BASE,
        temperature=0.05,
        system=SYSTEM_PROMPT,
    )

def _safe_invoke(prompt: str) -> str:
    try:
        return get_llm().invoke(prompt)
    except Exception as e:
        msg = str(e).lower()
        if "more system memory" in msg or "not enough memory" in msg:
            return (
                "I could not run the local AI model because system memory is low. "
                "Please close other apps or use a smaller Ollama model."
            )
        return "I could not process this request right now. Please try again."

def get_vectorstore(user_id: str) -> Chroma:
    return Chroma(
        collection_name=f"user_{user_id}",
        embedding_function=get_embeddings(),
        persist_directory=CHROMA_PATH,
    )

def ingest_document(text: str, filename: str, user_id: str, doc_id: str) -> int:
    """Chunk text, embed it, and store in ChromaDB. Returns chunk count."""
    if not text or len(text.strip()) < 20:
        return 0

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=800,
        chunk_overlap=120,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = splitter.split_text(text)
    if not chunks:
        return 0

    docs = [
        Document(
            page_content=chunk,
            metadata={
                "source":  filename,
                "doc_id":  doc_id,
                "chunk":   i,
                "user_id": user_id,
            },
        )
        for i, chunk in enumerate(chunks)
    ]

    vs = get_vectorstore(user_id)
    vs.add_documents(docs)
    return len(chunks)

def delete_document(doc_id: str, user_id: str):
    """Remove all chunks for a document from ChromaDB."""
    try:
        vs = get_vectorstore(user_id)
        vs.delete(where={"doc_id": doc_id})
    except Exception:
        pass

def query_rag(question: str, user_id: str, k: int = 5) -> tuple[str, list, float]:
    """
    Returns: (answer_text, sources_list, confidence_score)
    sources_list items: {file, chunk, score, preview}
    """
    vs      = get_vectorstore(user_id)
    results = vs.similarity_search_with_relevance_scores(question, k=k)

    if not results:
        return "I could not find any relevant information in your uploaded documents.", [], 0.0

    ctx_parts, sources, total_score = [], [], 0.0
    for doc, score in results:
        if score > 0.25:
            ctx_parts.append(
                f"[Source: {doc.metadata['source']}]\n{doc.page_content}"
            )
            sources.append({
                "file":    doc.metadata["source"],
                "chunk":   doc.metadata.get("chunk", 0),
                "score":   round(score, 3),
                "preview": doc.page_content[:220],
            })
            total_score += score

    if not ctx_parts:
        return (
            "I could not find sufficiently relevant information in your uploaded documents. "
            "Try rephrasing your question or uploading more documents.",
            [], 0.0
        )

    confidence = total_score / len(ctx_parts)
    context    = "\n\n---\n\n".join(ctx_parts)

    prompt = f"""CONTEXT FROM DOCUMENTS:
{context}

QUESTION: {question}

INSTRUCTIONS:
- Answer using ONLY the context above
- Cite which document each piece of information comes from
- Use bullet points if listing multiple items
- If the answer spans multiple documents, synthesise clearly
- If not found in context, say so explicitly

ANSWER:"""

    answer = _safe_invoke(prompt)
    return answer, sources, confidence


def summarise_document(filename: str, user_id: str) -> str:
    vs      = get_vectorstore(user_id)
    results = vs.similarity_search(
        "summary introduction overview purpose key points main topics",
        k=8,
        filter={"source": filename},
    )
    if not results:
        return f"Could not find content for '{filename}' in your document store."

    context = "\n\n".join(d.page_content for d in results)
    prompt  = (
        f"Summarise the document '{filename}' in exactly 5 clear bullet points. "
        f"Each bullet should be one sentence. Be specific and factual.\n\n"
        f"CONTENT:\n{context}\n\nSUMMARY (5 bullet points):"
    )
    return _safe_invoke(prompt)


def extract_action_items(user_id: str) -> str:
    vs      = get_vectorstore(user_id)
    results = vs.similarity_search(
        "action items tasks deadlines responsibilities due date must do pending follow up",
        k=10,
    )
    if not results:
        return "No action items or tasks found in your documents."

    context = "\n\n".join(
        f"[{d.metadata['source']}]: {d.page_content}" for d in results
    )
    prompt = (
        "Extract ALL action items, tasks, and deadlines from the documents below.\n"
        "Format each as: - [FILENAME] Task description (Deadline: date if mentioned)\n"
        "If no deadline is mentioned, omit it. Group by document.\n\n"
        f"CONTENT:\n{context}\n\nACTION ITEMS:"
    )
    return _safe_invoke(prompt)


def compare_documents(file1: str, file2: str, user_id: str, aspect: str) -> str:
    vs = get_vectorstore(user_id)
    r1 = vs.similarity_search(aspect, k=5, filter={"source": file1})
    r2 = vs.similarity_search(aspect, k=5, filter={"source": file2})

    if not r1:
        return f"Could not find content for '{file1}'."
    if not r2:
        return f"Could not find content for '{file2}'."

    c1 = "\n".join(d.page_content for d in r1)
    c2 = "\n".join(d.page_content for d in r2)

    prompt = (
        f"Compare these two documents on: {aspect}\n\n"
        f"DOCUMENT 1 — {file1}:\n{c1}\n\n"
        f"DOCUMENT 2 — {file2}:\n{c2}\n\n"
        "Provide a structured comparison:\n"
        "**Similarities:**\n"
        "**Key differences:**\n"
        "**Recommendation / Insight:**"
    )
    return _safe_invoke(prompt)
