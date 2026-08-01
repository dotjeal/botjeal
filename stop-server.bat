@echo off
setlocal

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root=(Resolve-Path '%~dp0').Path; " ^
  "$pidFile=Join-Path $root '.botjeal.pid'; " ^
  "if(-not (Test-Path $pidFile)){ Write-Host 'No Botjeal PID file found. Server does not appear to be running.'; exit 0; } " ^
  "$pidValue=Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1; " ^
  "if(-not $pidValue){ Remove-Item $pidFile -Force -ErrorAction SilentlyContinue; Write-Host 'Removed empty PID file.'; exit 0; } " ^
  "$proc=Get-Process -Id ([int]$pidValue) -ErrorAction SilentlyContinue; " ^
  "if($proc){ Stop-Process -Id $proc.Id -Force; Write-Host ('Botjeal stopped PID ' + $proc.Id); } " ^
  "else { Write-Host ('No running process found for PID ' + $pidValue + '. Removing stale PID file.'); } " ^
  "Remove-Item $pidFile -Force -ErrorAction SilentlyContinue;"

exit /b %ERRORLEVEL%
