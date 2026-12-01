#!/usr/bin/env bash
set -euo pipefail
base=$(pwd); tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git init -q -b main "$tmp/upstream"
git -C "$tmp/upstream" config user.name "Sync" && git -C "$tmp/upstream" config user.email "s@e.invalid"
cp "$base/data/catalog_sources.md" "$tmp/upstream/README.md"
git -C "$tmp/upstream" add README.md && git -C "$tmp/upstream" commit -qm "Seed"
git clone -q --bare "$tmp/upstream" "$tmp/fork.git"
git clone -q "$tmp/fork.git" "$tmp/work"
git -C "$tmp/work" config user.name "Sync" && git -C "$tmp/work" config user.email "s@e.invalid"
mkdir -p "$tmp/work/data" "$tmp/work/scripts" "$tmp/work/src" "$tmp/work/tests"
cp "$base/data/catalog_sources.md" "$tmp/work/data/"
cp -r "$base/src/atomistic_studio" "$tmp/work/src/"
cp "$base/scripts/sync_upstream.sh" "$tmp/work/scripts/"
cp "$base/tests/test_core.py" "$tmp/work/tests/"
cp "$base/pyproject.toml" "$tmp/work/"
git -C "$tmp/work" add . && git -C "$tmp/work" commit -qm "Init" && git -C "$tmp/work" push -q origin HEAD:refs/heads/main
cd "$tmp/work"
export QAS_UPSTREAM="$tmp/upstream"
head=$(git rev-parse HEAD); bash scripts/sync_upstream.sh; test "$head" = "$(git rev-parse HEAD)"
printf '\n- [TestMLIP](https://example.org/test-mlip) Universal potential.\n' >> "$tmp/upstream/README.md"
git -C "$tmp/upstream" commit -qam "Add" && bash scripts/sync_upstream.sh && grep -q TestMLIP data/catalog_sources.md
head=$(git rev-parse HEAD)
printf '\n- [Bad](invalid-url)\n' >> "$tmp/upstream/README.md"
git -C "$tmp/upstream" commit -qam "Bad"
if bash scripts/sync_upstream.sh; then exit 1; fi
test "$head" = "$(git rev-parse HEAD)"
echo "Sync test PASSED."
