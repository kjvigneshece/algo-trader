@echo off
setlocal
title Algo Trader - Stop

rem ===== keep PORT the same as in start_algo_trader.bat =====
set "PORT=8000"
rem ==========================================================

set "LOGDIR=%LOCALAPPDATA%\AlgoTrader\logs"

echo Stopping the Algo Trader server and Cloudflare tunnel...
if exist "%LOGDIR%\server.pid" call :killpidfile "%LOGDIR%\server.pid"
if exist "%LOGDIR%\tunnel.pid" call :killpidfile "%LOGDIR%\tunnel.pid"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do taskkill /PID %%P /T /F >nul 2>nul

timeout /t 2 /nobreak >nul
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if errorlevel 1 (
  echo Stopped. Port %PORT% is free.
) else (
  echo Something is still listening on port %PORT%. Close it manually.
)
echo.
pause
exit /b 0

:killpidfile
set "KP="
set /p KP=<%1
if defined KP taskkill /PID %KP% /T /F >nul 2>nul
del %1 >nul 2>nul
exit /b 0
