#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# Use an installed Node.js 22.13+ or the bundled runtime on this workstation.
supports_node() {
  node -e 'let [m,n]=process.versions.node.split(".").map(Number);process.exit(m>22||m===22&&n>=13?0:1)' 2>/dev/null
}
if ! supports_node; then
  export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"
fi
if ! supports_node; then
  echo '需要 Node.js 22.13 或更高版本，推荐使用 Node.js 24。' >&2
  exit 1
fi
if [[ ! -d node_modules ]]; then npm ci; fi
if [[ -f .local/notes-state.json ]]; then
  state=$(node scripts/archive.mjs status)
  if [[ "$state" == cold ]]; then ./publish.sh --restore; fi
fi
npm run "${1:-dev}"
