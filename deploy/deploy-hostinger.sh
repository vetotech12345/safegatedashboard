#!/usr/bin/env bash
# Roll out one dashboard image on the Hostinger VPS. GitHub Actions copies this file to APP_DIR and runs it:
#
#   APP_DIR=/opt/safegate-admin SAFEGATE_ADMIN_IMAGE=docker.io/<user>/safegate-admin:<git-sha> ./deploy-hostinger.sh
#
# Rollback by hand = the same command with an older SHA. If the new version does not become healthy it is
# rolled back to the previous tag automatically and the script exits 1 (pipeline red).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/safegate-admin}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.hostinger.yml}"
COMPOSE_ENV_FILE="${COMPOSE_ENV_FILE:-.env}"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-safegate-admin}"
SERVICE_NAME_IN_COMPOSE="${SERVICE_NAME_IN_COMPOSE:-app}"
IMAGE_VAR=SAFEGATE_ADMIN_IMAGE
HEALTH_TRIES="${HEALTH_TRIES:-30}"          # x 5 s = 2.5 minutes
PRUNE_OLD_IMAGES="${PRUNE_OLD_IMAGES:-true}"

log() { printf '[deploy %s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { printf '[deploy] ERROR: %s\n' "$*" >&2; exit 1; }

cd "$APP_DIR"
NEW_IMAGE="${!IMAGE_VAR:-}"
[ -n "$NEW_IMAGE" ] || die "$IMAGE_VAR is required, e.g. docker.io/<user>/safegate-admin:<git-sha>"
unset "$IMAGE_VAR"   # compose must read the image from .env only, so a rollback can switch it back

[ -f "$COMPOSE_FILE" ]     || die "Missing $APP_DIR/$COMPOSE_FILE"
[ -f "$COMPOSE_ENV_FILE" ] || die "Missing $APP_DIR/$COMPOSE_ENV_FILE - the deploy workflow creates it (step \"Create the app folder and settings\")"
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is required"

env_value() { grep -E "^$2=" "$1" | tail -1 | cut -d= -f2- || true; }
n=0
while IFS= read -r line || [ -n "$line" ]; do
  n=$((n + 1))
  [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
  [[ "$line" =~ ^export[[:space:]] ]] && die "$COMPOSE_ENV_FILE:$n: remove 'export' (plain KEY=value only)"
  [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || die "$COMPOSE_ENV_FILE:$n: not a KEY=value line"
done < "$COMPOSE_ENV_FILE"
origin=$(env_value "$COMPOSE_ENV_FILE" API_ORIGIN)
[[ "$origin" =~ ^https://[^/]+$ ]] && [[ "$origin" != *example.com* ]] \
  || die "API_ORIGIN in $COMPOSE_ENV_FILE must be the real API origin, e.g. https://api.safegate.in (no path)"

compose=(docker compose --project-name "$COMPOSE_PROJECT_NAME" --env-file "$COMPOSE_ENV_FILE" -f "$COMPOSE_FILE")

if [ -n "${DOCKERHUB_USERNAME:-}" ] && [ -n "${DOCKERHUB_TOKEN:-}" ]; then
  printf '%s' "$DOCKERHUB_TOKEN" | docker login docker.io -u "$DOCKERHUB_USERNAME" --password-stdin >/dev/null
fi

log "Pulling $NEW_IMAGE"
docker pull "$NEW_IMAGE" >/dev/null
PREVIOUS_IMAGE=$(env_value "$COMPOSE_ENV_FILE" "$IMAGE_VAR")

pin_image() {
  if grep -qE "^$IMAGE_VAR=" "$COMPOSE_ENV_FILE"; then
    sed -i "s#^$IMAGE_VAR=.*#$IMAGE_VAR=$1#" "$COMPOSE_ENV_FILE"
  else
    printf '%s=%s\n' "$IMAGE_VAR" "$1" >> "$COMPOSE_ENV_FILE"
  fi
}

wait_healthy() {
  local cid h
  cid=$("${compose[@]}" ps -q "$SERVICE_NAME_IN_COMPOSE")
  [ -n "$cid" ] || { log "no $SERVICE_NAME_IN_COMPOSE container was created"; return 1; }
  for _ in $(seq 1 "$HEALTH_TRIES"); do
    h=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo gone)
    case "$h" in
      healthy) return 0 ;;
      unhealthy|gone) log "container is $h"; return 1 ;;
    esac
    sleep 5
  done
  log "timed out waiting for a healthy container"
  return 1
}

pin_image "$NEW_IMAGE"
log "Starting $NEW_IMAGE (previous: ${PREVIOUS_IMAGE:-none})"
up_ok=true
"${compose[@]}" up -d --remove-orphans || up_ok=false

if $up_ok && wait_healthy; then
  log "Deployment healthy"
  "${compose[@]}" ps
  # Dangling images only (no -a): this VPS also runs other stacks whose rollback images must stay.
  if [ "$PRUNE_OLD_IMAGES" = "true" ]; then
    docker image prune -f --filter "until=168h" >/dev/null || true
  fi
  exit 0
fi

echo "---- last 120 log lines of the failed version ----" >&2
"${compose[@]}" logs --tail=120 "$SERVICE_NAME_IN_COMPOSE" >&2 || true
if [ -n "$PREVIOUS_IMAGE" ] && [ "$PREVIOUS_IMAGE" != "$NEW_IMAGE" ] && [[ "$PREVIOUS_IMAGE" != *:latest ]]; then
  log "ROLLING BACK to $PREVIOUS_IMAGE"
  pin_image "$PREVIOUS_IMAGE"
  "${compose[@]}" up -d --no-deps "$SERVICE_NAME_IN_COMPOSE" || true
  wait_healthy && log "Rollback healthy" || log "Rollback is not healthy either"
else
  log "No earlier SHA-pinned version to roll back to"
fi
exit 1
