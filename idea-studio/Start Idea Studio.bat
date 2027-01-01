@echo off
title Idea Studio — Game Dev Sketchbook
cd /d "%~dp0"
echo Starting Idea Studio...
start "" cmd /c "timeout /t 2 /nobreak >nul && start msedge --app=http://localhost:5175"
npm run dev
