@echo off
setlocal
title Algo Trader - Daily Start

rem ===== EDIT THESE IF YOUR FOLDER OR PORT CHANGES =====
set "REPO=C:\Users\kjvig\OneDrive\GITREPO\algo-trader"
set "PORT=8000"
rem =====================================================

set "BACKEND=%REPO%\backend"
set "PY=%REPO%\.venv\Scripts\python.exe"
set "LOGDIR=%LOCALAPPDATA%\AlgoTrader\logs"
set "CFERR=%LOGDIR%\tunnel.err.log"

if not exist "%BACKEND%\app" goto nobackend
if not exist "%PY%" goto novenv
where git >nul 2>nul
if errorlevel 1 goto nogit
where cloudflared >nul 2>nul
if errorlevel 1 goto nocf
if not exist "%LOGDIR%" mkdir "%LOGDIR%"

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
echo [2/5] Stopping any copy that is still running from before...
call :killold
timeout /t 2 /nobreak >nul
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if not errorlevel 1 goto portbusy

echo.
echo [3/5] Installing Python requirements...
cd /d "%BACKEND%"
"%PY%" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto pipfailed

echo.
echo [4/5] Starting the API server in the background...
powershell -NoProfile -Command "$p = Start-Process -FilePath '%PY%' -ArgumentList '-m','uvicorn','app.main:app','--port','%PORT%' -WorkingDirectory '%BACKEND%' -WindowStyle Hidden -RedirectStandardOutput '%LOGDIR%\server.out.log' -RedirectStandardError '%LOGDIR%\server.err.log' -PassThru; Set-Content -Path '%LOGDIR%\server.pid' -Value $p.Id"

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
echo The server did not answer on port %PORT% after 40 seconds. Last log lines:
echo ----------------------------------------------------------
powershell -NoProfile -Command "Get-Content -Tail 20 '%LOGDIR%\server.err.log'"
echo ----------------------------------------------------------
pause
exit /b 1

:serverup
echo Server is up.

echo.
echo [5/5] Starting the Cloudflare tunnel in the background...
del "%CFERR%" >nul 2>nul
powershell -NoProfile -Command "$p = Start-Process -FilePath 'cloudflared' -ArgumentList 'tunnel','--url','http://127.0.0.1:%PORT%' -WindowStyle Hidden -RedirectStandardOutput '%LOGDIR%\tunnel.out.log' -RedirectStandardError '%CFERR%' -PassThru; Set-Content -Path '%LOGDIR%\tunnel.pid' -Value $p.Id"

set "CFURL="
set /a tries=0
:waiturl
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "[regex]::Match([string](Get-Content -Raw -ErrorAction SilentlyContinue '%CFERR%'), 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com').Value"`) do set "CFURL=%%U"
if defined CFURL goto goturl
set /a tries+=1
if %tries% geq 45 goto urltimeout
timeout /t 1 /nobreak >nul
goto waiturl

:urltimeout
echo.
echo Could not find the tunnel URL after 45 seconds. Last log lines:
echo ----------------------------------------------------------
powershell -NoProfile -Command "Get-Content -Tail 20 '%CFERR%'"
echo ----------------------------------------------------------
pause
exit /b 1

:goturl
<nul set /p "=%CFURL%" | clip
> "%LOGDIR%\current_url.txt" echo %CFURL%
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
echo The app and the tunnel are running hidden in the background.
echo You can close this window. To stop them, run stop_algo_trader.bat
echo Logs are in: %LOGDIR%
echo The URL changes every day. Anyone with it can reach your app,
echo so don't share it.
echo.
pause
exit /b 0

:killold
if exist "%LOGDIR%\server.pid" call :killpidfile "%LOGDIR%\server.pid"
if exist "%LOGDIR%\tunnel.pid" call :killpidfile "%LOGDIR%\tunnel.pid"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do taskkill /PID %%P /T /F >nul 2>nul
exit /b 0

:killpidfile
set "KP="
set /p KP=<%1
if defined KP taskkill /PID %KP% /T /F >nul 2>nul
del %1 >nul 2>nul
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
echo Port %PORT% is still in use by another program. Close it, or change PORT
echo at the top of this file, then run this again.
pause
exit /b 1

:pipfailed
echo.
echo pip install FAILED. See the error above.
pause
exit /b 1
