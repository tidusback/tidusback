#!/bin/bash
set -euo pipefail

# Only run in Claude Code on the web
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR"

echo "Installing npm dependencies..."
npm install

echo "Starting the app server on port 3000..."
nohup node index.js > /tmp/fliptrack-server.log 2>&1 &
echo "Server started (PID $!)"
