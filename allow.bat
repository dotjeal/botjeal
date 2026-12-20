@echo off
powershell -ExecutionPolicy Bypass -Command "pm2 restart botjeal; pm2 logs botjeal"

