#!/usr/bin/env bash
# Publish only the checked site. Never stage or push the author's working tree.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$PWD/.local/bin:$PWD/.local/deploy/node_modules/.bin:$PATH"
if ! node -e 'let [m,n]=process.versions.node.split(".").map(Number);process.exit(m>22||m===22&&n>=13?0:1)' 2>/dev/null; then
  export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"
fi
export WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true GH_NO_UPDATE_NOTIFIER=1
export SITE_BASE=/ VITE_API_BASE=https://wonderland-api.wonder-lan.workers.dev
export VITE_BUNDLE_BASE="$VITE_API_BASE/api"
site=https://wonder-lan.github.io/
config=worker/wrangler.toml

vault=wonder-lan/wonderland-notes
for tool in git node gh flock; do
  command -v "$tool" >/dev/null || { echo "请安装 $tool 后重试。"; exit 1; }
done
if [[ "${1:-}" == --login ]]; then
  gh auth login --hostname github.com --git-protocol https --web --skip-ssh-key
  wrangler login --scopes account:read user:read workers:write workers_scripts:write d1:write
  exit 0
fi

case "${1:-}" in
  --restore) [[ $# == 2 ]] || { echo '请指定单篇路径，例如 ./publish.sh --restore compilers/lec-08'; exit 1; } ;;
  --list|--check|'') [[ $# -le 1 ]] || exit 1 ;;
  *) echo '用法：./publish.sh [--restore 单篇路径 | --list | --check | --login]'; exit 1 ;;
esac
mkdir -p .local
exec 9>.local/notes.lock
flock -n 9 || { echo '另一次恢复或发布尚未结束。'; exit 1; }
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
git_auth() { git -c http.version=HTTP/1.1 -c http.postBuffer=67108864 -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"; }

fetch_note_chunk() {
  local dest="$1" group="$2" attempt
  for attempt in 1 2 3; do
    if git_auth -C "$dest" -c fetch.negotiationAlgorithm=noop fetch --quiet \
        --no-auto-maintenance --no-tags --no-write-fetch-head --recurse-submodules=no \
        --filter=blob:none --stdin origin < "$group"; then return 0; fi
    sleep $((attempt * 2))
  done
  return 1
}
download_note() {
  local dest="$1" revision group groups n=0 pid failed
  local jobs=()
  git_auth clone --quiet --no-checkout --depth=1 --branch main --filter=blob:none "https://github.com/$vault.git" "$dest"
  revision=$(git -C "$dest" rev-parse HEAD)
  node scripts/sparse.mjs choose "$dest" "$2" "$revision"
  node scripts/download-batches.mjs "$dest" "$revision" < "$dest/.git/archive-tree.json"
  groups=("$dest"/.git/download-*)
  for group in "${groups[@]}"; do
    n=$((n+1))
    echo "恢复第 $n/${#groups[@]} 批"
    fetch_note_chunk "$dest" "$group" &
    jobs+=("$!")
    if (( ${#jobs[@]} == 3 || n == ${#groups[@]} )); then
      failed=0
      for pid in "${jobs[@]}"; do wait "$pid" || failed=1; done
      if (( failed )); then echo '下载未完成，本机内容保持不变。'; return 1; fi
      jobs=()
    fi
  done
  node scripts/sparse.mjs finish "$dest" "$revision"
}

if [[ "${1:-}" != --check ]]; then
  [[ "$(gh api user --jq .login)" == wonder-lan ]] || { echo '请用 ./publish.sh --login 登录 wonder-lan。'; exit 1; }
  node scripts/sparse.mjs private
fi
case "${1:-}" in
  --list) node scripts/sparse.mjs list; exit ;;
  --restore) download_note "$temp/restore" "$2"; exit ;;
esac
command -v wrangler >/dev/null || { echo '请安装 Wrangler。'; exit 1; }
[[ -f "$config" ]] && grep -Fqx "SITE_URL = \"$site\"" "$config" || { echo "请核对 $config 的正式站地址。"; exit 1; }
if [[ "${1:-}" == --check ]]; then
  ./start.sh check
  cp docs/.vitepress/theme/generated/catalog.json .local/worker-catalog.json
  wrangler deploy --dry-run --config "$config"
  exit 0
fi
wrangler whoami --json >/dev/null || { echo '请用 ./publish.sh --login 重新登录。'; exit 1; }
backup="$temp/backup"
mkdir "$backup"
WONDERLAND_SNAPSHOT="$backup" ./start.sh check
node scripts/sparse.mjs publish "$backup"
node scripts/sparse.mjs wait "$backup"
wrangler deploy --config "$config"
curl -fsS --retry 3 --max-time 15 "$VITE_API_BASE/api/auth/me" | node -e 'if(!JSON.parse(require("fs").readFileSync(0,"utf8")).ready) process.exit(1)'
node scripts/sparse.mjs clean "$backup"
echo "已发布 $site"
