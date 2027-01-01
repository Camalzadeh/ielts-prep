"""Start a built (or installed) program folder with an empty profile and check that it really works.

    python packaging/smoke_test.py <program folder>
"""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

app = Path(sys.argv[1]).resolve()
PORT = 8790
URL = f"http://127.0.0.1:{PORT}"
home = tempfile.mkdtemp(prefix="ielts-smoke-")
env = {**os.environ, "IELTS_HOME": home, "IELTS_PORT": str(PORT)}
python = str(app / ("python/pythonw.exe" if os.name == "nt" else "python/bin/python3"))
console = str(app / ("python/python.exe" if os.name == "nt" else "python/bin/python3"))
launcher = [python, "-I", str(app / "launcher" / "launch.pyw")]


def get(path, method="GET", body=None):
    req = urllib.request.Request(URL + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = r.read()
        return json.loads(data) if "json" in r.headers.get("content-type", "") else data


def check(what, ok):
    print("ok  " if ok else "FAIL", what, flush=True)
    if not ok:
        log = Path(home, "data", "server.log")
        print(log.read_text(errors="replace")[-3000:] if log.exists() else "no server log")
        sys.exit(1)


t = time.time()
subprocess.run([*launcher, "--no-window"], env=env, timeout=150, check=True)
h = get("/api/health")
check(f"starts ({time.time() - t:.1f} s)", h["ok"])
try:
    check("runs as the installed version", h["installed"] and h["version"] == (app / "VERSION").read_text().strip())
    for _ in range(100):
        if not get("/api/health")["importing"]:
            break
        time.sleep(0.3)
    c = get("/api/admin/status")
    check("data is in the user's folder", Path(c["db_path"]).resolve().is_relative_to(Path(home).resolve()))
    check(f"study material is loaded {c['counts']}", c["counts"]["writing_prompts"] > 50 and c["counts"]["kb_docs"] > 20
          and c["counts"]["speaking_questions"] > 50)
    check("no one's results are inside", not c["counts"]["writing_submissions"] and not c["counts"]["attempts"]
          and not c["counts"]["external_results"])
    tests = get("/api/tests?type=listening")
    r = get("/api/attempts/manual", "POST", {"test_id": tests[0]["id"], "raw_score": 30})
    check(f"a score can be added ({len(tests)} listening tests, 30/40 = band {r['band']})", len(tests) > 50 and r["band"] == 7)
    page = get("/")
    check("the page opens", b"IELTS Prep" in page)
    img = next(p for p in get("/api/writing/prompts?task=1&limit=500") if p.get("image_url"))
    check("Task 1 charts are shown", len(get(img["image_url"])) > 1000)
    code = ("import av, faster_whisper, docx, sys; sys.path.insert(0, r'%s'); "
            "from backend.app import transcribe; print('ok')" % app)
    out = subprocess.run([console, "-I", "-c", code], capture_output=True, text=True, env=env, timeout=120)
    check("speech recognition is complete " + out.stderr[-500:], out.stdout.strip() == "ok")
finally:
    subprocess.run([*launcher, "--stop"], env=env, timeout=60)
time.sleep(1)
try:
    get("/api/health")
    stopped = False
except OSError:
    stopped = True
check("stops", stopped)
