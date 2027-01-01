"""Where the program and the learner's files live. Standard library only: the launcher and tools use it too.

Two layouts:
  source checkout   everything in the project folder (data/, content/ next to the code)
  installed app     the program folder is read-only and replaced by updates, so the learner's database, recordings and
                    downloaded tests live in a per-user folder. Marked by the file `installed.txt` in the program root.

Overrides: IELTS_ROOT, IELTS_HOME (the per-user folder), IELTS_DATA_DIR, IELTS_CONTENT_DIR, IELTS_KNOWLEDGE_DIR.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(os.environ.get("IELTS_ROOT") or Path(__file__).resolve().parents[2])
INSTALLED = (ROOT / "installed.txt").is_file()


def _user_home() -> Path:
    if os.environ.get("IELTS_HOME"):
        return Path(os.environ["IELTS_HOME"])
    if not INSTALLED:
        return ROOT
    if os.name == "nt":
        return Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local") / "IELTS Prep"
    return Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "ielts-prep"


USER_HOME = _user_home()
DATA_DIR = Path(os.environ.get("IELTS_DATA_DIR") or USER_HOME / "data")
CONTENT_DIR = Path(os.environ.get("IELTS_CONTENT_DIR") or USER_HOME / "content")
BUNDLED_CONTENT_DIR = ROOT / "content"      # the Task 1 charts that ship with the program
KNOWLEDGE_DIR = Path(os.environ.get("IELTS_KNOWLEDGE_DIR") or ROOT / "knowledge")


def version() -> str:
    try:
        return (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    except OSError:
        return "dev"
