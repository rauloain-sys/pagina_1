@echo off
title El muro de la felicidad - Servidor
echo ===================================================
echo   Iniciando "El Muro de la Felicidad" 🌸😊
echo ===================================================
echo.
echo [1/3] Instalando dependencias de Node.js...
call npm install
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Error instalando dependencias. Asegurate de tener Node.js instalado.
    pause
    exit /b %errorlevel%
)

echo.
echo [2/3] Compilando el frontend (Vite)...
call npm run build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Error al compilar con Vite.
    pause
    exit /b %errorlevel%
)

echo.
echo [3/3] Iniciando el servidor en el puerto 3000...
echo.
echo ===================================================
echo   ¡Listo! El servidor esta corriendo en:
echo   👉 http://localhost:3000
echo   (Se abrira tu navegador automaticamente)
echo ===================================================
echo.
start http://localhost:3000
node server.js
pause
