#!/usr/bin/env bash
# ==============================================================================
# WooCRM Flows — Automated White-label Image Builder
# ==============================================================================
set -e

REPO_URL="https://github.com/baptisteArno/typebot.io.git"
TARGET_TAG="v2.30.0"
WORK_DIR="./temp-typebot-src"
REGISTRY_BUILDER="ghcr.io/fluowai/woocrm-flows-builder:latest"
REGISTRY_VIEWER="ghcr.io/fluowai/woocrm-flows-viewer:latest"

echo "===================================================================="
echo " WooCRM Flows — Compilação de Imagens 100% White-label"
echo "===================================================================="

# 1. Clonar repositório base se não existir
if [ ! -d "$WORK_DIR" ]; then
  echo "[1/4] Clonando Typebot ($TARGET_TAG)..."
  git clone --depth 1 --branch "$TARGET_TAG" "$REPO_URL" "$WORK_DIR"
else
  echo "[1/4] Diretório $WORK_DIR já existe, prosseguindo..."
fi

# 2. Executar script de higienização de marca
echo "[2/4] Executando substituição de marca e desativação de telemetria..."
node ./rebrand.js "$WORK_DIR"

# 3. Compilar Docker Builder
echo "[3/4] Compilando Dockerfile do Builder..."
docker build \
  -f "$WORK_DIR/apps/builder/Dockerfile" \
  -t "$REGISTRY_BUILDER" \
  "$WORK_DIR"

# 4. Compilar Docker Viewer
echo "[4/4] Compilando Dockerfile do Viewer..."
docker build \
  -f "$WORK_DIR/apps/viewer/Dockerfile" \
  -t "$REGISTRY_VIEWER" \
  "$WORK_DIR"

echo "===================================================================="
echo " Sucesso! Imagens compiladas:"
echo " - $REGISTRY_BUILDER"
echo " - $REGISTRY_VIEWER"
echo "===================================================================="
echo "Para publicar no registro privado, execute:"
echo "  docker push $REGISTRY_BUILDER"
echo "  docker push $REGISTRY_VIEWER"
