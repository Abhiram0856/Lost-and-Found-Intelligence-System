"""Configuration for the AI (vector) service.

Every credential comes from environment variables, loaded from the .env file in
the project root. Nothing secret is written in the source code.
"""
import os
import sys

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BASE_DIR)
load_dotenv(os.path.join(PROJECT_DIR, ".env"))


def required(name):
    value = os.getenv(name)
    if not value:
        sys.exit(f"Missing environment variable {name}. Copy .env.example to .env and fill it in.")
    return value


# 1) SQL database - MySQL 8 (source of truth). The app connects with a
#    least-privilege account (DB_USER), never with root.
DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_NAME = os.getenv("DB_NAME", "lost_found")
DB_USER = required("DB_USER")
DB_PASSWORD = required("DB_PASSWORD")

# 2) Vector database - ChromaDB (embedded, stored on disk)
CHROMA_PATH = os.getenv("CHROMA_PATH") or os.path.join(BASE_DIR, "chroma_data")
CHROMA_COLLECTION = "lost_found_items"
EMBEDDING_MODEL = "all-MiniLM-L6-v2"   # ChromaDB default ONNX model, 384 dimensions

# Shared secret: the Next.js API must send it in the X-API-Key header
AI_SERVICE_KEY = required("AI_SERVICE_KEY")
AI_SERVICE_PORT = int(os.getenv("AI_SERVICE_PORT", "5001"))

# Matching engine tuning
MATCH_TOP_K = 5              # candidates fetched from the vector DB
MATCH_THRESHOLD = 0.60       # minimum final score to store a suggestion
SEMANTIC_WEIGHT = 0.7        # must match the generated column matches.final_score
RULE_WEIGHT = 0.3
