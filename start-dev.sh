#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MANAGER_DIR="$ROOT_DIR/my-blog-manager"
BLOG_DIR="$ROOT_DIR/XHBlogs"
LOG_DIR="$ROOT_DIR/.dev-logs"
PID_DIR="$ROOT_DIR/.dev-pids"
ROOT_ENV_FILE="$ROOT_DIR/.env.local"

if [[ -f "$ROOT_ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ROOT_ENV_FILE"
  set +a
fi

BACKEND_PORT="${BACKEND_PORT:-8000}"
MANAGER_PORT="${MANAGER_PORT:-3000}"
BLOG_PORT="${BLOG_PORT:-3001}"

PYTHON_BIN="$MANAGER_DIR/.venv/bin/python"
STARTED_PIDS=()

usage() {
  cat <<EOF
Usage:
  ./start-dev.sh           启动 Python 后端、后台管理器、博客前台
  ./start-dev.sh --stop    停止上次由本脚本启动的服务
  ./start-dev.sh --status  查看默认端口占用状态

Environment:
  BACKEND_PORT=$BACKEND_PORT
  MANAGER_PORT=$MANAGER_PORT
  BLOG_PORT=$BLOG_PORT
  GITHUB_TOKEN 可在根目录 .env.local 中配置，用于读取私有贡献
EOF
}

port_open() {
  local port="$1"
  timeout 1 bash -c ":</dev/tcp/127.0.0.1/$port" >/dev/null 2>&1
}

port_owner() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -ltnp 2>/dev/null | awk -v p=":$port" '$4 ~ p {print $0; found=1} END {exit found ? 0 : 1}'
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true
  fi
}

ensure_port_free() {
  local port="$1"
  local label="$2"
  if port_open "$port"; then
    echo "端口 $port 已被占用，无法启动 $label。"
    port_owner "$port" || true
    echo
    echo "可以换端口运行，例如："
    echo "  ${label}_PORT=xxxx ./start-dev.sh"
    echo
    echo "如果是上次由本脚本启动的服务，可以先执行："
    echo "  ./start-dev.sh --stop"
    exit 1
  fi
}

wait_for_port() {
  local port="$1"
  local label="$2"
  local log_file="$3"

  for _ in $(seq 1 80); do
    if port_open "$port"; then
      echo "OK  $label 已启动: http://localhost:$port"
      return 0
    fi
    sleep 0.5
  done

  echo "FAIL $label 没能在预期时间内启动，最近日志如下："
  tail -n 80 "$log_file" || true
  exit 1
}

install_node_deps_if_needed() {
  local dir="$1"
  local label="$2"
  if [[ ! -d "$dir/node_modules" ]]; then
    echo "$label 缺少 node_modules，正在执行 npm install..."
    (cd "$dir" && npm install)
  fi
}

install_python_deps_if_needed() {
  if [[ ! -x "$PYTHON_BIN" ]]; then
    echo "Python 虚拟环境不存在，正在创建 my-blog-manager/.venv..."
    python3 -m venv "$MANAGER_DIR/.venv"
  fi

  if ! "$PYTHON_BIN" -c "import fastapi, uvicorn, yt_dlp" >/dev/null 2>&1; then
    echo "Python 后端依赖不完整，正在安装..."
    "$PYTHON_BIN" -m pip install --upgrade pip
    "$PYTHON_BIN" -m pip install pywebview fastapi uvicorn python-multipart requests PyYAML markdown markdownify httpx yt-dlp
  fi
}

write_backend_config() {
  mkdir -p "$MANAGER_DIR/public"
  printf '{"api_port": %s}\n' "$BACKEND_PORT" > "$MANAGER_DIR/public/backend_config.json"
}

start_service() {
  local label="$1"
  local dir="$2"
  local log_file="$3"
  shift 3

  echo "启动 $label..."
  (
    cd "$dir"
    exec "$@"
  ) >"$log_file" 2>&1 &

  local pid="$!"
  STARTED_PIDS+=("$pid")
  echo "$pid" > "$PID_DIR/${label}.pid"
}

cleanup() {
  local code="${1:-0}"
  if [[ "${#STARTED_PIDS[@]}" -gt 0 ]]; then
    echo
    echo "正在关闭本次启动的服务..."
    for pid in "${STARTED_PIDS[@]}"; do
      if kill -0 "$pid" >/dev/null 2>&1; then
        kill "$pid" >/dev/null 2>&1 || true
      fi
    done
    wait "${STARTED_PIDS[@]}" >/dev/null 2>&1 || true
  fi
  rm -f "$PID_DIR"/*.pid 2>/dev/null || true
  exit "$code"
}

stop_previous() {
  if [[ ! -d "$PID_DIR" ]]; then
    echo "没有找到 .dev-pids，暂无可停止的脚本服务。"
    return 0
  fi

  local stopped=0
  for file in "$PID_DIR"/*.pid; do
    [[ -e "$file" ]] || continue
    local pid
    pid="$(cat "$file")"
    if [[ -n "$pid" ]] && kill -0 "$pid" >/dev/null 2>&1; then
      echo "停止 PID $pid ($(basename "$file" .pid))"
      kill "$pid" >/dev/null 2>&1 || true
      stopped=1
    fi
    rm -f "$file"
  done

  if [[ "$stopped" -eq 0 ]]; then
    echo "没有发现仍在运行的脚本服务。"
  fi
}

show_status() {
  for item in "backend:$BACKEND_PORT" "manager:$MANAGER_PORT" "blog:$BLOG_PORT"; do
    local label="${item%%:*}"
    local port="${item##*:}"
    if port_open "$port"; then
      echo "$label : $port 正在监听"
      port_owner "$port" || true
    else
      echo "$label : $port 空闲"
    fi
  done
}

case "${1:-}" in
  -h|--help)
    usage
    exit 0
    ;;
  --stop)
    stop_previous
    exit 0
    ;;
  --status)
    show_status
    exit 0
    ;;
  "")
    ;;
  *)
    echo "未知参数：$1"
    usage
    exit 1
    ;;
esac

mkdir -p "$LOG_DIR" "$PID_DIR"

ensure_port_free "$BACKEND_PORT" "BACKEND"
ensure_port_free "$MANAGER_PORT" "MANAGER"
ensure_port_free "$BLOG_PORT" "BLOG"

install_python_deps_if_needed
install_node_deps_if_needed "$MANAGER_DIR" "后台管理器"
install_node_deps_if_needed "$BLOG_DIR" "博客前台"
write_backend_config

trap 'cleanup 130' INT TERM
trap 'cleanup 1' ERR

start_service "backend" "$MANAGER_DIR" "$LOG_DIR/backend.log" "$PYTHON_BIN" -m uvicorn cms_core.main:app --host 127.0.0.1 --port "$BACKEND_PORT"
wait_for_port "$BACKEND_PORT" "Python 后端" "$LOG_DIR/backend.log"

start_service "manager" "$MANAGER_DIR" "$LOG_DIR/manager.log" env PORT="$MANAGER_PORT" npm run dev
wait_for_port "$MANAGER_PORT" "后台管理器" "$LOG_DIR/manager.log"

start_service "blog" "$BLOG_DIR" "$LOG_DIR/blog.log" npm run dev -- -p "$BLOG_PORT"
wait_for_port "$BLOG_PORT" "博客前台" "$LOG_DIR/blog.log"

echo
echo "三个服务都启动好了："
echo "  后台管理器: http://localhost:$MANAGER_PORT/settings"
echo "  博客前台:   http://localhost:$BLOG_PORT"
echo "  Python API: http://127.0.0.1:$BACKEND_PORT/api/status"
echo
echo "日志目录: $LOG_DIR"
echo "按 Ctrl+C 可同时关闭三个服务。"

set +e
wait -n "${STARTED_PIDS[@]}"
exit_code="$?"
echo
echo "检测到有服务退出，退出码：$exit_code"
cleanup "$exit_code"
