"""Health and admin endpoints."""
from __future__ import annotations

import os
import sqlite3
import threading

from fastapi import APIRouter, Depends

from .. import db, importer, paths, transcribe

router = APIRouter(prefix="/api", tags=["admin"])


@router.get("/health")
def health(conn: sqlite3.Connection = Depends(db.get_db)) -> dict:
    version = conn.execute("SELECT MAX(version) FROM schema_version").fetchone()[0]
    return {"ok": True, "time": db.now_iso(), "schema_version": version,
            "app": "ielts-prep", "version": paths.version(), "installed": paths.INSTALLED,
            "importing": importer.status()["running"]}


@router.post("/admin/reimport")
def reimport(wait: bool = False) -> dict:
    if wait:
        return {"started": True, **importer.run_import()}
    return {"started": importer.start_background()}


@router.post("/admin/shutdown")
def shutdown() -> dict:
    """Quit the app: the server runs in the background, so closing the window alone leaves it on."""
    threading.Timer(0.6, os._exit, args=(0,)).start()
    return {"ok": True}


@router.get("/admin/status")
def admin_status(conn: sqlite3.Connection = Depends(db.get_db)) -> dict:
    return {"counts": importer.counts(conn), "import": importer.status(),
            "transcriber": transcribe.model_info(),
            "ai_queue": {r[0]: r[1] for r in conn.execute("SELECT status, COUNT(*) FROM ai_analyses GROUP BY status")},
            "db_path": str(db.DB_PATH), "version": paths.version(), "installed": paths.INSTALLED}
