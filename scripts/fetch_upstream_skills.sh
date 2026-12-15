#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CACHE_DIR="${REPO_ROOT}/.upstream_skills"
STAGE_DIR="$(mktemp -d /tmp/poster-skills-fetch.XXXXXX)"

cleanup() {
  if [[ -d "${STAGE_DIR}" ]]; then
    python3 -c "import shutil, sys; shutil.rmtree(sys.argv[1], ignore_errors=True)" "${STAGE_DIR}"
  fi
}
trap cleanup EXIT

mkdir -p "${CACHE_DIR}"

echo "[1/2] 拉取 Anthropic 官方 canvas-design..."
git clone --depth 1 --filter=blob:none --sparse https://github.com/anthropics/skills.git "${STAGE_DIR}/anthropics-skills"
git -C "${STAGE_DIR}/anthropics-skills" sparse-checkout set skills/canvas-design
python3 -c "import shutil, sys, pathlib; dst=pathlib.Path(sys.argv[2]); shutil.rmtree(dst, ignore_errors=True); shutil.copytree(sys.argv[1], dst)" \
  "${STAGE_DIR}/anthropics-skills/skills/canvas-design" \
  "${CACHE_DIR}/canvas-design"

echo "[2/2] 拉取 nexu-io/open-design poster-hero..."
git clone --depth 1 --filter=blob:none --sparse https://github.com/nexu-io/open-design.git "${STAGE_DIR}/open-design"
git -C "${STAGE_DIR}/open-design" sparse-checkout set skills/poster-hero
python3 -c "import shutil, sys, pathlib; dst=pathlib.Path(sys.argv[2]); shutil.rmtree(dst, ignore_errors=True); shutil.copytree(sys.argv[1], dst)" \
  "${STAGE_DIR}/open-design/skills/poster-hero" \
  "${CACHE_DIR}/poster-hero"

echo "[OK] 上游 skills 已缓存至 ${CACHE_DIR}"
ls -la "${CACHE_DIR}"
