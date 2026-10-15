@echo off
chcp 65001 >nul
title 聚落、营地和房屋组合工坊检视
echo.
echo 端口: 5188
echo 正在启动 Node 服务并打开浏览器: http://localhost:5188
echo (若需退出服务，关闭本窗口即可)
echo.

node server.mjs --port 5188
