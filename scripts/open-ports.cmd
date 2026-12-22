@echo off
rem Lets a phone on the same private Wi-Fi reach the API (4100), Expo (8082) and the dashboard (5174).
rem Windows asks for administrator approval. To undo: Remove-NetFirewallRule -DisplayName "Time Tracker"
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -Command "if (-not (Get-NetFirewallRule -DisplayName 'Time Tracker' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -DisplayName 'Time Tracker' -Direction Inbound -Protocol TCP -LocalPort 4100,5174,8082 -Action Allow -Profile Private | Out-Null }; Get-NetFirewallRule -DisplayName 'Time Tracker' | Format-Table DisplayName, Enabled, Profile, Action; Get-NetConnectionProfile | Format-Table Name, NetworkCategory"
echo If NetworkCategory says Public, change this Wi-Fi to Private in Windows settings.
pause
