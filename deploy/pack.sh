#!/bin/sh
# Серверге жіберілетін архивті жинайды: release/bunker.tar.gz
set -e
cd "$(dirname "$0")/.." && npm ci --omit=dev --silent && mkdir -p release
tar -czf release/bunker.tar.gz --owner=0 --group=0 server.js game.js content.js package.json package-lock.json public pana party node_modules deploy/install.sh deploy/ORNATU.md
