"""Antigravity Accounts — local tactile glass dashboard + auto-switch engine for Antigravity CLI (agy).

Backed by the locally compiled `bin/agy-auth.exe` Go binary (Windows Credential Manager + token file mirror).
Zero third-party Python dependencies. Serves 127.0.0.1 only with per-launch token auth.
"""
import argparse
import ctypes
import hashlib
import hmac
import json
import os
import queue
import re
import secrets
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
BIN_AGY_AUTH = ROOT / "bin" / "agy-auth.exe"
WEB_DIR = ROOT / "src" / "web"
STATE_DIR = ROOT / "state"
CONFIG_FILE = STATE_DIR / "config.json"

TITLE = "Antigravity Accounts"
NO_WINDOW = 0x08000000
MAX_BODY = 64 * 1024
PORT_BASE = 41420
IDLE_EXIT_S = 25
FIRST_CONNECT_S = 90
USAGE_REFRESH_S = 180
AUTOSWITCH_CHECK_S = 60

CSP = (
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; connect-src 'self'; font-src 'self'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
)

STATIC_FILES = {
    "index.html": "text/html; charset=utf-8",
    "app.css": "text/css; charset=utf-8",
    "app.js": "text/javascript; charset=utf-8",
}
IMG_RE = re.compile(r"^img/[a-z0-9-]{1,40}\.png$")


def default_config():
    return {
        "enabled": False,
        "session_pct": 92,
        "week_pct": 99,
        "target": "cli",
        "last_switch": None,
    }


def load_config():
    cfg = default_config()
    try:
        if CONFIG_FILE.exists():
            data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                cfg.update(data)
    except Exception:
        pass
    return cfg


def save_config(cfg):
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    tmp = CONFIG_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    os.replace(tmp, CONFIG_FILE)


def run_agy_auth(args, timeout=35):
    if not BIN_AGY_AUTH.exists():
        raise RuntimeError(f"Engine binary missing: {BIN_AGY_AUTH}")
    cmd = [str(BIN_AGY_AUTH)] + list(args)
    res = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        creationflags=NO_WINDOW,
    )
    out = (res.stdout or "").strip()
    err = (res.stderr or "").strip()
    if res.returncode != 0:
        # Try parsing JSON error if present
        for blob in (out, err):
            if blob.startswith("{"):
                try:
                    j = json.loads(blob)
                    msg = j.get("error") or j.get("message")
                    if msg:
                        raise RuntimeError(str(msg))
                except json.JSONDecodeError:
                    pass
        raise RuntimeError(err or out or f"agy-auth exited with {res.returncode}")
    if "--json" in args:
        if not out:
            return {}
        return json.loads(out)
    return {"output": out}


def parse_iso_ts(s):
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return dt.timestamp()
    except Exception:
        return None


def fmt_duration(sec):
    sec = max(0, int(sec))
    d, rem = divmod(sec, 86400)
    h, rem = divmod(rem, 3600)
    m = rem // 60
    if d > 0:
        return f"{d}d {h}h"
    if h > 0:
        return f"{h}h {m}m"
    return f"{max(1, m)}m"


def fmt_clock(epoch, now=None):
    now = now or time.time()
    t = datetime.fromtimestamp(round(epoch / 60) * 60)
    clock = t.strftime("%I:%M %p").lstrip("0")
    days = (t.date() - datetime.fromtimestamp(now).date()).days
    if days <= 0:
        return clock
    if days == 1:
        return f"tomorrow {clock}"
    return t.strftime("%a ") + clock


def level_for_used(pct):
    if pct < 70:
        return "good"
    if pct < 90:
        return "warn"
    return "bad"


def build_window(bucket, label, now):
    if not bucket:
        return {"pct": 0, "level": "muted", "caption": "No data yet", "capLevel": "muted"}
    rem = bucket.get("remaining_percent")
    if rem is None and bucket.get("remaining_fraction") is not None:
        rem = round(float(bucket["remaining_fraction"]) * 100)
    used = 0 if rem is None else max(0, min(100, 100 - int(round(rem))))
    reset_ts = parse_iso_ts(bucket.get("resets_at") or bucket.get("reset_time"))
    if used >= 100:
        cap = f"Full until {fmt_clock(reset_ts, now)}" if reset_ts else "Full"
        return {"pct": 100, "level": "bad", "caption": cap, "capLevel": "bad"}
    if used == 0 and not reset_ts:
        return {"pct": 0, "level": "good", "caption": f"Full {label.lower()} available", "capLevel": "good"}
    cap = ""
    if reset_ts:
        left = reset_ts - now
        if left <= 0:
            cap = "Resetting…"
        elif left < 86400:
            cap = f"Resets in {fmt_duration(left)}"
        else:
            cap = f"Resets {fmt_clock(reset_ts, now)}"
    return {"pct": used, "level": level_for_used(used), "caption": cap, "capLevel": "muted"}


def account_status_line(s5, sw, expired):
    if expired:
        return ("Sign-in expired", "bad")
    top = max(s5.get("pct", 0), sw.get("pct", 0))
    if top >= 100:
        return (s5["caption"] if s5.get("pct", 0) >= 100 else sw["caption"], "bad")
    if top == 0:
        return ("Fresh: all available", "good")
    if top < 70:
        return ("Room left", "good")
    if top < 90:
        return ("Getting full", "warn")
    return ("Almost full", "bad")


def display_name(rec):
    alias = (rec.get("alias") or "").strip()
    if alias:
        return alias
    email = (rec.get("email") or "").strip()
    if "@" in email:
        return email.split("@", 1)[0]
    return email or "Account"


def fmt_ago(ts):
    if not ts:
        return ""
    diff = max(0, int(time.time() - ts))
    if diff < 60:
        return "just now"
    if diff < 3600:
        return f"{diff // 60}m ago"
    if diff < 86400:
        return f"{diff // 3600}h ago"
    return f"{diff // 86400}d ago"


class Hub:
    def __init__(self):
        self.lock = threading.Lock()
        self.cmd_lock = threading.Lock()
        self.stop = threading.Event()
        self.clients = set()
        self.connected_at = None
        self.last_client = time.time()
        self.config = load_config()
        self.state = None
        self.last_refresh = 0.0
        self.login_jobs = {}  # job_id -> {"proc": Popen, "url": str, "created": float}

    def client_count(self):
        with self.lock:
            return len(self.clients)

    def add_client(self, q):
        with self.lock:
            self.clients.add(q)
            now = time.time()
            if self.connected_at is None:
                self.connected_at = now
            self.last_client = now

    def remove_client(self, q):
        with self.lock:
            self.clients.discard(q)
            self.last_client = time.time()

    def broadcast(self, state):
        payload = json.dumps(state)
        with self.lock:
            dead = []
            for q in self.clients:
                try:
                    q.put_nowait(payload)
                except queue.Full:
                    dead.append(q)
            for q in dead:
                self.clients.discard(q)

    def fetch_state(self, include_pools=True):
        now = time.time()
        with self.cmd_lock:
            lst = run_agy_auth(["list", "--json"], timeout=30)
            pools = []
            if include_pools:
                try:
                    u = run_agy_auth(["usage", "--json"], timeout=25)
                    for g in (u.get("data") or {}).get("groups") or []:
                        name = g.get("name") or "Pool"
                        short = "Gemini" if "gemini" in name.lower() else ("Claude & GPT" if "claude" in name.lower() else name)
                        b5 = next((b for b in (g.get("buckets") or []) if b.get("window") == "5h"), None)
                        bw = next((b for b in (g.get("buckets") or []) if b.get("window") == "weekly"), None)
                        rem5 = b5.get("remaining_percent", 100) if b5 else 100
                        remw = bw.get("remaining_percent", 100) if bw else 100
                        used = max(0, min(100, 100 - min(rem5, remw)))
                        pools.append({"label": short, "used_pct": used, "level": level_for_used(used)})
                except Exception:
                    pass

        data = lst.get("data") or {}
        raw_accounts = data.get("accounts") or []
        raw_current = data.get("current")

        def normalize(rec, is_active=False):
            usage = rec.get("usage") or {}
            s5 = build_window(usage.get("five_hour"), "Session", now)
            sw = build_window(usage.get("weekly"), "Week", now)
            st_text, st_level = account_status_line(s5, sw, bool(rec.get("expired")))
            return {
                "name": display_name(rec),
                "alias": rec.get("alias") or "",
                "email": rec.get("email") or "",
                "query": rec.get("alias") or rec.get("email") or str(rec.get("number") or ""),
                "plan": rec.get("plan") or "",
                "active": bool(rec.get("active") or is_active),
                "stored": bool(rec.get("stored", True)),
                "expired": bool(rec.get("expired", False)),
                "session": s5,
                "week": sw,
                "status_text": st_text,
                "status_level": st_level,
            }

        accounts = [normalize(a) for a in raw_accounts]
        active = next((a for a in accounts if a["active"]), None)
        if active is None and raw_current and raw_current.get("email"):
            active = normalize(raw_current, is_active=True)
            active["stored"] = bool(raw_current.get("stored", False))
        if active is not None:
            active["pools"] = pools

        # Pick best candidate for next auto-switch
        candidates = [a for a in accounts if not a["active"] and not a["expired"]]
        candidates.sort(key=lambda a: (max(a["session"]["pct"], a["week"]["pct"]), a["week"]["pct"]))
        next_acc = candidates[0] if candidates else None

        cfg = dict(self.config)
        ls = cfg.get("last_switch")
        last_switch_text = ""
        if isinstance(ls, dict) and ls.get("to"):
            ago = fmt_ago(ls.get("at"))
            frm = ls.get("from") or "previous"
            last_switch_text = f"{ago}: {frm} → {ls['to']}" if ago else f"{frm} → {ls['to']}"

        view = {
            "active": active,
            "accounts": accounts,
            "total_saved": len(accounts),
            "autoswitch": {
                "enabled": bool(cfg.get("enabled")),
                "session_pct": int(cfg.get("session_pct", 92)),
                "week_pct": int(cfg.get("week_pct", 99)),
                "target": cfg.get("target", "cli"),
                "next_name": next_acc["name"] if next_acc else "",
                "next_query": next_acc["query"] if next_acc else "",
                "last_switch": last_switch_text,
            },
            "updated_at": now,
        }
        with self.lock:
            self.state = view
            self.last_refresh = now
        self.broadcast(view)
        return view

    def get_state(self, force=False):
        with self.lock:
            st = self.state
            age = time.time() - self.last_refresh
        if force or st is None or age > USAGE_REFRESH_S:
            return self.fetch_state()
        return st

    def record_switch(self, frm, to):
        self.config["last_switch"] = {"from": frm, "to": to, "at": time.time()}
        save_config(self.config)

    def switch_to(self, query):
        cur_name = (self.state or {}).get("active", {}).get("name") if self.state else None
        target = self.config.get("target", "cli")
        args = ["switch", query, "--json"]
        if target in ("cli", "all"):
            args.extend(["--target", target])
        with self.cmd_lock:
            run_agy_auth(args, timeout=30)
        self.record_switch(cur_name, query)
        return self.fetch_state()

    def rotate_best(self, force=True):
        cur_name = (self.state or {}).get("active", {}).get("name") if self.state else None
        target = self.config.get("target", "cli")
        args = ["rotate", "--json"]
        if force:
            args.append("--force")
        if target in ("cli", "all"):
            args.extend(["--target", target])
        with self.cmd_lock:
            res = run_agy_auth(args, timeout=35)
        new_st = self.fetch_state()
        new_name = (new_st.get("active") or {}).get("name") or "next account"
        if cur_name != new_name:
            self.record_switch(cur_name, new_name)
        return res, new_st

    def start_login(self, alias=""):
        with self.lock:
            for old in list(self.login_jobs.values()):
                if old["proc"].poll() is None:
                    try:
                        old["proc"].terminate()
                    except Exception:
                        pass
            self.login_jobs.clear()
        clean_alias = re.sub(r"\s+", "-", (alias or "").strip())
        args = [str(BIN_AGY_AUTH), "login", "--json"]
        if clean_alias:
            args.extend(["--alias", clean_alias])
        proc = subprocess.Popen(
            args,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=NO_WINDOW,
        )
        auth_url = ""
        err_lines = []
        deadline = time.time() + 15.0
        # Read stderr lines until we capture the OAuth URL (or process exits)
        def _reader():
            nonlocal auth_url
            for line in proc.stderr:
                s = line.strip()
                err_lines.append(s)
                if s.startswith("https://"):
                    auth_url = s
                    break
        t = threading.Thread(target=_reader, daemon=True)
        t.start()
        t.join(timeout=max(1.0, deadline - time.time()))
        if not auth_url:
            if proc.poll() is not None:
                out = (proc.stdout.read() or "").strip()
                msg = out or " ".join(err_lines) or "Login failed to start"
                try:
                    j = json.loads(out)
                    msg = j.get("error") or j.get("message") or msg
                except Exception:
                    pass
                raise RuntimeError(msg)
        job_id = secrets.token_urlsafe(12)
        with self.lock:
            self.login_jobs[job_id] = {"proc": proc, "url": auth_url, "created": time.time()}
        return {"job_id": job_id, "auth_url": auth_url}

    def finish_login(self, job_id, code):
        with self.lock:
            job = self.login_jobs.pop(job_id, None)
        if not job:
            raise RuntimeError("Login session expired or not found. Start again.")
        proc = job["proc"]
        if proc.poll() is not None:
            raise RuntimeError("Login process already ended. Start again.")
        try:
            out, err = proc.communicate(input=(code or "").strip() + "\n", timeout=65)
        except subprocess.TimeoutExpired:
            proc.kill()
            raise RuntimeError("Timed out waiting for Google token exchange.")
        out = (out or "").strip()
        err = (err or "").strip()
        if proc.returncode != 0:
            msg = err or out or f"Login failed (exit {proc.returncode})"
            for blob in (out, err):
                if blob.startswith("{"):
                    try:
                        j = json.loads(blob)
                        msg = j.get("error") or j.get("message") or msg
                    except Exception:
                        pass
            raise RuntimeError(msg)
        return self.fetch_state()

    def cancel_login(self, job_id):
        with self.lock:
            job = self.login_jobs.pop(job_id, None)
        if job and job["proc"].poll() is None:
            try:
                job["proc"].terminate()
            except Exception:
                pass

    def check_autoswitch(self):
        if not self.config.get("enabled"):
            return
        st = self.state
        if not st or not st.get("active") or st.get("total_saved", 0) < 2:
            return
        act = st["active"]
        s5 = act["session"]["pct"]
        sw = act["week"]["pct"]
        lim5 = int(self.config.get("session_pct", 92))
        limw = int(self.config.get("week_pct", 99))
        if s5 >= lim5 or sw >= limw:
            nxt = st["autoswitch"].get("next_query")
            if nxt:
                try:
                    self.switch_to(nxt)
                except Exception:
                    pass

    def background_loop(self):
        last_check = time.time()
        while not self.stop.is_set():
            self.stop.wait(5.0)
            if self.stop.is_set():
                break
            now = time.time()
            if now - self.last_refresh >= USAGE_REFRESH_S:
                try:
                    self.fetch_state()
                except Exception:
                    pass
            if now - last_check >= AUTOSWITCH_CHECK_S:
                last_check = now
                self.check_autoswitch()


class Server(ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _ok_host(self):
        return (self.headers.get("Host") or "").lower() == self.server.hostport.lower()

    def _ok_token(self, qs=None):
        tok = self.headers.get("X-Token") or ""
        if not tok and qs and "t" in qs:
            tok = qs["t"][0]
        return hmac.compare_digest(tok, self.server.token)

    def _send(self, code, ctype, body):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def _json(self, code, obj):
        self._send(code, "application/json; charset=utf-8", json.dumps(obj))

    def _read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ValueError("Body too large")
        raw = self.rfile.read(n) if n > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        if not self._ok_host():
            return self._send(403, "text/plain", "Forbidden")
        u = urlparse(self.path)
        path = u.path.lstrip("/") or "index.html"
        qs = parse_qs(u.query)

        if path == "api/ping":
            if not self._ok_token(qs):
                return self._json(401, {"error": "Unauthorized"})
            return self._json(200, {"ok": True})

        if path == "api/state":
            if not self._ok_token(qs):
                return self._json(401, {"error": "Unauthorized"})
            try:
                return self._json(200, self.server.hub.get_state())
            except Exception as e:
                return self._json(500, {"error": str(e)})

        if path == "api/events":
            if not self._ok_token(qs):
                return self._json(401, {"error": "Unauthorized"})
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            q = queue.Queue(maxsize=16)
            self.server.hub.add_client(q)
            try:
                if self.server.hub.state:
                    self.wfile.write(f"data: {json.dumps(self.server.hub.state)}\n\n".encode("utf-8"))
                    self.wfile.flush()
                while not self.server.hub.stop.is_set():
                    try:
                        payload = q.get(timeout=15)
                        self.wfile.write(f"data: {payload}\n\n".encode("utf-8"))
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                self.server.hub.remove_client(q)
            return

        if path in STATIC_FILES:
            fp = WEB_DIR / path
            if fp.is_file():
                return self._send(200, STATIC_FILES[path], fp.read_bytes())
        if IMG_RE.match(path):
            fp = WEB_DIR / path
            if fp.is_file():
                return self._send(200, "image/png", fp.read_bytes())
        return self._send(404, "text/plain", "Not found")

    def do_POST(self):
        if not self._ok_host():
            return self._send(403, "text/plain", "Forbidden")
        if not self._ok_token():
            return self._json(401, {"error": "Unauthorized"})
        u = urlparse(self.path)
        path = u.path.lstrip("/")
        try:
            body = self._read_json()
        except Exception as e:
            return self._json(400, {"error": str(e)})

        hub = self.server.hub
        try:
            if path == "api/refresh":
                return self._json(200, hub.fetch_state())

            if path == "api/switch":
                q = (body.get("query") or "").strip()
                if not q:
                    return self._json(400, {"error": "Missing account query"})
                st = hub.switch_to(q)
                return self._json(200, {"ok": True, "message": f"Switched to {q}", "state": st})

            if path == "api/rotate":
                _, st = hub.rotate_best()
                act = (st.get("active") or {}).get("name") or "best account"
                return self._json(200, {"ok": True, "message": f"Switched to {act}", "state": st})

            if path == "api/save-current":
                alias = re.sub(r"\s+", "-", (body.get("alias") or "").strip())
                target = hub.config.get("target", "cli")
                args = ["add", "--json", "--target", target if target in ("cli", "all") else "cli"]
                if alias:
                    args.extend(["--alias", alias])
                with hub.cmd_lock:
                    run_agy_auth(args, timeout=30)
                st = hub.fetch_state()
                return self._json(200, {"ok": True, "state": st})

            if path == "api/login/start":
                res = hub.start_login(body.get("alias") or "")
                return self._json(200, {"ok": True, **res})

            if path == "api/login/finish":
                job_id = (body.get("job_id") or "").strip()
                code = (body.get("code") or "").strip()
                if not job_id or not code:
                    return self._json(400, {"error": "Paste the authorization code from Google."})
                st = hub.finish_login(job_id, code)
                return self._json(200, {"ok": True, "message": "Account signed in and saved", "state": st})

            if path == "api/login/cancel":
                hub.cancel_login((body.get("job_id") or "").strip())
                return self._json(200, {"ok": True})

            if path == "api/rename":
                q = (body.get("query") or "").strip()
                alias = re.sub(r"\s+", "-", (body.get("alias") or "").strip())
                if not q or not alias:
                    return self._json(400, {"error": "Missing query or alias"})
                with hub.cmd_lock:
                    run_agy_auth(["alias", "set", q, alias, "--json"], timeout=20)
                st = hub.fetch_state()
                return self._json(200, {"ok": True, "state": st})

            if path == "api/remove":
                q = (body.get("query") or "").strip()
                if not q:
                    return self._json(400, {"error": "Missing account query"})
                with hub.cmd_lock:
                    run_agy_auth(["remove", q, "--yes", "--json"], timeout=20)
                st = hub.fetch_state()
                return self._json(200, {"ok": True, "state": st})

            if path == "api/autoswitch":
                hub.config["enabled"] = bool(body.get("enabled", False))
                hub.config["session_pct"] = max(50, min(99, int(body.get("session_pct", 92))))
                hub.config["week_pct"] = max(50, min(99, int(body.get("week_pct", 99))))
                tgt = body.get("target", "cli")
                hub.config["target"] = tgt if tgt in ("cli", "all") else "cli"
                save_config(hub.config)
                st = hub.fetch_state(include_pools=False)
                return self._json(200, {"ok": True, "state": st})

            return self._json(404, {"error": "Unknown endpoint"})
        except Exception as e:
            return self._json(500, {"error": str(e)})


def find_browser():
    roots = [os.environ.get(k) for k in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    names = (("Microsoft", "Edge", "Application", "msedge.exe"), ("Google", "Chrome", "Application", "chrome.exe"))
    for parts in names:
        for root in roots:
            if root and Path(root, *parts).exists():
                return Path(root, *parts)
    return None


def work_area():
    class RECT(ctypes.Structure):
        _fields_ = [("left", ctypes.c_long), ("top", ctypes.c_long), ("right", ctypes.c_long), ("bottom", ctypes.c_long)]
    r = RECT()
    if ctypes.windll.user32.SystemParametersInfoW(0x30, 0, ctypes.byref(r), 0):
        return r.left, r.top, r.right - r.left, r.bottom - r.top
    return 0, 0, 1280, 800


def bring_to_front():
    user32 = ctypes.windll.user32
    hwnd = user32.FindWindowW(None, TITLE)
    if hwnd:
        user32.ShowWindow(hwnd, 9)
        user32.SetForegroundWindow(hwnd)
    return bool(hwnd)


def launch_window(browser, url):
    profile = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "AntigravityAccounts" / "window"
    profile.mkdir(parents=True, exist_ok=True)
    left, top, aw, ah = work_area()
    w, h = 500, min(860, ah - 40)
    x, y = left + (aw - w) // 2, top + max(10, (ah - h) // 2)
    args = [
        str(browser),
        f"--app={url}",
        f"--user-data-dir={profile}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-sync",
        "--disable-extensions",
        "--disable-component-update",
        "--disable-background-mode",
        "--disable-features=Translate,msEdgeSidebarV2,msUndersideButton,EdgeCollections",
        f"--window-size={w},{h}",
        f"--window-position={x},{y}",
    ]
    return subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)


def make_server(hub, port=None):
    tries = [port] if port else [PORT_BASE + i for i in range(8)] + [0]
    last = None
    for p in tries:
        try:
            srv = Server(("127.0.0.1", p), Handler)
            break
        except OSError as exc:
            last = exc
    else:
        raise last
    srv.hub = hub
    srv.token = secrets.token_urlsafe(24)
    srv.hostport = f"127.0.0.1:{srv.server_address[1]}"
    return srv


def watchdog(hub, proc, srv):
    started = time.time()
    while not hub.stop.is_set():
        hub.stop.wait(1.0)
        now, n = time.time(), hub.client_count()
        if n:
            continue
        exited = proc is not None and proc.poll() is not None
        if hub.connected_at is None:
            gone = (exited and now - started > 15) or (now - started > FIRST_CONNECT_S)
        else:
            gone = (exited and now - hub.last_client > 3) or (now - hub.last_client > IDLE_EXIT_S)
        if gone:
            break
    hub.stop.set()
    if proc is not None and proc.poll() is None:
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True, creationflags=NO_WINDOW)
    srv.shutdown()


def main():
    ap = argparse.ArgumentParser(description="Antigravity Accounts Dashboard")
    ap.add_argument("--serve", action="store_true", help="Serve without opening a browser window")
    ap.add_argument("--port", type=int, default=None)
    args = ap.parse_args()

    if not args.serve and bring_to_front():
        return

    hub = Hub()
    srv = make_server(hub, args.port)
    url = f"http://{srv.hostport}/#{srv.token}"
    threading.Thread(target=hub.background_loop, daemon=True).start()

    if args.serve:
        print(url, flush=True)
        try:
            srv.serve_forever(poll_interval=0.5)
        except KeyboardInterrupt:
            pass
        finally:
            hub.stop.set()
            srv.server_close()
        return

    browser = find_browser()
    if not browser:
        print(f"No Edge/Chrome found. Open manually: {url}", flush=True)
        srv.serve_forever(poll_interval=0.5)
        return

    proc = launch_window(browser, url)
    threading.Thread(target=watchdog, args=(hub, proc, srv), daemon=True).start()
    try:
        srv.serve_forever(poll_interval=0.5)
    finally:
        hub.stop.set()
        srv.server_close()


if __name__ == "__main__":
    main()
