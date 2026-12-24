@echo off
setlocal
title Algo Trader - Daily Start

rem ===== EDIT THESE IF YOUR FOLDER OR PORT CHANGES =====
set "REPO=C:\Users\kjvig\OneDrive\GITREPO\algo-trader"
set "PORT=8000"
rem =====================================================

set "BACKEND=%REPO%\backend"
set "PY=%REPO%\.venv\Scripts\python.exe"
set "CFLOG=%TEMP%\algo_cloudflared.log"

if not exist "%BACKEND%\app" goto nobackend
if not exist "%PY%" goto novenv
where git >nul 2>nul
if errorlevel 1 goto nogit
where cloudflared >nul 2>nul
if errorlevel 1 goto nocf

echo.
echo [1/5] Pulling latest code from Git...
cd /d "%REPO%"
git pull
if errorlevel 1 goto pullfailed
goto pulled

:pullfailed
echo.
echo git pull FAILED. See the message above. Common causes: local changes
echo that conflict, no internet, or you are not signed in to GitHub.
choice /c YN /m "Continue with the code you already have"
if errorlevel 2 exit /b 1

:pulled
echo.
echo [2/5] Checking that port %PORT% is free...
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if not errorlevel 1 goto portbusy

echo.
echo [3/5] Installing Python requirements...
cd /d "%BACKEND%"
"%PY%" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto pipfailed

echo.
echo [4/5] Starting the API server in a new window...
start "Algo Trader - Server" /D "%BACKEND%" cmd /k ""%PY%" -m uvicorn app.main:app --reload --port %PORT%"

set /a tries=0
:waitserver
curl.exe -s -f -o nul http://127.0.0.1:%PORT%/health
if not errorlevel 1 goto serverup
set /a tries+=1
if %tries% geq 40 goto servertimeout
timeout /t 1 /nobreak >nul
goto waitserver

:servertimeout
echo.
echo The server did not answer on port %PORT% after 40 seconds.
echo Check the "Algo Trader - Server" window for the error.
pause
exit /b 1

:serverup
echo Server is up.

echo.
echo [5/5] Starting the Cloudflare tunnel in a new window...
del "%CFLOG%" >nul 2>nul
start "Algo Trader - Cloudflare Tunnel" cmd /k cloudflared tunnel --url http://127.0.0.1:%PORT% --logfile "%CFLOG%"

set "CFURL="
set /a tries=0
:waiturl
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "[regex]::Match([string](Get-Content -Raw -ErrorAction SilentlyContinue '%CFLOG%'), 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com').Value"`) do set "CFURL=%%U"
if defined CFURL goto goturl
set /a tries+=1
if %tries% geq 45 goto urltimeout
timeout /t 1 /nobreak >nul
goto waiturl

:urltimeout
echo.
echo Could not find the tunnel URL after 45 seconds.
echo Look in the "Algo Trader - Cloudflare Tunnel" window for a line with trycloudflare.com
pause
exit /b 1

:goturl
<nul set /p "=%CFURL%" | clip
echo.
echo ==========================================================
echo   YOUR PUBLIC URL (copied to clipboard):
echo.
echo   %CFURL%
echo.
echo   Health check : %CFURL%/health
echo   API docs     : %CFURL%/docs
echo   WebSocket    : wss://%CFURL:https://=%/ws/quote/NIFTY
echo ==========================================================
echo.
echo It may take 10-30 seconds before the URL opens in a browser.
echo The URL changes every day. Anyone with it can reach your app,
echo so don't share it. Close the Server and Tunnel windows to stop.
echo.
pause
exit /b 0

:nobackend
echo Could not find "%BACKEND%\app". Check the REPO path at the top of this file.
pause
exit /b 1

:novenv
echo Could not find "%PY%".
echo Create the virtual environment first:  python -m venv "%REPO%\.venv"
pause
exit /b 1

:nogit
echo Git is not installed or not in PATH. Install it from git-scm.com, then run this again.
pause
exit /b 1

:nocf
echo cloudflared is not installed or not in PATH.
echo Install it with:  winget install --id Cloudflare.cloudflared
pause
exit /b 1

:portbusy
echo.
echo Port %PORT% is already in use, probably by yesterday's server window.
echo Close the old "Algo Trader - Server" and tunnel windows, then run this again.
pause
exit /b 1

:pipfailed
echo.
echo pip install FAILED. See the error above.
pause
exit /b 1
