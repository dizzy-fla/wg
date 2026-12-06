@echo off
title Wuzzleburg Roleplay - local test server
cd /d "%~dp0"
rem Runs the game on this PC for testing: http://127.0.0.1:5070
rem (Players online use the Render server, not this one.)
if exist ".venv\Scripts\python.exe" goto havepy
echo First run: setting up Python...
py -3 -m venv .venv 2>nul
if not exist ".venv\Scripts\python.exe" python -m venv .venv
if exist ".venv\Scripts\python.exe" goto havepy
echo Python 3 isn't installed. Get it from https://www.python.org/downloads/ (tick "Add python.exe to PATH").
pause
exit /b 1
:havepy
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check flask flask-sock gTTS
if errorlevel 1 (echo Installing packages failed. Check your internet connection. & pause & exit /b 1)
start "" http://127.0.0.1:5070
".venv\Scripts\python.exe" server.py
pause
