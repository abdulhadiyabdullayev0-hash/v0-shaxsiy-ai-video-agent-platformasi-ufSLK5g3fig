@echo off
rem AI Video Studio - Windows launcher.
rem   scripts\start.bat           - dev mode (http://localhost:3000)
rem   scripts\start.bat --prod    - production build + start
setlocal
cd /d "%~dp0\.."

where node >nul 2>nul
if errorlevel 1 (
  echo Xato: Node.js topilmadi. Node 20.9+ o'rnating: https://nodejs.org
  exit /b 1
)

where ffmpeg >nul 2>nul
if errorlevel 1 echo Ogohlantirish: ffmpeg topilmadi - video render ishlamaydi. O'rnatish: winget install Gyan.FFmpeg

where pnpm >nul 2>nul
if errorlevel 1 (
  echo Xato: pnpm topilmadi. O'rnatish: npm install -g pnpm
  exit /b 1
)

if not exist node_modules (
  echo Bog'liqliklar o'rnatilmoqda ^(pnpm install --frozen-lockfile^)...
  call pnpm install --frozen-lockfile
  if errorlevel 1 exit /b 1
)

if "%~1"=="--prod" (
  echo Production rejimi: build + start
  call pnpm build
  if errorlevel 1 exit /b 1
  call pnpm start
) else (
  echo Dev server: http://localhost:3000
  call pnpm dev
)
