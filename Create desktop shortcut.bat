@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\RS3 House Planner.lnk'); $s.TargetPath = '%~dp0Start RS3 House Planner.bat'; $s.WorkingDirectory = '%~dp0'; $s.IconLocation = '%SystemRoot%\System32\shell32.dll,150'; $s.Description = 'Open the RS3 House Planner'; $s.Save()"
if errorlevel 1 (
  echo Could not make the shortcut.
) else (
  echo The shortcut "RS3 House Planner" is now on your desktop.
)
pause
