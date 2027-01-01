"""Features for people without AI tools: own bands, exam mode, scores from elsewhere, request guard, audio without ffmpeg."""
import shutil
import wave

import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend.app import db, transcribe
from backend.app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _essay(client, task=2, mock_id=None):
    pid = client.post("/api/writing/prompts", json={"task": task, "prompt": f"Self score prompt {task}"}).json()["id"]
    return client.post("/api/writing/submissions", json={"prompt_id": pid, "text": "One two three.", "mock_id": mock_id}).json()["id"]


def test_self_score_band_and_criteria(client):
    sid = _essay(client)
    url = f"/api/writing/submissions/{sid}"
    assert client.get(url).json()["band"] is None
    assert client.put(f"{url}/self-score", json={"band": 6.5}).json()["self_band"] == 6.5
    d = client.get(url).json()
    assert d["band"] == 6.5 and d["band_source"] == "self"
    crit = {"task": 6, "coherence": 7, "lexical": 6, "grammar": 6}     # 6.25 -> 6.5
    assert client.put(f"{url}/self-score", json={"criteria": crit}).json()["self_band"] == 6.5
    assert client.get(url).json()["self_criteria"] == crit
    pts = client.get("/api/stats").json()["bands_over_time"]["writing"]
    assert any(p["id"] == sid and p["source"] == "self" for p in pts)
    for bad in ({"band": 9.5}, {"band": 6.3}, {"criteria": {"task": 6}}):
        assert client.put(f"{url}/self-score", json=bad).status_code == 422
    client.put(f"{url}/self-score", json={})
    assert client.get(url).json()["band"] is None
    assert client.put("/api/writing/submissions/999999/self-score", json={"band": 6}).status_code == 404


def test_own_mark_beats_ai_but_not_teacher(client):
    sid = _essay(client)
    with db.session() as conn:
        conn.execute("INSERT INTO ai_analyses(target_type, target_id, provider, status, result_json) "
                     "VALUES ('writing', ?, 'claude', 'done', '{\"band\": 5.5}')", (sid,))
    assert client.get(f"/api/writing/submissions/{sid}").json()["band_source"] == "ai"
    client.put(f"/api/writing/submissions/{sid}/self-score", json={"band": 7})
    assert client.get(f"/api/writing/submissions/{sid}").json()["band"] == 7
    from backend.app.context import item_band
    with db.session() as conn:
        assert item_band(conn, "writing", sid) == (7, "self")
        conn.execute("UPDATE writing_submissions SET teacher_band=6 WHERE id=?", (sid,))
        assert item_band(conn, "writing", sid) == (6, "teacher")


def test_mock_overall_without_ai(client):
    mid = client.post("/api/mock", json={"sections": ["writing", "speaking"]}).json()["id"]
    t1, t2 = _essay(client, 1, mid), _essay(client, 2, mid)
    sp = client.post("/api/speaking/sessions", json={"mode": "mock", "mock_id": mid, "plan": {}}).json()["id"]
    assert set(client.post(f"/api/mock/{mid}/finish").json()["missing"]) == {"writing", "speaking"}
    client.put(f"/api/writing/submissions/{t1}/self-score", json={"band": 6})
    client.put(f"/api/writing/submissions/{t2}/self-score", json={"band": 7})       # (6 + 2*7) / 3 = 6.67 -> 6.5
    client.put(f"/api/speaking/sessions/{sp}/self-score", json={"criteria": {"fluency": 7, "lexical": 7, "grammar": 7, "pronunciation": 7}})
    m = client.get(f"/api/mock/{mid}").json()      # finished earlier: updated by the marks, no recalculation needed
    assert (m["writing_band"], m["speaking_band"], m["overall_band"]) == (6.5, 7, 7)


def test_exam_mode_hides_transcript(client):
    a = client.post("/api/attempts", json={"test_id": "fixture-listening-1", "mode": "exam"}).json()
    assert client.get(f"/api/attempts/{a['id']}").json()["mode"] == "exam"
    assert client.get(f"/api/attempts/{a['id']}/transcript").status_code in (403, 422)
    client.delete(f"/api/attempts/{a['id']}")


def test_other_sites_are_refused(client):
    r = client.put("/api/settings", json={"user_name": "x"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403
    assert client.get("/api/health", headers={"Host": "evil.example"}).status_code == 403
    assert client.put("/api/settings", json={"onboarded": "1"}, headers={"Origin": "http://testserver"}).status_code == 200
    h = client.get("/api/health").json()
    assert h["app"] == "ielts-prep" and h["installed"] is False and h["version"]


def test_catalog_tests_and_manual_scores(client, tmp_path, monkeypatch):
    import json
    from backend.app import importer
    (tmp_path / "data").mkdir()
    (tmp_path / "data" / "test_catalog.json").write_text(json.dumps([
        {"id": "web-l", "type": "listening", "title": "Web listening", "book": 19, "source_url": "https://x.example/l"},
        {"id": "web-r", "type": "reading", "title": "Web reading", "book": 19, "source_url": "https://x.example/r"},
        {"id": "fixture-listening-1", "type": "listening", "title": "Not this", "source_url": "https://x.example/f"}]))
    importer.run_import()
    monkeypatch.setattr(db, "KNOWLEDGE_DIR", tmp_path)
    with db.session() as conn:
        assert importer.import_catalog(conn, []) == 2      # the test that is on this computer keeps its full entry
    web = {t["id"]: t for t in client.get("/api/tests").json()}
    assert web["web-l"]["source"] == "catalog" and web["fixture-listening-1"]["source"] != "catalog"
    post = lambda **b: client.post("/api/attempts/manual", json=b)     # noqa: E731
    mid = client.post("/api/mock", json={"sections": ["listening", "reading"], "listening": "web-l", "reading": "web-r"}).json()["id"]
    assert client.get(f"/api/mock/{mid}").json()["tests"]["reading"]["source_url"] == "https://x.example/r"
    assert post(test_id="web-l", raw_score=30, mock_id=mid).json()["band"] == 7
    a = post(test_id="web-r", band=6.5, mock_id=mid).json()
    assert client.post(f"/api/mock/{mid}/finish").json()["bands"]["overall"] == 7      # 6.75 -> 7
    for bad in ({}, {"raw_score": 41}, {"band": 6.2}, {"raw_score": 3, "band": 3}):
        assert post(test_id="web-r", **bad).status_code == 422
    assert client.delete(f"/api/attempts/{a['id']}").json()["ok"]
    # a playable test is preferred to one on a website
    from backend.app.routers.mock import mock_test_weights
    with db.session() as conn:
        assert [t for t, _ in mock_test_weights(conn, "listening", None)] == ["fixture-listening-1"]


def test_audio_without_ffmpeg(tmp_path, monkeypatch):
    src = tmp_path / "a.wav"
    with wave.open(str(src), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000)
        t = np.arange(48000) / 48000
        w.writeframes(np.repeat((np.sin(t * 2764) * 9000).astype(np.int16), 2).tobytes())
    monkeypatch.setattr(shutil, "which", lambda name: None)
    a = transcribe.load_audio(src)
    assert a.dtype == np.float32 and abs(len(a) - 16000) < 200 and 0.2 < a.max() < 0.35
