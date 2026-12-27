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
repo=wonder-lan/wonder-lan.github.io
config=worker/wrangler.toml
for tool in git node gh wrangler; do
  command -v "$tool" >/dev/null || { echo "请安装 $tool 后重试。"; exit 1; }
done
if [[ "${1:-}" == --login ]]; then
  gh auth login --hostname github.com --git-protocol https --web --skip-ssh-key
  wrangler login --scopes account:read user:read workers:write workers_scripts:write d1:write
  exit 0
fi
[[ -f "$config" ]] && grep -Fqx "SITE_URL = \"$site\"" "$config" || { echo "请核对 $config 的正式站地址。"; exit 1; }
if [[ "${1:-}" == --check ]]; then
  ./start.sh check
  wrangler deploy --dry-run --config "$config"
  exit 0
fi
[[ $# == 0 ]] || { echo '用法：./publish.sh [--check | --login]'; exit 1; }
[[ "$(gh api user --jq .login)" == wonder-lan ]] || { echo '请用 ./publish.sh --login 登录 wonder-lan。'; exit 1; }
[[ "$(gh api "repos/$repo" --jq .permissions.push)" == true ]] || { echo "无 $repo 的写权限。"; exit 1; }
wrangler whoami --json >/dev/null || { echo '请用 ./publish.sh --login 重新登录。'; exit 1; }
./start.sh check
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
# Clone without checking out old pages so removed notes disappear in this release.
git_auth() { git -c http.version=HTTP/1.1 -c http.postBuffer=335544320 -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"; }
git_auth clone --quiet --no-checkout --depth=1 "https://github.com/$repo.git" "$stage"
dist=docs/.vitepress/dist
test -s "$dist/index.html"
if git -C "$stage" rev-parse --verify HEAD >/dev/null 2>&1; then
  git -C "$stage" cat-file -e HEAD:.nojekyll || { echo '发布仓库已变化，停止覆盖。'; exit 1; }
  git -C "$stage" read-tree HEAD
fi
for file in "$dist"/*; do
  [[ "$file" == "$dist/bundles" ]] && continue
  # Stage immutable build output without duplicating the course images and PDFs.
  cp -a -l "$file" "$stage/" 2>/dev/null || cp -R "$file" "$stage/"
done
touch "$stage/.nojekyll"
git -C "$stage" add --all
if ! git -C "$stage" diff --quiet --cached; then
  git -C "$stage" -c user.name=wonder-lan -c user.email=114327776+wonder-lan@users.noreply.github.com commit -qm "Publish wonderland $(date -u +%Y-%m-%dT%H:%MZ)"
fi
sha=$(git -C "$stage" rev-parse HEAD)
wrangler deploy --config "$config"
git_auth -C "$stage" push origin HEAD:refs/heads/main
echo '正在等待 GitHub Pages 发布…'
for attempt in {1..45}; do
  build=$(gh api "repos/$repo/pages/builds/latest" --jq '[.commit,.status]|join(" ")' 2>/dev/null || true)
  case "$build" in
    "$sha built")
      curl -fsS --max-time 15 -o /dev/null "$site"
      curl -fsS --max-time 15 "$VITE_API_BASE/api/auth/me" | node -e 'if(!JSON.parse(require("fs").readFileSync(0,"utf8")).ready) process.exit(1)'
      echo "已发布 $site"
      exit 0 ;;
    "$sha errored") break ;;
  esac
  sleep 4
done
echo "推送已完成，尚未确认发布成功。请查看 https://github.com/$repo/actions"
exit 1
