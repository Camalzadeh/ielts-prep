"""Desktop launcher (Windows + Linux): start the IELTS Prep server if it isn't running, then open it in an app window.

Windows: run with pythonw (no console). Linux: run with the venv python (the .desktop file does this).
Server output goes to server.log in the data folder. `--stop` stops the server (used by updates and uninstall).
"""
import ctypes
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from backend.app.paths import DATA_DIR, INSTALLED, version  # noqa: E402 - standard library only

WINDOWS = os.name == "nt"
# The first port is the normal one; the others are used only when another program has taken it.
PORTS = [int(os.environ["IELTS_PORT"])] if os.environ.get("IELTS_PORT") else list(range(8765, 8770))
VENV_PY = ROOT / ".venv" / ("Scripts/pythonw.exe" if WINDOWS else "bin/python")
LOG = DATA_DIR / "server.log"
# never through a proxy configured on this computer
_http = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def url(port: int) -> str:
    return f"http://127.0.0.1:{port}"


def health(port: int) -> dict | None:
    """What our server answers on this port; None when nothing (or another program) is there."""
    try:
        with _http.open(url(port) + "/api/health", timeout=1) as r:
            d = json.load(r)
        return d if isinstance(d, dict) and d.get("ok") and bool(d.get("installed")) == INSTALLED else None
    except Exception:
        return None


def port_free(port: int) -> bool:
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) != 0


def find_running() -> tuple[int, dict] | None:
    for p in PORTS:
        if not port_free(p):
            h = health(p)
            if h:
                return p, h
    return None


def quit_server(port: int) -> None:
    try:
        _http.open(urllib.request.Request(url(port) + "/api/admin/shutdown", method="POST"), timeout=3).read()
    except Exception:
        pass
    for _ in range(40):
        if port_free(port):
            return
        time.sleep(0.25)


def start_server(port: int):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:    # keep the log small
        if LOG.stat().st_size > 5_000_000:
            LOG.replace(LOG.with_suffix(".old.log"))
    except OSError:
        pass
    log = open(LOG, "ab")
    env = {k: v for k, v in os.environ.items() if k not in ("PYTHONPATH", "PYTHONHOME")} if INSTALLED else dict(os.environ)
    if INSTALLED:
        env["PYTHONNOUSERSITE"] = "1"   # only the packages that came with the app
    kwargs = dict(env=env, cwd=ROOT, stdout=log, stderr=log, stdin=subprocess.DEVNULL)
    if WINDOWS:
        kwargs["creationflags"] = (subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS
                                   | subprocess.CREATE_NEW_PROCESS_GROUP)
    else:
        kwargs["start_new_session"] = True  # keep running after the launcher exits
    return subprocess.Popen([str(VENV_PY if VENV_PY.exists() else sys.executable), str(ROOT / "backend" / "run.py"),
                             "--port", str(port)], **kwargs)


def find_browser():
    """A Chromium-based browser supports --app (a clean window without tabs/address bar)."""
    if WINDOWS:
        candidates = [
            Path(os.environ.get("ProgramFiles(x86)", "")) / "Microsoft/Edge/Application/msedge.exe",
            Path(os.environ.get("ProgramFiles", "")) / "Microsoft/Edge/Application/msedge.exe",
            Path(os.environ.get("ProgramFiles", "")) / "Google/Chrome/Application/chrome.exe",
            Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/Application/chrome.exe",
        ]
        for c in candidates:
            if c.is_file():
                return str(c)
        return shutil.which("msedge") or shutil.which("chrome")
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"):
        if shutil.which(name):
            return shutil.which(name)
    return None


# Edge opens its own "mini menu" (Copy, Search, Copilot...) over selected text, on top of the app's popup
# (Highlight / Clear / Translate). Pages cannot suppress it, so it is switched off in the app's own browser
# profile (not in the user's normal Edge). Edge reads it at start; Chrome has no such menu.
BROWSER_PREFS = {"edge_quick_search": {"show_mini_menu": False, "PDF_show_mini_menu": False}}


def quiet_browser_menus(profile: Path) -> None:
    prefs = profile / "Default" / "Preferences"
    try:
        data = json.loads(prefs.read_text(encoding="utf-8")) if prefs.is_file() else {}
        changed = False
        for section, values in BROWSER_PREFS.items():
            cur = data.setdefault(section, {})
            for k, v in values.items():
                if cur.get(k) != v:
                    cur[k] = v
                    changed = True
        if changed:
            prefs.parent.mkdir(parents=True, exist_ok=True)
            prefs.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass  # never block opening the app over a preference


def show_error(msg: str):
    if WINDOWS:
        ctypes.windll.user32.MessageBoxW(0, msg, "IELTS Prep", 0x10)
    elif shutil.which("zenity"):
        subprocess.run(["zenity", "--error", "--title=IELTS Prep", f"--text={msg}"])
    else:
        print(msg, file=sys.stderr)


def already_starting() -> bool:
    """True when another click on the icon is starting the app right now (Windows; Ubuntu starts in a second)."""
    if not WINDOWS or "IELTS_PORT" in os.environ:
        return False
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.CreateMutexW(None, False, "Local\\IELTS-Prep-launcher")     # released when this process ends
    return ctypes.get_last_error() == 183                          # ERROR_ALREADY_EXISTS


def show_please_wait():
    """A note while Windows checks the new program; it disappears when this process ends."""
    if WINDOWS:
        threading.Thread(daemon=True, target=lambda: ctypes.windll.user32.MessageBoxW(
            0, "IELTS Prep is starting. The first time this can take up to a minute.\n\nIt opens by itself; you don't need "
               "to click again.", "IELTS Prep", 0x40)).start()


def browser_profile(browser: str) -> Path:
    """A dedicated profile keeps the microphone permission and window size."""
    if not WINDOWS and ("/snap/" in os.path.realpath(browser) or Path("/snap/bin", Path(browser).name).exists()
                        or os.path.realpath(browser) == "/usr/bin/snap"):
        # a snap browser may not write to hidden folders in the home directory
        return Path.home() / "snap" / Path(browser).name / "common" / "ielts-prep"
    return DATA_DIR / "browser-profile"


def main():
    running = find_running()
    if "--stop" in sys.argv:
        if running:
            quit_server(running[0])
        return
    if running and INSTALLED and running[1].get("version") != version():
        quit_server(running[0])     # the app was updated while the old version was still running
        running = None
    if running:
        port = running[0]
    elif already_starting():
        return
    else:
        port = next((p for p in PORTS if port_free(p)), None)
        if port is None:
            show_error(f"Ports {PORTS[0]}-{PORTS[-1]} are used by other programs. Restart the computer and try again.")
            return
        proc = start_server(port)
        for i in range(240):  # the first start can be slow (antivirus scan, content import)
            if health(port):
                break
            if proc.poll() is not None:
                show_error(f"IELTS Prep could not start. Details: {LOG}")
                return
            if i == 6 and "--no-window" not in sys.argv:
                show_please_wait()
            time.sleep(0.5)
        else:
            show_error(f"IELTS Prep did not start in time. Details: {LOG}")
            return
    if "--no-window" in sys.argv:
        return
    browser = find_browser()
    if browser:
        profile = browser_profile(browser)
        profile.mkdir(parents=True, exist_ok=True)
        quiet_browser_menus(profile)
        args = [browser, f"--app={url(port)}", f"--user-data-dir={profile}", "--window-size=1440,900",
                "--no-first-run", "--no-default-browser-check", "--class=ielts-prep"]
        if WINDOWS:
            subprocess.Popen(args, creationflags=subprocess.DETACHED_PROCESS)
        else:
            subprocess.Popen(args, start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        webbrowser.open(url(port))


if __name__ == "__main__":
    main()
