"""ChromaDB access layer (database #2: vector database for semantic matching).

Each report is stored as a document whose text is the item description.
ChromaDB turns the text into a 384-dimension embedding (all-MiniLM-L6-v2)
and indexes it with HNSW, so "dark Android mobile with a dog wallpaper"
finds "black OnePlus phone, lock screen shows a golden retriever" even
though the two texts share almost no words.
"""
import chromadb

import config

_client = None


def _collection():
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(path=config.CHROMA_PATH)
    return _client.get_or_create_collection(
        config.CHROMA_COLLECTION, metadata={"hnsw:space": "cosine"}
    )


def build_document(report):
    """Text that gets embedded. Location/date are left to the SQL rule score."""
    parts = [report["title"] + ".", report["description"]]
    for label, key in (("Colour", "color"), ("Brand", "brand"),
                       ("Marks", "identifying_marks"), ("Category", "category")):
        if report.get(key):
            parts.append(f"{label}: {report[key]}.")
    return " ".join(parts)


def upsert_report(report):
    _collection().upsert(
        ids=[str(report["report_id"])],
        documents=[build_document(report)],
        metadatas=[{
            "report_id": report["report_id"],
            "report_type": report["report_type"],
            "category_id": report["category_id"],
            "location_id": report["location_id"],
        }],
    )


def upsert_many(reports):
    if not reports:
        return
    _collection().upsert(
        ids=[str(r["report_id"]) for r in reports],
        documents=[build_document(r) for r in reports],
        metadatas=[{
            "report_id": r["report_id"],
            "report_type": r["report_type"],
            "category_id": r["category_id"],
            "location_id": r["location_id"],
        } for r in reports],
    )


def search(text, k=5, report_type=None):
    """Return [(report_id, similarity 0..1)] ordered by similarity."""
    col = _collection()
    total = col.count()
    if total == 0:
        return []
    res = col.query(
        query_texts=[text],
        n_results=min(k, total),
        where={"report_type": report_type} if report_type else None,
    )
    ids = res["ids"][0]
    dists = res["distances"][0]
    # cosine distance -> similarity, clamped to [0, 1]
    return [(int(i), max(0.0, min(1.0, 1.0 - d))) for i, d in zip(ids, dists)]


def sample(limit=5):
    """A few stored records with (the start of) their embedding, for the demo page."""
    col = _collection()
    res = col.get(limit=limit, include=["documents", "metadatas", "embeddings"])
    out = []
    for i, doc, meta, emb in zip(res["ids"], res["documents"], res["metadatas"], res["embeddings"]):
        out.append({"id": i, "document": doc, "metadata": meta,
                    "dimensions": len(emb), "embedding_head": [round(float(x), 4) for x in emb[:8]]})
    return out


def delete_report(report_id):
    _collection().delete(ids=[str(report_id)])


def count():
    return _collection().count()


def reset():
    global _client
    _collection()
    _client.delete_collection(config.CHROMA_COLLECTION)
