#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════════════
# Smart Optica — lance ou redémarre toute l'application
#
#   Backend FastAPI (uvicorn)          → port 8000
#   Frontend (build dist/ via preview) → port 5173
#   Administration (Vite)              → port 5174
#
# Usage :
#   ./start.sh              construit dist/ puis (re)démarre les 3 services
#   ./start.sh --no-build   (re)démarre sans reconstruire le front
#   ./start.sh --stop       arrête les services
#   ./start.sh --status     affiche l'état et la disponibilité des URLs
#
# Le script s'appuie sur les services systemd utilisateur installés par
# ./install.sh. Il libère aussi les ports 8000/5173/5174 si un serveur lancé
# à la main (npm run dev, uvicorn…) traîne encore dans ce dépôt.
# ══════════════════════════════════════════════════════════════════════════════
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

SERVICES=(smart-optica-backend smart-optica-frontend smart-optica-admin)
API_PORT=8000
FRONT_PORT=5173
ADMIN_PORT=5174
PORTS=("$API_PORT" "$FRONT_PORT" "$ADMIN_PORT")

c_info=$'\033[36m'; c_ok=$'\033[32m'; c_warn=$'\033[33m'; c_err=$'\033[31m'; c_off=$'\033[0m'
step() { printf '%s→ %s%s\n' "$c_info" "$*" "$c_off"; }
ok()   { printf '%s✓ %s%s\n' "$c_ok" "$*" "$c_off"; }
warn() { printf '%s⚠ %s%s\n' "$c_warn" "$*" "$c_off"; }
die()  { printf '%s✗ %s%s\n' "$c_err" "$*" "$c_off" >&2; exit 1; }

usage() {
  sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
}

ACTION=start
BUILD=1
for arg in "$@"; do
  case "$arg" in
    --no-build) BUILD=0 ;;
    --stop)     ACTION=stop ;;
    --status)   ACTION=status ;;
    -h|--help)  usage; exit 0 ;;
    *) die "Option inconnue : $arg (essayez --help)" ;;
  esac
done

require_systemd() {
  command -v systemctl >/dev/null 2>&1 || die "systemctl introuvable — ce script nécessite systemd utilisateur."
  if ! systemctl --user show-environment >/dev/null 2>&1; then
    die "systemd utilisateur indisponible (pas de session D-Bus ?)."
  fi
  for u in "${SERVICES[@]}"; do
    systemctl --user cat "$u" >/dev/null 2>&1 \
      || die "Service $u introuvable. Installez-le avec ./install.sh."
  done
}

port_pids() {
  # PID(s) qui écoutent sur le port TCP donné (vide si personne).
  ss -tlnpH "sport = :$1" 2>/dev/null \
    | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u || true
}

is_our_process() {
  local pid="$1" cwd cmd
  cwd="$(readlink "/proc/$pid/cwd" 2>/dev/null || true)"
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
  [[ "$cwd" == "$ROOT"* || "$cmd" == *"$ROOT"* || "$cmd" == *"smart-optica"* ]]
}

free_ports() {
  for port in "${PORTS[@]}"; do
    local pids pid
    pids="$(port_pids "$port")"
    [ -z "$pids" ] && continue
    for pid in $pids; do
      [ -d "/proc/$pid" ] || continue
      if is_our_process "$pid"; then
        warn "Port $port encore occupé par un processus Smart Optica lancé à la main (PID $pid) — arrêt"
        kill "$pid" 2>/dev/null || true
      else
        local cmd
        cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
        die "Le port $port est occupé par un autre programme (PID $pid : ${cmd:-inconnu}). Arrêtez-le puis relancez."
      fi
    done
    for _ in $(seq 1 10); do
      [ -z "$(port_pids "$port")" ] && break
      sleep 0.5
    done
    for pid in $(port_pids "$port"); do
      if is_our_process "$pid"; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    done
    [ -z "$(port_pids "$port")" ] || die "Impossible de libérer le port $port."
  done
}

wait_http() {
  local unit="$1" url="$2" code=""
  for _ in $(seq 1 30); do
    code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 2 "$url" 2>/dev/null || true)"
    [[ "$code" =~ ^[23][0-9][0-9]$ ]] && return 0
    if ! systemctl --user is-active --quiet "$unit"; then
      break
    fi
    sleep 1
  done
  warn "Service $unit indisponible sur $url (dernier code : ${code:-aucun})"
  journalctl --user -u "$unit" -n 15 --no-pager 2>/dev/null || true
  return 1
}

unit_uses_preview() {
  systemctl --user show -p ExecStart --value "$1" 2>/dev/null | grep -q 'preview'
}

do_build() {
  command -v npm >/dev/null 2>&1 || die "npm introuvable."
  [ -d node_modules ] || die "node_modules absent — lancez d'abord ./install.sh."
  step "Construction du frontend (dist/)"
  npm run build
  if unit_uses_preview smart-optica-admin; then
    step "Construction de l'administration (admin/dist/)"
    npx vite build --config admin/vite.config.js
  fi
  ok "Build terminé"
}

do_stop() {
  step "Arrêt des services Smart Optica"
  systemctl --user stop "${SERVICES[@]}" 2>/dev/null || true
  sleep 1
  free_ports
  ok "Application arrêtée"
}

do_status() {
  local active=1
  for u in "${SERVICES[@]}"; do
    local state
    state="$(systemctl --user is-active "$u" 2>/dev/null || true)"
    printf '  %-28s %s\n' "$u" "${state:-inconnu}"
  done
  check_url() {
    local label="$1" url="$2" code
    code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 2 "$url" 2>/dev/null || true)"
    if [[ "$code" =~ ^[23][0-9][0-9]$ ]]; then
      printf '  %-28s %s  (%s)\n' "$label" "$url" "$code"
    else
      printf '  %-28s %s  %s\n' "$label" "$url" "INJOIGNABLE (${code:-erreur})"
      active=0
    fi
  }
  printf '\nDisponibilité :\n'
  check_url "API" "http://localhost:$API_PORT/health"
  check_url "Frontend" "https://localhost:$FRONT_PORT/"
  check_url "Administration" "https://localhost:$ADMIN_PORT/"
  printf '\nJournaux : ~/smart-optica-{backend,frontend,admin}.log\n'
  [ "$active" = 1 ]
}

do_start() {
  require_systemd
  [ "$BUILD" = 1 ] && do_build

  step "Arrêt de l'existant (services + processus manuels sur 8000/5173/5174)"
  systemctl --user stop "${SERVICES[@]}" 2>/dev/null || true
  sleep 1
  free_ports

  step "Activation des services au démarrage"
  systemctl --user daemon-reload
  for u in "${SERVICES[@]}"; do
    systemctl --user enable "$u" >/dev/null 2>&1 || true
  done

  step "Démarrage du backend (port $API_PORT)"
  systemctl --user restart smart-optica-backend
  wait_http smart-optica-backend "http://localhost:$API_PORT/health" \
    || die "Le backend n'a pas démarré."

  step "Démarrage du frontend (port $FRONT_PORT)"
  systemctl --user restart smart-optica-frontend
  wait_http smart-optica-frontend "https://localhost:$FRONT_PORT/" \
    || die "Le frontend n'a pas démarré."

  step "Démarrage de l'administration (port $ADMIN_PORT)"
  systemctl --user restart smart-optica-admin
  wait_http smart-optica-admin "https://localhost:$ADMIN_PORT/" \
    || die "L'administration n'a pas démarré."

  printf '\n%sApplication Smart Optica démarrée.%s\n' "$c_ok" "$c_off"
  printf '  Frontend        https://localhost:%s\n' "$FRONT_PORT"
  printf '  Administration  https://localhost:%s\n' "$ADMIN_PORT"
  printf '  API             http://localhost:%s/health\n' "$API_PORT"
  printf '  Journaux        ~/smart-optica-{backend,frontend,admin}.log\n'
}

case "$ACTION" in
  start)  do_start ;;
  stop)   require_systemd; do_stop ;;
  status) require_systemd; do_status ;;
esac
