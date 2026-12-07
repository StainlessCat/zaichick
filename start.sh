#!/usr/bin/env bash
# =============================================================================
# ZAYCHICK 2.0 — запуск на ноутбуке: локально и из локальной сети (LAN)
#
#   ./start.sh                 # backend :8000 + frontend :3000 на 0.0.0.0
#   FRONTEND_PORT=5173 ./start.sh
#   ZAYCHICK_RELOAD=1 ./start.sh   # uvicorn --reload
#
# Ctrl+C или закрытие терминала останавливает оба сервиса (trap + process groups).
# Логи: .run/backend.log, .run/frontend.log
# =============================================================================
set -Eeuo pipefail
set -m  # job control: каждый сервис получает собственную группу процессов

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

HOST="0.0.0.0"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
RUN_DIR="$SCRIPT_DIR/.run"
mkdir -p "$RUN_DIR"
BACKEND_LOG="$RUN_DIR/backend.log"
FRONTEND_LOG="$RUN_DIR/frontend.log"

BACKEND_PID=""
FRONTEND_PID=""
CLEANED=0

if [ -t 1 ]; then
  C_RESET=$'\033[0m'; C_BOLD=$'\033[1m'
  C_BLUE=$'\033[36m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_RED=$'\033[31m'
else
  C_RESET=""; C_BOLD=""; C_BLUE=""; C_GREEN=""; C_YELLOW=""; C_RED=""
fi

info() { printf '%s==>%s %s\n' "$C_BLUE" "$C_RESET" "$*"; }
ok()   { printf '%s  ✓%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
warn() { printf '%s  !%s %s\n' "$C_YELLOW" "$C_RESET" "$*" >&2; }
die()  { printf '%s  ✗%s %s\n' "$C_RED" "$C_RESET" "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# Завершение: TERM/INT/HUP → понятный код выхода, EXIT → остановка детей
# ---------------------------------------------------------------------------
cleanup() {
  local rc=$? pid alive state
  set +e
  trap - INT TERM EXIT HUP
  if [ "$CLEANED" = 1 ]; then exit "$rc"; fi
  CLEANED=1

  local pids=()
  [ -n "$BACKEND_PID" ] && pids+=("$BACKEND_PID")
  [ -n "$FRONTEND_PID" ] && pids+=("$FRONTEND_PID")

  if [ "${#pids[@]}" -gt 0 ]; then
    printf '\n'
    info "Останавливаю сервисы ZAYCHICK..."
    for pid in "${pids[@]}"; do
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
    done

    for _ in $(seq 1 24); do
      alive=0
      for pid in "${pids[@]}"; do
        [ -d "/proc/$pid" ] || continue
        state="$(awk '{print $3}' "/proc/$pid/stat" 2>/dev/null)"
        [ "$state" = "Z" ] && continue
        alive=1
      done
      [ "$alive" = 0 ] && break
      sleep 0.25
    done

    for pid in "${pids[@]}"; do
      kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null
      wait "$pid" 2>/dev/null
    done
    ok "Сервисы остановлены"
  fi
  exit "$rc"
}
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
trap cleanup EXIT

# ---------------------------------------------------------------------------
# Вспомогательные проверки
# ---------------------------------------------------------------------------
tcp_open() { # host port
  timeout 1 bash -c 'exec 3<>"/dev/tcp/$0/$1"' "$1" "$2" 2>/dev/null
}

port_pids() { # port → PID'ы, слушающие порт (через ss, lsof или fuser)
  local port="$1" pids=""
  pids="$(ss -Hltnp "sport = :$port" 2>/dev/null | grep -o 'pid=[0-9]\+' | cut -d= -f2 || true)"
  if [ -z "$pids" ]; then
    pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  fi
  if [ -z "$pids" ]; then
    pids="$(fuser -n tcp "$port" 2>/dev/null | tr -s ' ' '\n' | grep -E '^[0-9]+$' || true)"
  fi
  printf '%s\n' $pids | sed '/^$/d' | sort -un
}

is_our_process() { # pid → запущен из этого репозитория?
  local pid="$1" cwd
  cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
  [ -n "$cwd" ] || return 1
  [ "$cwd" = "$SCRIPT_DIR" ] || [ "$cwd" = "$SCRIPT_DIR/backend" ]
}

stop_wrong_listener() { # port name
  local port="$1" name="$2" pid cmd pids
  pids="$(port_pids "$port")"

  if [ -z "$pids" ]; then
    die "Порт $port занят, но процесс определить не удалось. Проверьте: sudo ss -ltnp 'sport = :$port'"
  fi

  for pid in $pids; do
    if ! is_our_process "$pid"; then
      cmd="$(tr '\0' ' ' <"/proc/$pid/cmdline" 2>/dev/null || true)"
      die "Порт $port занят посторонним процессом pid=$pid: ${cmd:-?}. Освободите порт вручную."
    fi
  done

  for pid in $pids; do
    cmd="$(tr '\0' ' ' <"/proc/$pid/cmdline" 2>/dev/null || true)"
    warn "Порт $port слушает только 127.0.0.1 — перезапускаю $name (pid $pid)"
    printf '     %s\n' "${cmd:-?}"
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done

  for _ in $(seq 1 20); do
    tcp_open 127.0.0.1 "$port" || return 0
    sleep 0.25
  done
  for pid in $pids; do
    kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
  done
  sleep 0.5
  tcp_open 127.0.0.1 "$port" && die "Не удалось освободить порт $port"
}

detect_lan_ip() {
  local ip=""
  ip="$(ip -4 route get 1.1.1.1 2>/dev/null \
        | awk '{for (i=1; i<=NF; i++) if ($i=="src") {print $(i+1); exit}}')"
  if [ -z "$ip" ]; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  fi
  case "$ip" in ""|127.*) ip="" ;; esac
  printf '%s' "$ip"
}

dump_log() { # file
  [ -s "$1" ] || return 0
  printf '\n--- %s (последние 40 строк) ---\n' "${1#"$SCRIPT_DIR"/}"
  tail -n 40 "$1"
  printf '%s\n' "---"
}

# ---------------------------------------------------------------------------
# 0. Проверка окружения (Node, зависимости, venv, .env)
# ---------------------------------------------------------------------------
preflight() {
  local c
  for c in node npm; do
    command -v "$c" >/dev/null 2>&1 || die "Не найден $c. Установите Node.js 20+ (sudo apt install nodejs npm)."
  done

  if [ ! -x "$SCRIPT_DIR/node_modules/.bin/vite" ]; then
    info "Frontend-зависимости не установлены — выполняю npm ci..."
    ( cd "$SCRIPT_DIR" && npm ci --no-audit --no-fund ) || die "npm ci завершился с ошибкой."
  fi

  if [ ! -f "$SCRIPT_DIR/backend/.env" ]; then
    [ -f "$SCRIPT_DIR/backend/.env.example" ] || die "Нет backend/.env и backend/.env.example."
    warn "backend/.env не найден — копирую из backend/.env.example"
    cp "$SCRIPT_DIR/backend/.env.example" "$SCRIPT_DIR/backend/.env" \
      || die "Не удалось создать backend/.env."
  fi

  if [ ! -x "$SCRIPT_DIR/backend/.venv/bin/uvicorn" ]; then
    info "Python-окружение backend не готово — создаю venv и ставлю зависимости..."
    command -v python3 >/dev/null 2>&1 || die "Не найден python3."
    [ -x "$SCRIPT_DIR/backend/.venv/bin/python" ] \
      || python3 -m venv "$SCRIPT_DIR/backend/.venv" \
      || die "Не удалось создать python venv."
    "$SCRIPT_DIR/backend/.venv/bin/pip" install -e "$SCRIPT_DIR/backend" \
      || die "pip install -e backend завершился с ошибкой."
  fi
}

ensure_postgres() {
  if tcp_open 127.0.0.1 5432; then
    ok "PostgreSQL доступен на 127.0.0.1:5432"
    return 0
  fi
  if [ "${ZAYCHICK_SKIP_PG:-0}" = 1 ]; then
    warn "PostgreSQL на 127.0.0.1:5432 недоступен (ZAYCHICK_SKIP_PG=1)"
    return 0
  fi

  local tools="${ZAYCHICK_PG_TOOLS:-$SCRIPT_DIR/../.dsh-tools}" pgctl="" pgroot="" c
  for c in "$tools"/pg/usr/lib/postgresql/*/bin/pg_ctl; do
    [ -x "$c" ] && pgctl="$c"
  done

  if [ -n "$pgctl" ] && [ -d "$tools/pgdata" ]; then
    info "PostgreSQL не запущен — поднимаю локальный кластер из $tools ..."
    pgroot="$(cd "$(dirname "$pgctl")/.." && pwd)"
    export LD_LIBRARY_PATH="$tools/pg/usr/lib/x86_64-linux-gnu:$pgroot/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    mkdir -p "$tools/pgsock"
    if "$pgctl" -D "$tools/pgdata" -l "$tools/pg.log" \
         -o "-p 5432 -h 127.0.0.1 -k $tools/pgsock" -w start >/dev/null 2>&1; then
      ok "PostgreSQL запущен"
    else
      warn "Не удалось запустить PostgreSQL — см. $tools/pg.log"
    fi
  else
    warn "PostgreSQL на 127.0.0.1:5432 недоступен. Запустите службу PostgreSQL или docker compose."
  fi
}

run_migrations() {
  [ "${ZAYCHICK_SKIP_MIGRATIONS:-0}" = 1 ] && return 0
  [ -x "$SCRIPT_DIR/backend/.venv/bin/alembic" ] || return 0
  tcp_open 127.0.0.1 5432 || return 0

  info "Проверяю схему БД (alembic upgrade head)..."
  if ( cd "$SCRIPT_DIR/backend" && .venv/bin/alembic upgrade head ) >"$RUN_DIR/alembic.log" 2>&1; then
    ok "Схема БД актуальна"
  else
    warn "Alembic завершился с ошибкой — см. .run/alembic.log"
    tail -n 10 "$RUN_DIR/alembic.log" >&2 || true
  fi
}

# ---------------------------------------------------------------------------
# 1. Backend FastAPI на 0.0.0.0
# ---------------------------------------------------------------------------
start_backend() {
  local ready=0 i
  export PY_BIN="$SCRIPT_DIR/backend/.venv/bin/python"
  export VITE_API_TARGET="http://127.0.0.1:$BACKEND_PORT"

  if tcp_open 127.0.0.1 "$BACKEND_PORT"; then
    if [ -n "$LAN_IP" ] && tcp_open "$LAN_IP" "$BACKEND_PORT"; then
      ok "Backend уже запущен и доступен в LAN (:${BACKEND_PORT})"
      return 0
    fi
    stop_wrong_listener "$BACKEND_PORT" "backend"
  fi

  info "Запускаю backend FastAPI на ${HOST}:${BACKEND_PORT} ..."
  local extra=()
  [ "${ZAYCHICK_RELOAD:-0}" = 1 ] && extra+=(--reload)
  (
    cd "$SCRIPT_DIR/backend"
    exec .venv/bin/uvicorn app.main:app \
      --host "$HOST" --port "$BACKEND_PORT" \
      --proxy-headers --forwarded-allow-ips='*' "${extra[@]}"
  ) >"$BACKEND_LOG" 2>&1 &
  BACKEND_PID=$!

  for i in $(seq 1 60); do
    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
      dump_log "$BACKEND_LOG"
      die "Backend завершился при запуске."
    fi
    if http_ok 127.0.0.1 "$BACKEND_PORT" /api/health; then
      ok "Backend готов: /api/health → 200"
      ready=1
      break
    fi
    sleep 1
  done
  if [ "$ready" = 0 ]; then
    warn "Backend не ответил на /api/health за 60 с — смотрите .run/backend.log"
  fi
}

# ---------------------------------------------------------------------------
# 2. Frontend Vite на 0.0.0.0
# ---------------------------------------------------------------------------
start_frontend() {
  local i
  if tcp_open 127.0.0.1 "$FRONTEND_PORT"; then
    if [ -n "$LAN_IP" ] && tcp_open "$LAN_IP" "$FRONTEND_PORT"; then
      ok "Frontend уже запущен и доступен в LAN (:${FRONTEND_PORT})"
      return 0
    fi
    stop_wrong_listener "$FRONTEND_PORT" "frontend"
  fi

  info "Запускаю frontend Vite на ${HOST}:${FRONTEND_PORT} ..."
  (
    cd "$SCRIPT_DIR"
    exec ./node_modules/.bin/vite \
      --host "$HOST" --port "$FRONTEND_PORT" --strictPort
  ) >"$FRONTEND_LOG" 2>&1 &
  FRONTEND_PID=$!

  for i in $(seq 1 30); do
    if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
      dump_log "$FRONTEND_LOG"
      die "Frontend завершился при запуске."
    fi
    if tcp_open 127.0.0.1 "$FRONTEND_PORT"; then
      ok "Frontend готов: :${FRONTEND_PORT}"
      return 0
    fi
    sleep 1
  done
  dump_log "$FRONTEND_LOG"
  die "Frontend не открыл порт ${FRONTEND_PORT} за 30 с."
}

http_ok() { # host port path
  local host="$1" port="$2" path="$3"
  local py="${PY_BIN:-python3}"
  command -v "$py" >/dev/null 2>&1 || py="python3"
  "$py" - "$host" "$port" "$path" >/dev/null 2>&1 <<'PY'
import sys
import urllib.request
host, port, path = sys.argv[1], int(sys.argv[2]), sys.argv[3]
try:
    with urllib.request.urlopen(f"http://{host}:{port}{path}", timeout=2) as response:
        sys.exit(0 if response.status == 200 else 1)
except Exception:
    sys.exit(1)
PY
}

# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------
preflight
LAN_IP="${LAN_IP:-$(detect_lan_ip)}"
ensure_postgres
run_migrations

start_backend
start_frontend

# Проверка доступности из локальной сети + подсказка по firewall
if [ -n "$LAN_IP" ]; then
  for port in "$FRONTEND_PORT" "$BACKEND_PORT"; do
    if tcp_open "$LAN_IP" "$port"; then
      ok "Порт $port доступен по адресу ${LAN_IP}:${port}"
    else
      warn "Порт $port недоступен по адресу ${LAN_IP}:${port} — проверьте firewall: sudo ufw allow ${port}/tcp"
    fi
  done
fi

printf '\n%s%sZAYCHICK 2.0 запущен%s\n' "$C_BOLD" "$C_GREEN" "$C_RESET"
printf '  %sЛокально:%s  %shttp://localhost:%s%s\n' "$C_BOLD" "$C_RESET" "$C_GREEN" "$FRONTEND_PORT" "$C_RESET"
if [ -n "$LAN_IP" ]; then
  printf '  %sВ сети:%s    %shttp://%s:%s%s\n' "$C_BOLD" "$C_RESET" "$C_GREEN" "$LAN_IP" "$FRONTEND_PORT" "$C_RESET"
else
  printf '  %sВ сети:%s    IP не определён (проверьте подключение к Wi-Fi/Ethernet)\n' "$C_BOLD" "$C_RESET"
fi
printf '  %sAPI:%s       http://%s:%s/api/health\n' "$C_BOLD" "$C_RESET" "${LAN_IP:-127.0.0.1}" "$BACKEND_PORT"
printf '  Логи:      .run/backend.log, .run/frontend.log\n'
printf '  Остановка: Ctrl+C\n\n'

if [ -z "$BACKEND_PID" ] && [ -z "$FRONTEND_PID" ]; then
  info "Оба сервиса уже были запущены — оставляю их работать."
  exit 0
fi

info "Работаю. Ctrl+C остановит backend и frontend."
while :; do
  if [ -n "$BACKEND_PID" ] && ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    dump_log "$BACKEND_LOG"
    die "Backend неожиданно завершился."
  fi
  if [ -n "$FRONTEND_PID" ] && ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    dump_log "$FRONTEND_LOG"
    die "Frontend неожиданно завершился."
  fi
  sleep 1
done
