#!/usr/bin/env bash
# AI Video Studio — bir buyruqli ishga tushirish.
#   ./scripts/start.sh            → dev rejimi (http://localhost:3000)
#   ./scripts/start.sh --prod     → production build + start
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

die() {
  echo "Xato: $*" >&2
  exit 1
}

have() {
  command -v "$1" >/dev/null 2>&1
}

have node || die "Node.js topilmadi. Node 20.9+ o'rnating: https://nodejs.org"

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if [ "$NODE_MAJOR" -lt 20 ] || { [ "$NODE_MAJOR" -eq 20 ] && [ "$NODE_MINOR" -lt 9 ]; }; then
  die "Node.js 20.9+ kerak (hozir: $(node -v))."
fi

FFMPEG_BIN="${FFMPEG_PATH:-ffmpeg}"
FFPROBE_BIN="${FFPROBE_PATH:-ffprobe}"
if ! have "$FFMPEG_BIN" || ! have "$FFPROBE_BIN"; then
  echo "Ogohlantirish: $FFMPEG_BIN / $FFPROBE_BIN topilmadi — video render ishlamaydi." >&2
  echo "  Ubuntu/Debian: sudo apt install ffmpeg | macOS: brew install ffmpeg | Windows: winget install Gyan.FFmpeg" >&2
fi

if ! have pnpm; then
  if have corepack; then
    corepack enable >/dev/null 2>&1 || true
  fi
  have pnpm || die "pnpm topilmadi. O'rnatish: npm install -g pnpm"
fi

if [ ! -d node_modules ]; then
  echo "Bog'liqliklar o'rnatilmoqda (pnpm install --frozen-lockfile)..."
  pnpm install --frozen-lockfile
fi

if [ "${1:-}" = "--prod" ]; then
  shift
  echo "Production rejimi: build + start"
  pnpm build
  exec pnpm start "$@"
fi

echo "Dev server: http://localhost:${PORT:-3000}"
exec pnpm dev "$@"
