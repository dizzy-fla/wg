@echo off
title Wuzzleburg Roleplay - publish
cd /d "%~dp0"
rem Sends your changes to GitHub: the Pages site updates and Render redeploys the server.
where python >nul 2>nul && (python tools\publish.py & goto done)
where py >nul 2>nul && (py -3 tools\publish.py & goto done)
if exist ".venv\Scripts\python.exe" (".venv\Scripts\python.exe" tools\publish.py & goto done)
echo Python wasn't found. Install it from https://www.python.org/downloads/
:done
pause
