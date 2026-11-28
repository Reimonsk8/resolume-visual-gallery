@echo off
set "URL=%~1"
if "%URL%"=="" set "URL=http://localhost:5173/output.html"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (
  echo Chrome was not found. Open %URL% manually.
  exit /b 1
)
start "" "%CHROME%" --new-window --app="%URL%" --window-size=1920,1080 --disable-infobars
