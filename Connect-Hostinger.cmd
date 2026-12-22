@echo off
setlocal
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $dir=Join-Path $env:LOCALAPPDATA 'AceWebPro'; [void][IO.Directory]::CreateDirectory($dir); $key=Read-Host 'New Hostinger API token (hidden)' -AsSecureString; if(!$key.Length){throw 'No token entered'}; [IO.File]::WriteAllText((Join-Path $dir 'hostinger.dpapi'),(ConvertFrom-SecureString $key)); Write-Host 'Saved for this Windows user. Restart Start.cmd, then open Settings and test the connection.'"
pause
