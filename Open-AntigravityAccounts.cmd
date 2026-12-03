@echo off
rem Launches the Antigravity Accounts dashboard window (hidden pythonw console).
setlocal
set "PYW=pythonw.exe"
where pythonw.exe >nul 2>nul || set "PYW=python.exe"
start "" "%PYW%" "%~dp0src\antigravity_accounts.py" %*
