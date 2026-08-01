@echo off
setlocal

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root=(Resolve-Path '%~dp0').Path; " ^
  "$pidFile=Join-Path $root '.botjeal.pid'; " ^
  "if(Test-Path $pidFile){ " ^
  "  $oldPid=Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1; " ^
  "  if($oldPid -and (Get-Process -Id ([int]$oldPid) -ErrorAction SilentlyContinue)){ Write-Host ('Botjeal is already running with PID ' + $oldPid); exit 0; } " ^
  "  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue; " ^
  "} " ^
  "$node=(Get-Command node -ErrorAction SilentlyContinue).Source; " ^
  "if(-not $node){ $candidate='C:\Users\Rats\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'; if(Test-Path $candidate){ $node=$candidate; } } " ^
  "if(-not $node){ Write-Error 'node.exe was not found. Install Node.js or add it to PATH.'; exit 1; } " ^
  "$out=Join-Path $root 'botjeal.out.log'; " ^
  "$err=Join-Path $root 'botjeal.err.log'; " ^
  "$proc=Start-Process -FilePath $node -ArgumentList 'index.js' -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru; " ^
  "Set-Content -Path $pidFile -Value $proc.Id; " ^
  "Write-Host ('Botjeal started with PID ' + $proc.Id); " ^
  "Write-Host ('Logs: ' + $out + ' and ' + $err);"

exit /b %ERRORLEVEL%
