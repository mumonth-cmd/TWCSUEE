@echo off
title MotionTrack
echo Starting MotionTrack...

start "Backend API :3001" cmd /k "cd /d %~dp0 && node server/index.js"
timeout /t 1 /nobreak >nul
start "Frontend :5173" cmd /k "cd /d %~dp0 && npx vite --open"

echo Both servers started.
