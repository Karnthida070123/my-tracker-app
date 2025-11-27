if(Test-Path ".server.pid"){
  $pid = Get-Content ".server.pid" | Out-String | ForEach-Object { $_.Trim() };
  if($pid -match "^\d+$"){
    $pidInt = [int]$pid
    try{ Stop-Process -Id $pidInt -Force -ErrorAction Stop; Remove-Item -Path ".server.pid" -ErrorAction SilentlyContinue; Write-Output "Stopped process $pidInt" } catch { Write-Warning "Could not stop process $pidInt: $_" }
  } else {
    Write-Warning ".server.pid does not contain a valid PID"
  }
} else {
  Write-Warning "No .server.pid found — server may not be running";
}
