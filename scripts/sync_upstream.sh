#!/usr/bin/env bash
# Safely sync upstream Atomistic ML catalogue files into data/ with validation & rollback.
set -euo pipefail
[[ "$(git branch --show-current)" == main && -z "$(git status --porcelain)" ]] || { echo "Requires clean main." >&2; exit 1; }
tmp_up=$(mktemp -d); trap 'rm -rf "$tmp_up"' EXIT
git clone --depth 1 --quiet "${QAS_UPSTREAM:-https://github.com/Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry.git}" "$tmp_up"
up_sha=$(git -C "$tmp_up" rev-parse HEAD)
mkdir -p data
cp "$tmp_up/README.md" data/catalog_sources.md
[[ -f "$tmp_up/compareinfo/compare.md" ]] && cp "$tmp_up/compareinfo/compare.md" data/compare.md
[[ -f "$tmp_up/words-to-ignore.txt" ]] && cp "$tmp_up/words-to-ignore.txt" data/words-to-ignore.txt
[[ -n "$(git status --porcelain -- data/)" ]] || { echo "Up to date at $up_sha."; exit 0; }
if ! (PYTHONPATH=src python -m atomistic_studio check && PYTHONPATH=src python -m pytest -q); then
  git checkout -- data/; echo "Rolled back invalid upstream $up_sha." >&2; exit 1
fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add data/ && git commit -m "chore(sync): upstream ${up_sha:0:12}" && git push origin HEAD:refs/heads/main
