#!/usr/bin/env bash
# ==============================================================================
# portainer-deploy.sh — cria (ou atualiza) a stack de produção no Portainer
#                       usando a imagem já construída pelo CI.
#
# O CI constrói a imagem e publica-a no GHCR; este script entrega-a ao
# Portainer pela API:
#
#   1. autentica (API key da Portainer BE ou utilizador/senha da CE);
#   2. prepara o compose de produção (remove o bloco `build:` e fixa a
#      imagem construída — o Portainer faz pull, não build);
#   3. procura a stack pelo nome; se existir, atualiza; se não, cria;
#      em ambos os casos a API do Portainer redeploya a stack;
#   4. espera que a stack fique ativa.
#
# Variáveis de ambiente (obrigatórias salvo indicação):
#
#   PORTAINER_URL             ex.: https://core.wootech.com.br
#   PORTAINER_API_KEY         token da Portainer BE (opcional)
#   PORTAINER_USERNAME        utilizador (alternativa à API key)
#   PORTAINER_PASSWORD        senha (alternativa à API key)
#   PORTAINER_ENDPOINT_ID     id do endpoint (predefinição: 1)
#   PORTAINER_STACK_NAME      nome da stack (predefinição: woocrm)
#   PORTAINER_STACK_TYPE      swarm | standalone (predefinição: swarm)
#   STACK_IMAGE               tag da imagem a publicar (ex.: ghcr.io/…:sha)
#   STACK_ENV_FILE            ficheiro KEY=VALUE com o ambiente da stack
#   COMPOSE_FILE              compose de produção (predefinição: docker-compose.portainer.yml)
#   DOCKER_REGISTRY_USERNAME  opcional — para registries privados
#   DOCKER_REGISTRY_PASSWORD  opcional
#   DOCKER_REGISTRY_SERVER    opcional (predefinição: ghcr.io)
#   WAIT_TIMEOUT              segundos à espera da stack (predefinição: 300)
#
# DRY_RUN=1 não chama a API: imprime o corpo do pedido e sai. Serve para
# rever o que vai ser publicado sem tocar na stack.
#
# API: Portainer 2.39 (POST /api/stacks/create/{swarm,standalone}/string
# e PUT /api/stacks/{id}).
#
# Requer: curl, jq e yq (mikefarah v4).
# ==============================================================================

set -euo pipefail

# --- helpers -----------------------------------------------------------------

log()  { printf '\033[1;34m▸\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m✔\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m✖ %s\033[0m\n' "$*" >&2; exit 1; }

need() { command -v "$1" >/dev/null 2>&1 || fail "falta a ferramenta '$1'"; }

# --- configuração ------------------------------------------------------------

PORTAINER_URL="${PORTAINER_URL:-}"
ENDPOINT_ID="${PORTAINER_ENDPOINT_ID:-1}"
STACK_NAME="${PORTAINER_STACK_NAME:-woocrm}"
STACK_TYPE="${PORTAINER_STACK_TYPE:-swarm}"
STACK_IMAGE="${STACK_IMAGE:-}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.portainer.yml}"
STACK_ENV_FILE="${STACK_ENV_FILE:-}"
WAIT_TIMEOUT="${WAIT_TIMEOUT:-300}"
REGISTRY_SERVER="${DOCKER_REGISTRY_SERVER:-ghcr.io}"

[ -n "$PORTAINER_URL" ] || fail "PORTAINER_URL é obrigatório"
[ -n "$STACK_IMAGE" ]   || fail "STACK_IMAGE é obrigatório"
[ -f "$COMPOSE_FILE" ]   || fail "compose não encontrado: $COMPOSE_FILE"

need curl
need jq
need yq

PORTAINER_URL="${PORTAINER_URL%/}"

# O tipo da stack na API: swarm (cluster) ou standalone (compose).
case "$STACK_TYPE" in
  swarm)     STACK_KIND=swarm ;;
  standalone) STACK_KIND=standalone ;;
  *) fail "PORTAINER_STACK_TYPE inválido: '$STACK_TYPE' (use swarm ou standalone)" ;;
esac

# --- 1. autenticação ---------------------------------------------------------

auth_args=()
if [ "${DRY_RUN:-0}" = "1" ]; then
  log "modo dry-run: a API do Portainer não será chamada"
  auth_args=(-H "X-API-KEY: dry-run")
elif [ -n "${PORTAINER_API_KEY:-}" ]; then
  log "autenticando com a API key da Portainer"
  # A 2.39 usa X-API-KEY; a mais antiga usava X-PortainerAPIKey. Enviam-se
  # os dois cabeçalhos — o que o servidor não conhece é ignorado.
  auth_args=(-H "X-API-KEY: ${PORTAINER_API_KEY}" -H "X-PortainerAPIKey: ${PORTAINER_API_KEY}")
elif [ -n "${PORTAINER_USERNAME:-}" ] && [ -n "${PORTAINER_PASSWORD:-}" ]; then
  log "autenticando com ${PORTAINER_USERNAME}"
  jwt=$(curl -fsS -X POST "${PORTAINER_URL}/api/auth" \
    -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$PORTAINER_USERNAME" --arg p "$PORTAINER_PASSWORD" \
          '{username:$u,password:$p}')" | jq -r '.jwt // empty')
  [ -n "$jwt" ] || fail "a autenticação na Portainer não devolveu um token"
  auth_args=(-H "Authorization: Bearer ${jwt}")
else
  fail "defina PORTAINER_API_KEY ou PORTAINER_USERNAME + PORTAINER_PASSWORD"
fi

# --- 2. preparar o compose ---------------------------------------------------
# O Portainer faz pull da imagem; o bloco `build:` (contexto local) não existe
# lá dentro e faria a stack tentar construir do nada. Retira-se o bloco e fixa
# -se a tag construída pelo CI.

log "a preparar o compose da stack (imagem: ${STACK_IMAGE})"
stack_compose=$(mktemp)
trap 'rm -f "$stack_compose"' EXIT

yq eval "
  del(.services.\"woocrm-app\".build)
  | .services.\"woocrm-app\".image = \"${STACK_IMAGE}\"
" "$COMPOSE_FILE" > "$stack_compose"

if [ -n "$(yq eval '.services."woocrm-app".build // ""' "$stack_compose")" ]; then
  fail "o bloco build: continua no compose preparado"
fi

# --- 3. ambiente da stack ----------------------------------------------------
# Cada linha do ficheiro é KEY=VALUE. A primeira '=' separa o nome do valor.

stack_env='[]'
if [ -n "$STACK_ENV_FILE" ] && [ -f "$STACK_ENV_FILE" ]; then
  log "a ler o ambiente da stack de ${STACK_ENV_FILE}"
  while IFS='=' read -r key value; do
    [ -n "${key:-}" ] || continue
    case "$key" in \#*) continue ;; esac
    stack_env=$(jq -c --arg k "$key" --arg v "$value" '. + [{name:$k, value:$v}]' <<<"$stack_env")
  done < "$STACK_ENV_FILE"
fi

# WOOCRM_IMAGE é a variável que o compose referencia; fica explícita para quem
# lê a stack no Portainer.
stack_env=$(jq -c --arg v "$STACK_IMAGE" '. + [{name:"WOOCRM_IMAGE", value:$v}]' <<<"$stack_env")

# --- 4. credenciais de registry (opcional) -----------------------------------
# A API 2.39 não leva credenciais no corpo do pedido da stack: registam-se
# no Portainer (Registries) e é de lá que o cluster tira as credenciais para
# o `docker pull` de uma imagem privada.

register_registry() {
  local existing_id payload
  existing_id=$(curl -fsS "${PORTAINER_URL}/api/registries" "${auth_args[@]}" \
    | jq -r --arg u "$REGISTRY_SERVER" \
        'map(select((.URL // "") == $u)) | (.[0].Id // empty)' || true)

  payload=$(jq -nc --arg n "$REGISTRY_SERVER" --arg u "$REGISTRY_SERVER" \
    --arg user "$DOCKER_REGISTRY_USERNAME" --arg pass "$DOCKER_REGISTRY_PASSWORD" \
    '{
       Name: $n,
       Type: 3,
       URL: $u,
       Authentication: true,
       AuthConfig: {Username: $user, Password: $pass},
       TLSVerify: true
     }')

  if [ -n "$existing_id" ]; then
    curl -fsS -X PUT "${PORTAINER_URL}/api/registries/${existing_id}" \
      -H 'Content-Type: application/json' "${auth_args[@]}" -d "$payload" >/dev/null
    log "credenciais do registry ${REGISTRY_SERVER} atualizadas no Portainer"
  else
    curl -fsS -X POST "${PORTAINER_URL}/api/registries" \
      -H 'Content-Type: application/json' "${auth_args[@]}" -d "$payload" >/dev/null
    log "registry ${REGISTRY_SERVER} registado no Portainer"
  fi
}

# --- 5. procurar a stack -----------------------------------------------------
# A lista vem completa; o nome e o endpoint são filtrados aqui.

find_stack() {
  curl -fsS "${PORTAINER_URL}/api/stacks" "${auth_args[@]}" \
    | jq -r --arg n "$STACK_NAME" --argjson e "$ENDPOINT_ID" '
        map(select((.Name // "") == $n
                   and ((.EndpointId // .EndpointID // 0) == $e)))
        | (.[0].Id // empty)'
}

existing=''
swarm_id=''

if [ "${DRY_RUN:-0}" = "1" ]; then
  log "(dry-run) a procurar a stack '${STACK_NAME}' no endpoint ${ENDPOINT_ID}"
else
  existing=$(find_stack)

  # Credenciais do registry (para imagens privadas, como o GHCR).
  if [ -n "${DOCKER_REGISTRY_USERNAME:-}" ] && [ -n "${DOCKER_REGISTRY_PASSWORD:-}" ]; then
    register_registry || log "aviso: não foi possível registar o registry ${REGISTRY_SERVER} — o pull de uma imagem privada pode falhar"
  fi

  # O SwarmID é exigido ao criar uma stack Swarm.
  if [ "$STACK_KIND" = "swarm" ]; then
    swarm_id=$(curl -fsS "${PORTAINER_URL}/api/endpoints/${ENDPOINT_ID}" "${auth_args[@]}" \
      | jq -r '.SwarmID // .SwarmId // empty' || true)
    [ -n "$swarm_id" ] || fail "o endpoint ${ENDPOINT_ID} não expõe um SwarmID — a stack seria criada sem cluster"
  fi
fi

# --- 6. corpo do pedido ------------------------------------------------------

compose_content=$(cat "$stack_compose")

create_body=$(jq -n \
  --arg name "$STACK_NAME" \
  --arg compose "$compose_content" \
  --argjson env "$stack_env" \
  --arg swarm "$swarm_id" \
  --arg kind "$STACK_KIND" \
  '{
     Name: $name,
     StackFileContent: $compose,
     Env: $env,
     FromAppTemplate: false
   }
   + (if $kind == "swarm" then {SwarmID: $swarm} else {} end)')

update_body=$(jq -n \
  --arg compose "$compose_content" \
  --argjson env "$stack_env" \
  '{
     StackFileContent: $compose,
     Env: $env,
     Prune: false,
     RepullImageAndRedeploy: true
   }')

# --- 7. criar ou atualizar ----------------------------------------------------

if [ "${DRY_RUN:-0}" = "1" ]; then
  log "compose que seria publicado:"
  cat "$stack_compose"
  log "ambiente da stack:"
  jq . <<<"$stack_env"
  log "corpo do pedido (POST /api/stacks/create/${STACK_KIND}/string?endpointId=${ENDPOINT_ID}):"
  jq . <<<"$create_body"
  ok "dry-run concluído — nada foi publicado"
  exit 0
fi

if [ -n "$existing" ]; then
  log "a stack '${STACK_NAME}' existe (id ${existing}) — a atualizar"
  curl -fsS -X PUT "${PORTAINER_URL}/api/stacks/${existing}?endpointId=${ENDPOINT_ID}" \
    -H 'Content-Type: application/json' \
    "${auth_args[@]}" \
    -d "$update_body" >/dev/null
  ok "stack ${STACK_NAME} atualizada"
else
  log "a stack '${STACK_NAME}' ainda não existe — a criar"
  curl -fsS -X POST \
    "${PORTAINER_URL}/api/stacks/create/${STACK_KIND}/string?endpointId=${ENDPOINT_ID}" \
    -H 'Content-Type: application/json' \
    "${auth_args[@]}" \
    -d "$create_body" >/dev/null
  ok "stack ${STACK_NAME} criada"
fi

# --- 8. esperar que a stack fique ativa ---------------------------------------

stack_id=$(find_stack)
[ -n "$stack_id" ] || fail "a stack não aparece na lista do Portainer"

log "a aguardar a stack ficar ativa (limite: ${WAIT_TIMEOUT}s)"
deadline=$(( $(date +%s) + WAIT_TIMEOUT ))
while :; do
  stack=$(curl -fsS "${PORTAINER_URL}/api/stacks/${stack_id}" "${auth_args[@]}" || echo '{}')
  status=$(jq -r '.Status // 0' <<<"$stack" 2>/dev/null || echo 0)
  # Status 1 = ativa, 2 = inativa.
  if [ "$status" = "1" ]; then
    ok "stack ativa (id ${stack_id})"
    break
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    jq '{Id, Name, Status, EndpointId, EntryPoint, UpdateDate}' <<<"$stack" || true
    fail "a stack não ficou ativa dentro de ${WAIT_TIMEOUT}s"
  fi
  sleep 10
done

# --- 9. estado final ---------------------------------------------------------

curl -fsS "${PORTAINER_URL}/api/stacks/${stack_id}" "${auth_args[@]}" \
  | jq '{Id, Name, Status, EndpointId, EntryPoint}'
ok "deploy concluído"
