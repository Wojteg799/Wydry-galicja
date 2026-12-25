@echo off
cd /d "%~dp0"
title Wydry Galicja - Szybki start

echo ==================================================
echo   Wydry Galicja - szybki tryb produkcyjny (bez lagow)
echo ==================================================
echo.

if exist "%~dp0node-portable\node.exe" (
    set "PATH=%~dp0node-portable;%PATH%"
    goto node_ok
)

where node >nul 2>&1
if not errorlevel 1 goto node_ok

if exist "C:\Users\ketjo\Desktop\node-portable\node-v22.16.0-win-x64\node.exe" set "PATH=C:\Users\ketjo\Desktop\node-portable\node-v22.16.0-win-x64;%PATH%"

where node >nul 2>&1
if not errorlevel 1 goto node_ok

echo [BLAD] Nie znaleziono Node.js w systemie.
pause
exit /b 1

:node_ok
if exist "node_modules" goto deps_ok

echo Instalowanie zaleznosci (pierwsze uruchomienie)...
call npm.cmd install
if errorlevel 1 goto err

:deps_ok
if exist ".next\BUILD_ID" goto start_server

echo Budowanie aplikacji (jednorazowo przed uruchomieniem)...
call npm.cmd run build
if errorlevel 1 goto err

:start_server
echo Uruchamianie gotowej aplikacji pod adresem http://localhost:3000 ...
echo Przejscia miedzy kartami beda natychmiastowe.
echo Aby zatrzymac aplikacje, zamknij to okno lub nacisnij Ctrl+C.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
call npm.cmd run start

echo.
echo Serwer zakonczyl prace.
pause
exit /b 0

:err
echo.
echo [BLAD] Nie udalo sie uruchomic aplikacji.
pause
exit /b 1