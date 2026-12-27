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

vault=wonder-lan/wonderland-notes
for tool in git node gh flock; do
  command -v "$tool" >/dev/null || { echo "请安装 $tool 后重试。"; exit 1; }
done
if [[ "${1:-}" == --login ]]; then
  gh auth login --hostname github.com --git-protocol https --web --skip-ssh-key
  wrangler login --scopes account:read user:read workers:write workers_scripts:write d1:write
  exit 0
fi

[[ $# == 0 || $# == 1 && ( "$1" == --restore || "$1" == --check ) ]] || {
  echo '用法：./publish.sh [--restore | --check | --login]'; exit 1;
}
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
download_archive() {
  local dest="$1" revision group groups n=0 pid failed
  local jobs=()
  git_auth clone --quiet --no-checkout --depth=1 --branch main --filter=blob:none "https://github.com/$vault.git" "$dest"
  revision=$(git -C "$dest" rev-parse HEAD)
  gh api "repos/$vault/git/trees/$revision?recursive=1" > "$dest/.git/archive-tree.json"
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
  git -C "$dest" read-tree HEAD
  git_auth -C "$dest" -c core.autocrlf=false checkout-index -a
  node scripts/archive.mjs remote "$dest" "$revision" < "$dest/.git/archive-tree.json"
}

check_vault() {
  [[ "$(gh api "repos/$vault" --jq '[.owner.login,.visibility,.default_branch]|join(" ")')" == 'wonder-lan private main' ]] || {
    echo '私有原稿仓库状态异常，停止操作。'; exit 1;
  }
}
[[ "$(gh api user --jq .login)" == wonder-lan ]] || { echo '请用 ./publish.sh --login 登录 wonder-lan。'; exit 1; }

base=$(node scripts/archive.mjs status)
if [[ "$base" == new || "$base" == cold ]]; then
  check_vault
  echo '正在恢复已发布的原稿和附件…'
  download_archive "$temp/restore"
  base=$(git -C "$temp/restore" rev-parse HEAD)
  node scripts/archive.mjs restore "$temp/restore" "$base"
  rm -rf -- "$temp/restore"
fi
if [[ "${1:-}" == --restore ]]; then exit 0; fi
command -v wrangler >/dev/null || { echo '请安装 Wrangler。'; exit 1; }
[[ -f "$config" ]] && grep -Fqx "SITE_URL = \"$site\"" "$config" || { echo "请核对 $config 的正式站地址。"; exit 1; }
if [[ "${1:-}" == --check ]]; then
  ./start.sh check
  wrangler deploy --dry-run --config "$config"
  exit 0
fi
[[ "$(gh api "repos/$repo" --jq .permissions.push)" == true ]] || { echo "无 $repo 的写权限。"; exit 1; }
wrangler whoami --json >/dev/null || { echo '请用 ./publish.sh --login 重新登录。'; exit 1; }
check_vault
backup="$temp/backup"
git_auth clone --quiet --no-checkout --depth=1 --filter=blob:none --branch main "https://github.com/$vault.git" "$backup"
[[ "$(git -C "$backup" rev-parse HEAD)" == "$base" ]] || {
  echo '私有仓库已有其他版本，请先合并本机改动。'; exit 1;
}
git -C "$backup" read-tree HEAD
WONDERLAND_SNAPSHOT="$backup" ./start.sh check
node scripts/archive.mjs verify "$backup"
git_site() {
  git -C "$stage" -c core.autocrlf=false -c diff.renames=false -c user.name=wonder-lan -c user.email=114327776+wonder-lan@users.noreply.github.com "$@"
}
push_site() {
  for attempt in 1 2 3; do
    if git_auth -C "$stage" push --quiet --atomic origin "$@"; then return 0; fi
    sleep $((attempt * 3))
  done
  return 1
}

# Publish either tree atomically. The returned SHA is checked against the remote.
push_checked_tree() {
  local stage="$1" kind="$2" tree refs parts n part ref
  git_site add --all --force
  tree=$(git_site write-tree)
  refs=(HEAD:refs/heads/main)
  if git_site rev-parse --verify HEAD >/dev/null 2>&1; then
    node scripts/pages-batches.mjs "$stage"
    if [[ -f "$stage/.git/upload-part-00001" ]]; then
      ref="refs/heads/$kind-upload-${tree:0:12}-$$"
      git_site read-tree HEAD
      parts=("$stage"/.git/upload-part-*)
      n=0
      for part in "${parts[@]}"; do
        n=$((n+1))
        echo "上传公开附件 $n/${#parts[@]}"
        git_site --literal-pathspecs add --pathspec-from-file="$part" --pathspec-file-nul
        git_site commit -qm "Stage public assets $n/${#parts[@]}"
        push_site "HEAD:$ref"
      done
      git_site read-tree "$tree"
      refs+=(":$ref")
    fi
  fi
  if ! git_site diff --quiet --cached; then
    git_site commit -qm "Publish wonderland $kind $(date -u +%Y-%m-%dT%H:%MZ)"
  fi
  test "$(git_site rev-parse 'HEAD^{tree}')" = "$tree"
  sha=$(git_site rev-parse HEAD)
  if [[ "$kind" == pages ]]; then wrangler deploy --config "$config"; fi
  push_site "${refs[@]}"
}
stage="$temp/pages"
git_auth clone --quiet --no-checkout --depth=1 --filter=blob:none "https://github.com/$repo.git" "$stage"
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
push_checked_tree "$stage" pages
echo '正在等待 GitHub Pages 发布…'
for attempt in {1..45}; do
  build=$(gh api "repos/$repo/pages/builds/latest" --jq '[.commit,.status]|join(" ")' 2>/dev/null || true)
  case "$build" in
    "$sha built")
      curl -fsS --max-time 15 -o /dev/null "$site"
      curl -fsS --max-time 15 "$VITE_API_BASE/api/auth/me" | node -e 'if(!JSON.parse(require("fs").readFileSync(0,"utf8")).ready) process.exit(1)'
      echo '网页发布成功，正在核对私有备份…'
      check_vault
      push_checked_tree "$backup" notes
      # Keep the new baseline even if a later API request fails. This does not evict files.
      node scripts/archive.mjs published "$backup" "$sha"
      check_vault
      verified_head=$(gh api "repos/$vault/commits/main" --jq .sha)
      test "$verified_head" = "$sha"
      gh api "repos/$vault/git/trees/$sha?recursive=1" > "$temp/private-tree.json"
      check_vault
      node scripts/archive.mjs offload "$backup" "$sha" < "$temp/private-tree.json"
      echo "已发布 $site"
      exit 0 ;;
    "$sha errored") break ;;
  esac
  sleep 4
done
echo "推送已完成，尚未确认发布成功。请查看 https://github.com/$repo/actions"
exit 1
