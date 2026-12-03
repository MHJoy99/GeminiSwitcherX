# Changelog

All notable changes to **GeminiSwitcherX** are documented here.

## [1.0.0] - 2026-12-03

### Added
- **AGY Accounts desktop dashboard:** Tactile glass UI with light/dark themes, 3D circular dials for **5-Hour Session** and **This Week** usage, and live model pool chips (**Gemini** + **Claude & GPT**).
- **1-click account switching:** Instant swap between saved Google Antigravity CLI (`agy`) accounts via Windows Credential Manager and token file mirror.
- **2-step OAuth sign-in modal:** Add new Google accounts right from the dashboard using the `antigravity.google/oauth-callback` authorization code without logging out your active session.
- **Auto-switch watcher:** Configurable 5-hour and weekly usage thresholds (`92% · 99%` default), `CLI only` vs `CLI + Desktop` target toggle, and automatic switch to the healthiest saved account.
- **Fast terminal helper (`agysw`):** Instant CLI commands (`agysw list`, `agysw switch <alias>`, `agysw rotate`, `agysw add`, `agysw login`) usable from any VS Code terminal.
- **Windows Start Menu integration (`install.ps1`):** Installs **AGY Accounts** with a custom sapphire icon so it appears in Windows Search and can be pinned to Start or Taskbar.
