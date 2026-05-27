#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
FRONTEND_PORT=3000
BACKEND_PORT=8000

RED='\033[0;31m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}==>${NC} $1"; }
ok()   { echo -e "  ${GREEN}✓${NC} $1"; }
fail() { echo -e "  ${RED}✗${NC} $1"; exit 1; }

cleanup() {
  log "Shutting down services..."
  kill $(lsof -t -i:"$BACKEND_PORT" 2>/dev/null) 2>/dev/null || true
  kill $(lsof -t -i:"$FRONTEND_PORT" 2>/dev/null) 2>/dev/null || true
  if command -v docker &>/dev/null; then
    docker rm -f nullrun-backend 2>/dev/null || true
  fi
  ok "Stopped"
}
trap cleanup SIGINT SIGTERM

echo -e "${CYAN}"
echo "  ╔══════════════════════════════════╗"
echo "  ║        NullRun  Setup            ║"
echo "  ║  Multi-Language Code Compiler    ║"
echo "  ╚══════════════════════════════════╝"
echo -e "${NC}"

# ── Detect OS ──────────────────────────────────────────────
OS="linux"
if [[ "$(uname)" == "Darwin" ]]; then
  OS="macos"
fi
ok "Detected $OS ($(uname -m))"

# ── Linux: native setup with nsjail ────────────────────────
if [ "$OS" = "linux" ]; then

  # Language runtimes
  log "Installing language runtimes..."
  sudo apt-get update -qq
  sudo apt-get install -y -qq \
    python3 python3-venv python3-pip python-is-python3 \
    g++ golang-go rustc ruby php-cli default-jdk \
    curl ca-certificates \
    git build-essential flex bison \
    protobuf-compiler libprotobuf-dev \
    libprotobuf-c-dev protobuf-c-compiler \
    libnl-3-dev libnl-route-3-dev
  ok "Language runtimes installed"

  # Node.js 20+
  if command -v node &>/dev/null && [[ "$(node --version | cut -d. -f1 | tr -d v)" -ge 20 ]]; then
    ok "Node.js $(node --version) already installed"
  else
    log "Installing Node.js 20..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash
    sudo apt-get install -y -qq nodejs
    ok "Node.js $(node --version) installed"
  fi

  # Deno
  if command -v deno &>/dev/null; then
    ok "Deno already installed"
  else
    log "Installing Deno..."
    curl -fsSL https://deno.land/install.sh | sh
    export PATH="$HOME/.deno/bin:$PATH"
    ln -sf "$HOME/.deno/bin/deno" /usr/local/bin/deno 2>/dev/null || true
    ok "Deno installed"
  fi

  # nsjail
  if command -v nsjail &>/dev/null; then
    ok "nsjail already installed"
  else
    log "Installing nsjail..."
    sudo apt-get install -y -qq nsjail 2>/dev/null || (
      log "  Building nsjail from source..."
      git clone --depth 1 https://github.com/google/nsjail /tmp/nsjail
      cd /tmp/nsjail && make -j$(nproc)
      sudo cp nsjail /usr/local/bin/
      rm -rf /tmp/nsjail
    )
    ok "nsjail installed"
  fi

  # Backend venv
  log "Setting up backend..."
  cd "$ROOT_DIR/backend"
  python3 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt
  ok "Backend ready"

  # Frontend
  log "Setting up frontend..."
  cd "$ROOT_DIR/frontend"
  npm install --silent
  npm run build
  ok "Frontend built"

  # Start services
  log "Starting services..."
  kill $(lsof -t -i:"$BACKEND_PORT" 2>/dev/null) 2>/dev/null || true
  cd "$ROOT_DIR/backend"
  nohup .venv/bin/uvicorn main:app --host 0.0.0.0 --port "$BACKEND_PORT" \
    > /tmp/nullrun-backend.log 2>&1 &
  BACKEND_PID=$!

  cd "$ROOT_DIR/frontend"
  nohup node_modules/.bin/next start -p "$FRONTEND_PORT" \
    > /tmp/nullrun-frontend.log 2>&1 &
  FRONTEND_PID=$!

  IP=$(curl -s http://checkip.amazonaws.com 2>/dev/null || echo "localhost")
  echo ""
  echo -e "${GREEN}╔══════════════════════════════════════╗${NC}"
  echo -e "${GREEN}║          NullRun is live!            ║${NC}"
  echo -e "${GREEN}╚══════════════════════════════════════╝${NC}"
  echo ""
  echo "  Executor: nsjail (native)"
  echo "  Frontend : http://$IP:$FRONTEND_PORT"
  echo "  Backend  : http://$IP:$BACKEND_PORT"
  echo ""
  echo "  Logs:"
  echo "    Backend:  tail -f /tmp/nullrun-backend.log"
  echo "    Frontend: tail -f /tmp/nullrun-frontend.log"
  echo ""
  echo "  To stop: kill $BACKEND_PID $FRONTEND_PID"

# ── macOS: backend in Docker, frontend native ──────────────
elif [ "$OS" = "macos" ]; then

  # Docker
  if ! command -v docker &>/dev/null; then
    fail "Docker is required on macOS. Install Docker Desktop from https://docker.com"
  fi
  if ! docker info &>/dev/null; then
    log "Docker Desktop is not running. Attempting to start..."
    open -a Docker || true
    echo "  Waiting for Docker..."
    for i in $(seq 1 30); do
      if docker info &>/dev/null; then break; fi
      sleep 2
    done
    docker info &>/dev/null || fail "Docker failed to start. Please open Docker Desktop manually."
  fi
  ok "Docker $(docker --version | cut -d' ' -f3 | tr -d ,) running"

  # Node.js 20+
  if command -v node &>/dev/null && [[ "$(node --version | cut -d. -f1 | tr -d v)" -ge 20 ]]; then
    ok "Node.js $(node --version) already installed"
  else
    log "Installing Node.js 20..."
    if command -v brew &>/dev/null; then
      brew install node@20
      brew link --overwrite node@20
    else
      curl -fsSL https://nodejs.org/dist/v20.18.0/node-v20.18.0.pkg -o /tmp/node.pkg
      sudo installer -pkg /tmp/node.pkg -target /
    fi
    ok "Node.js $(node --version) installed"
  fi

  # Frontend
  log "Setting up frontend..."
  cd "$ROOT_DIR/frontend"
  npm install --silent
  ok "Frontend dependencies installed"

  # Build Docker image
  log "Building Docker image (this takes a few minutes)..."
  cd "$ROOT_DIR"
  docker build -t nullrun-backend -f Dockerfile .
  ok "Docker image built"

  # Start Docker backend
  log "Starting backend in Docker..."
  docker rm -f nullrun-backend 2>/dev/null || true
  docker run -d --name nullrun-backend --privileged \
    -p "$BACKEND_PORT":"$BACKEND_PORT" \
    nullrun-backend
  sleep 3
  if curl -s http://localhost:$BACKEND_PORT/health >/dev/null 2>&1; then
    ok "Backend healthy on port $BACKEND_PORT"
  else
    fail "Backend failed to start. Check: docker logs nullrun-backend"
  fi

  # Start frontend dev server
  log "Starting frontend dev server..."
  kill $(lsof -t -i:"$FRONTEND_PORT" 2>/dev/null) 2>/dev/null || true
  cd "$ROOT_DIR/frontend"
  nohup npm run dev -- -p "$FRONTEND_PORT" \
    > /tmp/nullrun-frontend.log 2>&1 &
  FRONTEND_PID=$!
  sleep 3
  ok "Frontend running on port $FRONTEND_PORT"

  echo ""
  echo -e "${GREEN}╔══════════════════════════════════════╗${NC}"
  echo -e "${GREEN}║          NullRun is live!            ║${NC}"
  echo -e "${GREEN}╚══════════════════════════════════════╝${NC}"
  echo ""
  echo "  Executor: nsjail (Docker on Linux)"
  echo "  Frontend : http://localhost:$FRONTEND_PORT"
  echo "  Backend  : http://localhost:$BACKEND_PORT (Docker)"
  echo ""
  echo "  Logs:"
  echo "    Backend:  docker logs -f nullrun-backend"
  echo "    Frontend: tail -f /tmp/nullrun-frontend.log"
  echo ""
  echo "  To stop:"
  echo "    docker stop nullrun-backend"
  echo "    kill $FRONTEND_PID"
  echo ""
  echo "  To stop: docker stop nullrun-backend && kill $FRONTEND_PID"

fi
