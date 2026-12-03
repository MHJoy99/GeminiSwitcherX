<div align="center">

<img src="docs/assets/hero-banner.svg" alt="GeminiSwitcherX: switch Google Antigravity CLI accounts in one click with live 5-hour and weekly quota dials." width="100%">

# GeminiSwitcherX: switch Antigravity CLI accounts

**Switch Google Antigravity CLI (`agy`) between your own accounts in one click.**
Keep multiple Google accounts side by side, watch live 5-hour and weekly quotas for Gemini and Claude/GPT pools, and swap from a compact Windows app or straight from your VS Code terminal.

[![License: MIT](https://img.shields.io/badge/license-MIT-2a78d6?style=flat-square)](LICENSE)
![Windows 10 and 11](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-1baf7a?style=flat-square)
![Python 3.9+](https://img.shields.io/badge/python-3.9%2B-1baf7a?style=flat-square)
![Zero Python deps](https://img.shields.io/badge/python%20deps-0-1baf7a?style=flat-square)
![Local only](https://img.shields.io/badge/data-stays%20on%20your%20PC-3662d4?style=flat-square)

[Install](#install) ·
[Dashboard](#dashboard) ·
[Terminal CLI](#terminal-cli) ·
[Architecture](docs/ARCHITECTURE.md) ·
[Security](SECURITY.md)

</div>

---

## What is GeminiSwitcherX?

**GeminiSwitcherX** (launched as **AGY Accounts** from Windows Search) is the Antigravity CLI companion to [CCSwitcherX](https://github.com/MHJoy99/CCSwitcherX). Sign in to each of your Google Antigravity accounts once; after that, switching takes under a second with zero browser logins or manual logout/login loops.

- **Tactile Glass Dashboard:** Compact 500×860 desktop window (Edge/Chrome `--app` mode) with light & dark themes, 3D circular dials for **5-Hour Session** and **This Week** usage, reset countdowns, and live model pool chips (**Gemini** + **Claude & GPT**).
- **1-Click Switching & Smart Switch:** Swap directly to any saved account, or hit **Smart switch** to automatically jump to the account with the most remaining quota.
- **2-Step Google OAuth Modal:** Add new accounts straight from the dashboard — opens Google sign-in, lets you paste the `antigravity.google/oauth-callback` code, and saves without signing out your active terminal.
- **Auto-Switch Watcher:** Configurable 5-hour & weekly thresholds (default `92% · 99%`) with `CLI only` or `CLI + Desktop` sync target.
- **Windows Search Integration:** Press `Win`, type **`agy`**, and open or pin **AGY Accounts** to Start or Taskbar.
- **Fast VS Code Terminal Helper (`agysw`):** Swap accounts directly from any terminal tab.

> Independent and unofficial tool. Not affiliated with Google. Only switches between your own accounts on your own machine.

---

## Install

**Requirements:** Windows 10/11, Python 3.9+, Microsoft Edge or Chrome, and Go 1.24+ + Git (used once by `install.ps1` to compile the local `agy-auth` engine).

```powershell
git clone https://github.com/MHJoy99/GeminiSwitcherX.git
cd GeminiSwitcherX
.\install.ps1
```

`install.ps1` will:
1. Build `bin\agy-auth.exe` locally from [`fikrilal/agy-auth`](https://github.com/fikrilal/agy-auth).
2. Create the **AGY Accounts** Start Menu shortcut (`Win` → type `agy`).
3. Add the folder to your User `PATH` so `agysw` works in any terminal.

---

## Dashboard

Open **AGY Accounts** from Windows Search (type `agy`) or run `.\Open-AntigravityAccounts.cmd`:

1. Click **Save now** on the banner to save your currently signed-in `agy` account with an alias.
2. Click **+ Add account** → **Open Google sign-in** → approve in your browser → paste the authorization code → **Complete sign-in**.
3. Click **Switch** on any saved account row to swap instantly.

---

## Terminal CLI

From any VS Code terminal or PowerShell window:

```powershell
agysw                      # Open the AGY Accounts dashboard window
agysw list                 # List saved accounts & live 5h/weekly quotas
agysw switch work          # Switch active agy account by alias or email
agysw rotate --force       # Smart-switch to the healthiest account
agysw add --alias personal # Save the currently signed-in agy account
agysw login --alias work   # Sign in and add a new Google account
```

### Resuming your chat after a swap
`agy.exe` caches its OAuth token in memory while a session is open. After swapping accounts, exit `agy` and run:

```powershell
agy -c
```

This resumes your exact conversation on the newly active account in ~1 second without losing context.

---

## Testing

```powershell
python -m unittest discover -s tests -v
```

---

## Credits & License

- Built by **MHJoy99** in the same design language as [CCSwitcherX](https://github.com/MHJoy99/CCSwitcherX).
- Credential storage and quota engine powered by [`fikrilal/agy-auth`](https://github.com/fikrilal/agy-auth) (MIT).
- Licensed under the [MIT License](LICENSE).
