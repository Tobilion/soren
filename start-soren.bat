@echo off
rem Soren desktop launcher (Windows, no admin). All paths are quoted for spaces.
setlocal
cd /d "%~dp0"
if not exist logs mkdir logs
echo %date% %time% start-soren invoked >> logs\launcher.log

set "EXE=%~dp0release\win-unpacked\Soren.exe"
if exist "%EXE%" (
  echo %date% %time% launching packaged app >> logs\launcher.log
  start "" "%EXE%"
  if errorlevel 1 goto fail
  exit /b 0
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run Soren from source. >> logs\launcher.log
  echo Node.js is required to run Soren from source. Install Node 20.19+ or 22.12+.
  pause
  exit /b 1
)

if not exist node_modules (
  echo %date% %time% running npm ci >> logs\launcher.log
  call npm ci
  if errorlevel 1 goto fail
)

rem Electron needs BOTH the built renderer and the bundled main/preload scripts.
rem `npm run build` empties dist, so build the renderer first.
if not exist dist\index.html (
  echo %date% %time% building renderer >> logs\launcher.log
  call npm run build
  if errorlevel 1 goto fail
)
if not exist dist\main\main.cjs (
  echo %date% %time% building main/preload >> logs\launcher.log
  call npm run electron:build
  if errorlevel 1 goto fail
)

echo %date% %time% launching dev app >> logs\launcher.log
call npm run electron
if errorlevel 1 goto fail
exit /b 0

:fail
echo %date% %time% FAILED in start-soren.bat >> logs\launcher.log
echo Soren failed to start. See logs\launcher.log.
pause
exit /b 1
