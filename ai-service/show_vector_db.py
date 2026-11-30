"""Show what is stored in the ChromaDB vector database (for the demo / viva).

    python show_vector_db.py                 # summary + a few stored records
    python show_vector_db.py "lost earphones" # semantic search for any text
"""
import sys

import chromadb

import config

client = chromadb.PersistentClient(path=config.CHROMA_PATH)
print("ChromaDB folder :", config.CHROMA_PATH)
print("Collections     :", [c.name for c in client.list_collections()])

col = client.get_collection(config.CHROMA_COLLECTION)
print("Collection      :", col.name, "| distance metric:", col.metadata.get("hnsw:space"))
print("Records stored  :", col.count())

data = col.get(limit=3, include=["documents", "metadatas", "embeddings"])
for i in range(len(data["ids"])):
    emb = data["embeddings"][i]
    print("\n--- record id", data["ids"][i], "---")
    print("metadata  :", data["metadatas"][i])
    print("document  :", data["documents"][i][:120], "...")
    print(f"embedding : {len(emb)} numbers -> [{', '.join(f'{x:.3f}' for x in emb[:6])}, ...]")

if len(sys.argv) > 1:
    text = " ".join(sys.argv[1:])
    print(f'\nSemantic search for: "{text}" (FOUND items only)')
    res = col.query(query_texts=[text], n_results=5, where={"report_type": "FOUND"})
    for rid, dist, doc in zip(res["ids"][0], res["distances"][0], res["documents"][0]):
        print(f"  report #{rid:>3}  similarity {1 - dist:.2f}  {doc[:70]}")
