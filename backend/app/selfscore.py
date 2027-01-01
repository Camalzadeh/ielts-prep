"""The learner's own band for an essay or a speaking session: typed in, or worked out from the four criteria."""
from __future__ import annotations

import sqlite3
from typing import Optional

from fastapi import HTTPException
from pydantic import BaseModel

from . import db
from .context import SCORED_TABLES, latest_ai_band
from .grading import ielts_round

CRITERIA = {"writing": ("task", "coherence", "lexical", "grammar"),
            "speaking_session": ("fluency", "lexical", "grammar", "pronunciation")}


class SelfScore(BaseModel):
    band: Optional[float] = None                 # the band, when the learner knows it
    criteria: Optional[dict[str, float]] = None  # or a mark for each of the four criteria; both empty = remove


def _check(value: float, what: str) -> float:
    if not (0 <= value <= 9) or value * 2 != int(value * 2):
        raise HTTPException(422, f"{what} must be between 0 and 9 in steps of 0.5")
    return float(value)


def save(conn: sqlite3.Connection, target_type: str, target_id: int, body: SelfScore) -> dict:
    table = SCORED_TABLES[target_type]
    row = conn.execute(f"SELECT mock_id FROM {table} WHERE id=?", (target_id,)).fetchone()
    if not row:
        raise HTTPException(404, "not found")
    band = None
    if body.criteria:
        names = CRITERIA[target_type]
        if set(body.criteria) != set(names):
            raise HTTPException(422, f"criteria must be exactly: {', '.join(names)}")
        for k, v in body.criteria.items():
            _check(v, k)
        band = ielts_round(sum(body.criteria.values()) / len(names))
    elif body.band is not None:
        band = _check(body.band, "band")
    conn.execute(f"UPDATE {table} SET self_band=?, self_criteria=? WHERE id=?",
                 (band, db.dumps(body.criteria) if body.criteria else None, target_id))
    if row["mock_id"]:
        from .routers.mock import refresh_section  # late: the mock router imports the speaking router
        refresh_section(conn, row["mock_id"], "writing" if target_type == "writing" else "speaking")
    return {"ok": True, "self_band": band, "self_criteria": body.criteria or None}


def add_bands(conn: sqlite3.Connection, target_type: str, d: dict) -> None:
    """band = the learner's own mark, else the AI estimate (a teacher's band stays in teacher_band)."""
    d["self_criteria"] = db.loads(d.get("self_criteria"))
    ai = latest_ai_band(conn, target_type, d["id"])
    own = d.get("self_band")
    d["band"] = own if own is not None else ai
    d["band_source"] = "self" if own is not None else "ai" if ai is not None else None
