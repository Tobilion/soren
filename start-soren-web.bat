@echo off
rem Soren browser prototype launcher (Windows, no admin).
setlocal
cd /d "%~dp0"
if not exist logs mkdir logs
echo %date% %time% start-soren-web invoked >> logs\launcher.log

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required for the browser prototype. >> logs\launcher.log
  echo Node.js is required for the browser prototype. Install Node 20.19+ or 22.12+.
  pause
  exit /b 1
)

if not exist node_modules (
  echo %date% %time% running npm ci >> logs\launcher.log
  call npm ci
  if errorlevel 1 goto fail
)

echo %date% %time% starting Vite on port 3000 >> logs\launcher.log
rem No nested quotes: the child inherits this batch file's working directory.
start "Soren Web" /min cmd /c "npm run dev"

rem Wait for the IPv4 loopback specifically; `localhost` can resolve to ::1 and hang.
set /a TRIES=0
:wait
curl -s -o nul http://127.0.0.1:3000
if not errorlevel 1 goto ready
set /a TRIES+=1
if %TRIES% GEQ 60 goto fail
timeout /t 1 >nul
goto wait

:ready
echo %date% %time% opening http://127.0.0.1:3000 >> logs\launcher.log
start "" http://127.0.0.1:3000
if errorlevel 1 goto fail
exit /b 0

:fail
echo %date% %time% FAILED in start-soren-web.bat >> logs\launcher.log
echo Soren Web failed to start. See logs\launcher.log.
pause
exit /b 1
