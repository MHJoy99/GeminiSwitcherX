# Security Policy

GeminiSwitcherX is a local-only Windows utility that manages your own Google Antigravity CLI (`agy`) accounts on your own computer.

## Security Model

- **Loopback only:** The dashboard HTTP server binds strictly to `127.0.0.1` (default port `41420+`) with `allow_reuse_address = False` to prevent Windows port hijacking.
- **Per-launch authentication:** Every launch generates a fresh cryptographic token (`secrets.token_urlsafe(24)`). The token is passed to the app window via the URL fragment (`#<token>`, never sent to any remote server) and verified with constant-time `hmac.compare_digest` on every `/api/*` request.
- **Host & CSP enforcement:** Every request must match the exact bound `Host` header (preventing DNS rebinding), and all responses set a strict Content-Security-Policy (`default-src 'none'`).
- **No secrets in the browser or repo:** OAuth refresh tokens stay in Windows Credential Manager (`gemini`/`antigravity`) and the local `agy-auth` encrypted vault. The dashboard UI only receives display metadata (alias, email, plan, quota percentages, and reset timestamps).
- **Zero telemetry:** GeminiSwitcherX makes no outbound network calls of its own; quota checks and OAuth exchanges are performed solely by the local `agy-auth` binary directly against Google's official endpoints.

## Reporting a Vulnerability

If you discover a security issue, please open a private security advisory on GitHub rather than posting exploit details publicly.
