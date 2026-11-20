#!/bin/sh
set -e

echo "Iniciando Woodesk Automation Engine..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/../docker-compose.engine.yml"

if [ -f "$COMPOSE_FILE" ]; then
    docker compose -f "$COMPOSE_FILE" up -d --build
    echo "Woodesk Automation Engine iniciado com sucesso!"
    echo "Builder UI: http://localhost:3123"
    echo "Realtime WebSocket: ws://localhost:1999"
else
    echo "Arquivo docker-compose.engine.yml não encontrado em $COMPOSE_FILE"
    exit 1
fi
