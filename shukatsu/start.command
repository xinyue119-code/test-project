#!/bin/bash
# macOS / Linux：双击或在终端运行，启动本地服务器并打开工作台
cd "$(dirname "$0")"
PORT=8417
( sleep 1; (open "http://localhost:$PORT" 2>/dev/null || xdg-open "http://localhost:$PORT" 2>/dev/null) ) &
python3 -m http.server "$PORT" --bind 127.0.0.1
