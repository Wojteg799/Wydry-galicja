@echo off
cd /d "%~dp0"
set "APP_DIR=%~dp0"
title Wydry Galicja - Szybki start

echo ==================================================
echo   Wydry Galicja - szybki tryb produkcyjny (bez lagow)
echo ==================================================
echo.

if exist "%APP_DIR%node-portable\node.exe" (
    set "PATH=%APP_DIR%node-portable;%PATH%"
    goto node_ok
)

where node >nul 2>&1
if not errorlevel 1 goto node_ok

if exist "%ProgramFiles%\nodejs\node.exe" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
    goto node_ok
)

if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
    set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
    goto node_ok
)

if exist "C:\Users\ketjo\Desktop\node-portable\node-v22.16.0-win-x64\node.exe" (
    set "PATH=C:\Users\ketjo\Desktop\node-portable\node-v22.16.0-win-x64;%PATH%"
    goto node_ok
)

echo Nie znaleziono Node.js w systemie - pobieram przenosny Node.js (ok. 34 MB)...
set "WYDRY_NODE_DEST=%APP_DIR%node-portable"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; $ProgressPreference='SilentlyContinue'; $dst=$env:WYDRY_NODE_DEST; $tmp=Join-Path $env:TEMP ('wydry-node-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Force -Path $tmp | Out-Null; try { $zip=Join-Path $tmp 'node.zip'; Invoke-WebRequest -Uri 'https://nodejs.org/dist/v22.16.0/node-v22.16.0-win-x64.zip' -OutFile $zip -UseBasicParsing; [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $tmp); $inner=Join-Path $tmp 'node-v22.16.0-win-x64'; if (Test-Path $dst) { Remove-Item -Path $dst -Recurse -Force }; Move-Item -Path $inner -Destination $dst } finally { if (Test-Path $tmp) { Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue } }"
if errorlevel 1 goto node_err

if exist "%APP_DIR%node-portable\node.exe" (
    set "PATH=%APP_DIR%node-portable;%PATH%"
    goto node_ok
)

:node_err
echo [BLAD] Nie udalo sie znalezc ani pobrac Node.js. Sprawdz polaczenie z internetem.
pause
exit /b 1

:node_ok
if not exist "%APP_DIR%.env.local" (
    echo [INFO] Brak pliku .env.local - aplikacja uruchomi sie w trybie lokalnym.
    echo        Aby laczyc sie ze wspolna baza druzyny, wklej plik .env.local do tego folderu.
    echo.
)

if exist "node_modules" goto deps_ok

echo Instalowanie zaleznosci (pierwsze uruchomienie - moze potrwac 1-2 minuty)...
call npm.cmd install
if errorlevel 1 goto err

:deps_ok
set "NEED_BUILD=0"
if not exist ".next\BUILD_ID" set "NEED_BUILD=1"

set "CURRENT_REV="
where git >nul 2>&1
if errorlevel 1 goto after_rev_check
for /f "delims=" %%i in ('git rev-parse HEAD 2^>nul') do set "CURRENT_REV=%%i"
if not defined CURRENT_REV goto after_rev_check

set "BUILT_REV="
if exist ".next\WYDRY_BUILT_REV" set /p BUILT_REV=<".next\WYDRY_BUILT_REV"
if /I not "%CURRENT_REV%"=="%BUILT_REV%" set "NEED_BUILD=1"

:after_rev_check
if "%NEED_BUILD%"=="0" goto start_server

echo Budowanie aplikacji (nowa wersja lub pierwsze uruchomienie)...
call npm.cmd run build
if errorlevel 1 goto err
if defined CURRENT_REV >".next\WYDRY_BUILT_REV" echo %CURRENT_REV%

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
