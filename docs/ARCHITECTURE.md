# Architecture

GeminiSwitcherX is intentionally small, zero-dependency, and local-only:

```
┌──────────────────────────────────────────────────────────┐
│  AGY Accounts Window (Edge / Chrome --app, 500x860)      │
│  src/web/index.html + app.css + app.js                   │
│  • 3D tactile circular dials (5-Hour & Weekly)           │
│  • Model pool chips (Gemini, Claude & GPT)               │
│  • 2-step Google OAuth modal & Auto-switch controls      │
└──────────────────────┬───────────────────────────────────┘
                       │ 127.0.0.1:41420+ (X-Token + SSE)
┌──────────────────────▼───────────────────────────────────┐
│  Python Stdlib Server + Auto-Switch Watcher              │
│  src/antigravity_accounts.py                             │
│  • Strict Host check, per-launch token, CSP              │
│  • Background quota refresh & threshold auto-switch      │
│  • Watchdog exits server cleanly when window closes      │
└──────────────────────┬───────────────────────────────────┘
                       │ subprocess (JSON, NO_WINDOW)
┌──────────────────────▼───────────────────────────────────┐
│  Local Go Auth Engine (bin/agy-auth.exe)                 │
│  • Reads/writes Windows Credential Manager               │
│    (service "gemini", user "antigravity")                │
│  • Mirrors ~/.gemini/antigravity-cli/antigravity-oauth-token
│  • Fetches live 5h & weekly quotas per account           │
└──────────────────────────────────────────────────────────┘
```

## Key Design Decisions

1. **Zero Python dependencies:** Uses only Python 3.9+ standard library (`http.server`, `subprocess`, `threading`, `ctypes`) so it launches in milliseconds without virtualenvs or Electron bloat.
2. **2-Step OAuth Login (`/api/login/start` → `/api/login/finish`):** `agy-auth login` prints a Google OAuth URL, opens the browser, and reads the authorization code from `antigravity.google/oauth-callback` on stdin. The server keeps the pending process handle keyed by a random `job_id`, feeds the pasted code cleanly, and terminates any abandoned login process automatically.
3. **Windows port safety:** `allow_reuse_address = False` ensures two local apps never silently co-bind the same loopback port on Windows.
