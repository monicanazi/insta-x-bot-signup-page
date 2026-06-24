import os
import hashlib
import tempfile
from pathlib import Path
from typing import List, Optional

from instaxbot.config import FAISS_INDEX_PATH, EMBEDDING_MODEL


_embedding_model = None
_multi_processor = None


def _get_embedding_model():
    global _embedding_model, _multi_processor
    if _embedding_model is None:
        from sentence_transformers import SentenceTransformer
        _embedding_model = SentenceTransformer(EMBEDDING_MODEL)
        try:
            _multi_processor = None
        except Exception:
            pass
    return _embedding_model


_faiss_indexes: dict = {}


def _get_faiss_index(key_id: str):
    if key_id in _faiss_indexes:
        return _faiss_indexes[key_id]
    import faiss
    import numpy as np
    index_path = os.path.join(FAISS_INDEX_PATH, key_id, "faiss.index")
    meta_path = os.path.join(FAISS_INDEX_PATH, key_id, "metadata.txt")
    if os.path.exists(index_path) and os.path.exists(meta_path):
        index = faiss.read_index(index_path)
        with open(meta_path, "r", encoding="utf-8") as f:
            metadata = [line.rstrip("\n") for line in f if line.strip()]
        _faiss_indexes[key_id] = {"index": index, "metadata": metadata}
        return _faiss_indexes[key_id]
    return None


def _save_faiss_index(key_id: str, index, metadata: List[str]):
    import faiss
    index_dir = os.path.join(FAISS_INDEX_PATH, key_id)
    os.makedirs(index_dir, exist_ok=True)
    faiss.write_index(index, os.path.join(index_dir, "faiss.index"))
    with open(os.path.join(index_dir, "metadata.txt"), "w", encoding="utf-8") as f:
        for line in metadata:
            f.write(line + "\n")
    _faiss_indexes[key_id] = {"index": index, "metadata": metadata}


def chunk_text(text: str, max_chars: int = 500, overlap: int = 50) -> List[str]:
    paragraphs = text.split("\n")
    chunks = []
    current = ""
    for para in paragraphs:
        para = para.strip()
        if not para:
            continue
        if len(current) + len(para) < max_chars:
            current += para + " "
        else:
            if current:
                chunks.append(current.strip())
            current = para + " "
    if current:
        chunks.append(current.strip())
    if overlap > 0 and len(chunks) > 1:
        merged = []
        for i, c in enumerate(chunks):
            if i > 0:
                prev_tail = chunks[i - 1][-overlap:]
                c = prev_tail + " " + c
            merged.append(c)
        chunks = merged
    return chunks


def ingest_file(key_id: str, file_content: str, filename: str = ""):
    import numpy as np
    import faiss
    model = _get_embedding_model()
    chunks = chunk_text(file_content)
    if not chunks:
        return {"chunks": 0, "error": "No content to index"}
    existing = _get_faiss_index(key_id)
    if existing:
        index = existing["index"]
        metadata = existing["metadata"]
    else:
        dim = model.get_sentence_embedding_dimension()
        index = faiss.IndexFlatL2(dim)
        metadata = []
    embeddings = model.encode(chunks, normalize_embeddings=True)
    index.add(np.array(embeddings).astype("float32"))
    metadata.extend(chunks)
    _save_faiss_index(key_id, index, metadata)
    return {"chunks": len(chunks), "total": index.ntotal}


def delete_namespace(key_id: str):
    import shutil
    index_dir = os.path.join(FAISS_INDEX_PATH, key_id)
    if os.path.exists(index_dir):
        shutil.rmtree(index_dir)
    _faiss_indexes.pop(key_id, None)


def list_namespaces():
    base = Path(FAISS_INDEX_PATH)
    if not base.exists():
        return []
    return [d.name for d in base.iterdir() if d.is_dir() and (d / "faiss.index").exists()]
