param(
  [int]$Port = 8080
)
$nodeExe = "C:\Program Files\nodejs\node.exe"
if(-Not (Test-Path $nodeExe)){
  Write-Error "Node executable not found at $nodeExe; please install Node.js or update the path."
  exit 1
}

$cwd = (Get-Location).Path
$script = Join-Path $cwd "local-server.js"
if(-Not (Test-Path $script)){
  Write-Error "local-server.js not found in current folder: $cwd"
  exit 1
}

$proc = Start-Process -FilePath $nodeExe -ArgumentList "$script" -WorkingDirectory $cwd -PassThru
Set-Content -Path ".server.pid" -Value $proc.Id -Force
Write-Output "Started node server (PID: $($proc.Id)) on port $Port"
Write-Output "To stop: .\scripts\stop-node-server.ps1"
