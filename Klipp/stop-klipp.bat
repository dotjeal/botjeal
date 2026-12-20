@echo off
setlocal

cd /d "%~dp0"

if not exist .klipp.pid (
    echo No .klipp.pid file found.
    exit /b 0
)

set /p KLIPP_PID=<.klipp.pid

if "%KLIPP_PID%"=="" (
    del .klipp.pid
    echo Removed empty .klipp.pid file.
    exit /b 0
)

taskkill /PID %KLIPP_PID% /F >nul 2>nul

if errorlevel 1 (
    echo PID %KLIPP_PID% was not running.
) else (
    echo Stopped Klipp PID %KLIPP_PID%.
)

del .klipp.pid
endlocal
