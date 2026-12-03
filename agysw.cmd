@echo off
rem Fast terminal helper for Antigravity CLI account switching.
rem Usage:
rem   agysw                  -> open dashboard window
rem   agysw list             -> list saved accounts & quotas
rem   agysw switch <alias>   -> swap active agy account instantly
rem   agysw rotate           -> smart-switch to account with most quota
rem   agysw add              -> save currently logged-in agy account
rem   agysw login --alias X  -> sign in to a new Google account
setlocal
if "%~1"=="" (
  call "%~dp0Open-AntigravityAccounts.cmd"
  exit /b %errorlevel%
)
"%~dp0bin\agy-auth.exe" %*
