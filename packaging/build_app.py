"""Build the self-contained program folder that the installers pack: our code + its own Python.

    python packaging/build_app.py <output folder>

Runs on the system it builds for (Windows or Linux x64). Only files that are tracked by git are copied, so a
developer's private files (database, results, chat exports) can never end up in a release.
"""
from __future__ import annotations

import hashlib
import os
import shutil
import subprocess
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WINDOWS = os.name == "nt"

# https://github.com/astral-sh/python-build-standalone (relocatable CPython builds)
PY_TAG, PY_VERSION = "20261215", "3.13.18"
PY_BUILDS = {
    True: ("x86_64-pc-windows-msvc", "8eeb270d51cc9cd544cb6c314719f170b251859b61016ec7915494d016ef5932"),
    False: ("x86_64-unknown-linux-gnu", "ff74eb4cbfedf13968cb04545b4626bbcd1c05bf976f7dbaa625cb5143ef44b7"),
}
# what the app needs at run time
INCLUDE = ("backend/run.py", "backend/app/", "frontend/", "knowledge/kb/", "knowledge/data/", "content/media/writing/",
           "launcher/launch.pyw", "launcher/ielts.ico", "launcher/ielts.png",
           "tools/ielts_db.py", ".claude/skills/ielts-analysis/", "VERSION", "LICENSE")
# parts of Python the app never uses
PY_DROP = ("tcl", "include", "libs", "share", "Scripts", "Lib/tkinter", "Lib/idlelib", "Lib/turtledemo", "Lib/ensurepip",
           "Lib/test", "DLLs/_tkinter.pyd", "DLLs/tcl86t.dll", "DLLs/tk86t.dll")
PY_DROP_LINUX = ("tkinter", "idlelib", "turtledemo", "ensurepip", "test")


def fetch_python(dest: Path) -> Path:
    triple, sha = PY_BUILDS[WINDOWS]
    name = f"cpython-{PY_VERSION}+{PY_TAG}-{triple}-install_only_stripped.tar.gz"
    url = f"https://github.com/astral-sh/python-build-standalone/releases/download/{PY_TAG}/{name.replace('+', '%2B')}"
    archive = dest / "python.tar.gz"
    print("downloading", name, flush=True)
    urllib.request.urlretrieve(url, archive)
    got = hashlib.sha256(archive.read_bytes()).hexdigest()
    if got != sha:
        sys.exit(f"checksum mismatch for {name}: {got}")
    with tarfile.open(archive) as t:
        t.extractall(dest, filter="tar")      # creates dest/python
    archive.unlink()
    return dest / "python" / ("python.exe" if WINDOWS else "bin/python3")


def copy_app(dest: Path) -> int:
    files = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True).stdout.decode().split("\0")
    n = 0
    for f in filter(None, files):
        if any(f == i or (i.endswith("/") and f.startswith(i)) for i in INCLUDE):
            (dest / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / f, dest / f)
            n += 1
    (dest / "installed.txt").write_text("This file tells the app to keep your data in your own user folder.\n")
    return n


def slim(python_dir: Path) -> None:
    lib = None if WINDOWS else next(python_dir.glob("lib/python3.*"))
    drop = [python_dir / p for p in PY_DROP] if WINDOWS else \
        [lib / p for p in PY_DROP_LINUX] + [python_dir / "include", python_dir / "share"] + \
        [*python_dir.glob("lib/libtcl*"), *python_dir.glob("lib/libtk*"), *python_dir.glob("lib/tcl*"), *python_dir.glob("lib/tk*"),
         *python_dir.glob("lib/itcl*"), *python_dir.glob("lib/thread*"), *lib.glob("lib-dynload/_tkinter*")]
    site = (python_dir / "Lib" if WINDOWS else lib) / "site-packages"
    drop += [*site.glob("pip"), *site.glob("pip-*")]
    for p in drop:
        if p.is_dir():
            shutil.rmtree(p)
        elif p.exists():
            p.unlink()


def main() -> None:
    dest = Path(sys.argv[1]).resolve()
    if dest.exists() and any(dest.iterdir()):
        sys.exit(f"{dest} is not empty")
    dest.mkdir(parents=True, exist_ok=True)
    python = fetch_python(dest)
    subprocess.run([str(python), "-I", "-m", "pip", "install", "--no-cache-dir", "--no-compile", "--only-binary=:all:",
                    "--disable-pip-version-check", "-q", "-r", str(ROOT / "packaging" / "requirements-app.txt")], check=True)
    print("copied", copy_app(dest), "app files")
    slim(dest / "python")
    # compiled with the same Python, so the first start is fast even where the folder is read-only
    subprocess.run([str(python), "-I", "-m", "compileall", "-q", "-j", "0", str(dest / "python"), str(dest / "backend")], check=False)
    size = sum(f.stat().st_size for f in dest.rglob("*") if f.is_file() and not f.is_symlink())
    print(f"built {dest} ({size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
