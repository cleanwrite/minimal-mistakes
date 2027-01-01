@echo off
cd /d "%~dp0.."
node tools\writer.cjs
if errorlevel 1 pause
