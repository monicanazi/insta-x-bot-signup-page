from typing import List, Optional, Tuple

from instaxbot.config import MAX_RAG_CHUNKS, RAG_CONFIDENCE_THRESHOLD


_embedding_model = None


def _get_embedding_model():
    global _embedding_model
    if _embedding_model is None:
        from sentence_transformers import SentenceTransformer
        from instaxbot.config import EMBEDDING_MODEL
        _embedding_model = SentenceTransformer(EMBEDDING_MODEL)
    return _embedding_model


_customer_indexes: dict = {}


def _get_customer_index(key_id: str):
    if key_id in _customer_indexes:
        return _customer_indexes[key_id]
    import os
    import faiss
    from instaxbot.config import FAISS_INDEX_PATH
    index_path = os.path.join(FAISS_INDEX_PATH, key_id, "faiss.index")
    meta_path = os.path.join(FAISS_INDEX_PATH, key_id, "metadata.txt")
    if os.path.exists(index_path) and os.path.exists(meta_path):
        index = faiss.read_index(index_path)
        with open(meta_path, "r", encoding="utf-8") as f:
            metadata = [line.rstrip("\n") for line in f if line.strip()]
        _customer_indexes[key_id] = {"index": index, "metadata": metadata}
        return _customer_indexes[key_id]
    return None


_default_index = None
_default_metadata = []


def load_default_kb():
    global _default_index, _default_metadata
    if _default_index is not None:
        return True
    import os
    import faiss
    from instaxbot.config import FAISS_INDEX_PATH
    index_path = os.path.join(FAISS_INDEX_PATH, "__default__", "faiss.index")
    meta_path = os.path.join(FAISS_INDEX_PATH, "__default__", "metadata.txt")
    if os.path.exists(index_path) and os.path.exists(meta_path):
        _default_index = faiss.read_index(index_path)
        with open(meta_path, "r", encoding="utf-8") as f:
            _default_metadata = [line.rstrip("\n") for line in f if line.strip()]
        return True
    return False


def retrieve(query: str, key_id: str = "", top_k: int = None) -> List[Tuple[str, float]]:
    import numpy as np
    if top_k is None:
        top_k = MAX_RAG_CHUNKS
    model = _get_embedding_model()
    query_vec = model.encode([query], normalize_embeddings=True)
    query_vec = np.array(query_vec).astype("float32")
    results = []

    customer_data = _get_customer_index(key_id) if key_id else None
    if customer_data:
        index = customer_data["index"]
        metadata = customer_data["metadata"]
        if index.ntotal > 0:
            distances, indices = index.search(query_vec, min(top_k, index.ntotal))
            for d, idx in zip(distances[0], indices[0]):
                if idx >= 0 and idx < len(metadata):
                    score = float(1.0 / (1.0 + d))
                    results.append((metadata[idx], score))

    if not results or results[0][1] < RAG_CONFIDENCE_THRESHOLD:
        if load_default_kb() and _default_index and _default_index.ntotal > 0:
            distances, indices = _default_index.search(query_vec, min(top_k, _default_index.ntotal))
            for d, idx in zip(distances[0], indices[0]):
                if idx >= 0 and idx < len(_default_metadata):
                    score = float(1.0 / (1.0 + d))
                    results.append((_default_metadata[idx], score))

    seen = set()
    unique = []
    for text, score in results:
        if text not in seen:
            seen.add(text)
            unique.append((text, score))

    unique.sort(key=lambda x: x[1], reverse=True)
    return unique[:top_k]
