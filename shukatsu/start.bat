@echo off
REM Windows: double-click to start the local server and open the desk
cd /d "%~dp0"
start "" http://localhost:8417
python -m http.server 8417 --bind 127.0.0.1
