@echo off
setlocal

cd /d "%~dp0"

if not exist .spoted.pid (
    echo No .spoted.pid file found.
    exit /b 0
)

set /p SPOTED_PID=<.spoted.pid

if "%SPOTED_PID%"=="" (
    del .spoted.pid
    echo Removed empty .spoted.pid file.
    exit /b 0
)

taskkill /PID %SPOTED_PID% /F >nul 2>nul

if errorlevel 1 (
    echo PID %SPOTED_PID% was not running.
) else (
    echo Stopped Spoted PID %SPOTED_PID%.
)

del .spoted.pid
endlocal
