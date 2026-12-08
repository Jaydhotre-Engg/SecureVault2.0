"""
One-time migration: add `status` column to custody_events table.
Run from D:\Pro_Projects\SecureVault\backend:
    uv run python migrate_add_status.py
"""
import sys
import os

# Ensure the backend app package is importable
sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy import text
from app.database import engine


def run():
    with engine.connect() as conn:
        # Check if column already exists (idempotent)
        try:
            # SQLite: PRAGMA table_info; Postgres/MySQL: information_schema
            result = conn.execute(text("PRAGMA table_info(custody_events)"))
            cols = [row[1] for row in result.fetchall()]
            if "status" in cols:
                print("Column 'status' already exists — skipping migration.")
                return
        except Exception:
            # Not SQLite — try the ALTER directly
            pass

        try:
            conn.execute(
                text("ALTER TABLE custody_events ADD COLUMN status VARCHAR NOT NULL DEFAULT 'ACCEPTED'")
            )
            conn.commit()
            print("Migration complete: added 'status' column to custody_events (default='ACCEPTED').")
        except Exception as e:
            print(f"Migration failed or column already exists: {e}")


if __name__ == "__main__":
    run()
