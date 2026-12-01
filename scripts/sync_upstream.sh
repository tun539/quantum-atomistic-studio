#!/usr/bin/env bash
# Safely sync upstream Atomistic ML catalogue files into data/ with validation & rollback.
set -euo pipefail

branch=$(git branch --show-current)
if [[ "$branch" != main ]] || [[ -n "$(git status --porcelain)" ]]; then
  echo "Sync requires a clean main checkout." >&2
  exit 1
fi

upstream=${QAS_UPSTREAM:-https://github.com/Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry.git}
tmp_up=$(mktemp -d)
trap 'rm -rf "$tmp_up"' EXIT

git clone --depth 1 --quiet "$upstream" "$tmp_up"
up_sha=$(git -C "$tmp_up" rev-parse HEAD)

mkdir -p data
cp "$tmp_up/README.md" data/catalog_sources.md
[[ -f "$tmp_up/compareinfo/compare.md" ]] && cp "$tmp_up/compareinfo/compare.md" data/compare.md
[[ -f "$tmp_up/words-to-ignore.txt" ]] && cp "$tmp_up/words-to-ignore.txt" data/words-to-ignore.txt

if [[ -z "$(git status --porcelain -- data/)" ]]; then
  echo "Catalogue data already matches upstream $up_sha."
  exit 0
fi

# Validate before committing; roll back cleanly if malformed entries appear.
if ! (PYTHONPATH=src python -m atomistic_studio check && PYTHONPATH=src python -m pytest -q); then
  git checkout -- data/
  echo "Upstream validation failed at $up_sha; rolled back data/." >&2
  exit 1
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add data/catalog_sources.md data/compare.md data/words-to-ignore.txt
git commit -m "chore(sync): update atomistic catalogue from upstream ${up_sha:0:12}"
git push origin HEAD:refs/heads/main
