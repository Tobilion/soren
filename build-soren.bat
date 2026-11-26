@echo off
rem Full Soren build: install, lint, test, bundle, NSIS installer. No admin needed.
setlocal
cd /d "%~dp0"
if not exist logs mkdir logs
echo %date% %time% build-soren invoked >> logs\launcher.log

call npm ci
if errorlevel 1 goto fail
call npm run lint
if errorlevel 1 goto fail
call npm test
if errorlevel 1 goto fail
call npm run build
if errorlevel 1 goto fail
call npm run dist
if errorlevel 1 goto fail

echo %date% %time% build succeeded: release\Soren Setup 1.0.0.exe >> logs\launcher.log
exit /b 0

:fail
echo %date% %time% FAILED in build-soren.bat >> logs\launcher.log
echo Build failed. See logs\launcher.log and the output above.
pause
exit /b 1
