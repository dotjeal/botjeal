@echo off
setlocal

cd /d "%~dp0"

if exist .klipp.pid (
    echo Klipp already appears to be running. If this is stale, run stop-klipp.bat.
    exit /b 1
)

start "Klipp" /B cmd /c "node index.js > klipp.out.log 2> klipp.err.log"

for /f "tokens=2" %%a in ('tasklist /fi "imagename eq node.exe" /fo list ^| findstr /i "PID:"') do set LAST_NODE_PID=%%a

if defined LAST_NODE_PID (
    echo %LAST_NODE_PID% > .klipp.pid
    echo Klipp started on the newest node.exe PID: %LAST_NODE_PID%
) else (
    echo Klipp start was requested, but no node.exe PID was found.
)

endlocal
