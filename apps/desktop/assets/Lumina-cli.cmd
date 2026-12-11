@echo off
setlocal
set "ELECTRON_RUN_AS_NODE=1"
"%~dp0Lumina.exe" "%~dp0resources\app.asar\dist\security-cli.cjs" %*
