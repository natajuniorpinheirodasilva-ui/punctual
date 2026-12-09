@echo off
rem Opens the API (8080) and the site (3000) in two minimized terminals. Ctrl+C in each to stop.
start "Punctual - API" /min /d "%~dp0bizly-api" cmd /k go run ./cmd/api
start "Punctual - Site" /min /d "%~dp0bizly-frontend" cmd /k npm.cmd run dev
