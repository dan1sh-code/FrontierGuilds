@echo off
title Frontier Guilds - Local Server
cd /d %~dp0

echo =====================================
echo   FRONTIER GUILDS - RUNNING SERVER
echo =====================================
echo.

where dotnet >nul 2>&1
if %errorlevel% equ 0 (
    echo Menjalankan launcher C# di http://127.0.0.1:8010 ...
    start "" http://127.0.0.1:8010
    dotnet run --project tools\csharp-launcher\FrontierGuildsLauncher.csproj
    pause
    exit
)

python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Python tidak ditemukan dan .NET juga belum terpasang.
    echo Install Python dari https://python.org atau .NET SDK dari https://dotnet.microsoft.com
    pause
    exit
)

echo .NET belum ditemukan, memakai fallback Python server.
echo Menjalankan game di http://127.0.0.1:8010 ...
start "" http://127.0.0.1:8010
python -m http.server 8010 --bind 127.0.0.1

pause
