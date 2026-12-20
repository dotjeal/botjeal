@echo off
setlocal

cd /d "%~dp0"

if exist .spoted.pid (
    echo Spoted already appears to be running. If this is stale, run stop-spoted.bat.
    exit /b 1
)

start "Spoted" /B cmd /c "node index.js > spoted.out.log 2> spoted.err.log"

for /f "tokens=2" %%a in ('tasklist /fi "imagename eq node.exe" /fo list ^| findstr /i "PID:"') do set LAST_NODE_PID=%%a

if defined LAST_NODE_PID (
    echo %LAST_NODE_PID% > .spoted.pid
    echo Spoted started on the newest node.exe PID: %LAST_NODE_PID%
) else (
    echo Spoted start was requested, but no node.exe PID was found.
)

endlocal
