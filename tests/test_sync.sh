#!/usr/bin/env bash
# Test upstream sync: no-op, valid update merge, malformed-entry rollback.
set -euo pipefail

base=$(pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git init -q -b main "$tmp/upstream"
git -C "$tmp/upstream" config user.name "Sync Test"
git -C "$tmp/upstream" config user.email "sync@example.invalid"
cp "$base/data/catalog_sources.md" "$tmp/upstream/README.md"
git -C "$tmp/upstream" add README.md
git -C "$tmp/upstream" commit -qm "Upstream seed"

git clone -q --bare "$tmp/upstream" "$tmp/fork.git"
git init -q -b main "$tmp/work"
git -C "$tmp/work" config user.name "Sync Test"
git -C "$tmp/work" config user.email "sync@example.invalid"
mkdir -p "$tmp/work/data" "$tmp/work/scripts" "$tmp/work/src" "$tmp/work/tests"
cp "$base/data/catalog_sources.md" "$tmp/work/data/catalog_sources.md"
cp -r "$base/src/atomistic_studio" "$tmp/work/src/"
cp "$base/scripts/sync_upstream.sh" "$tmp/work/scripts/"
cp "$base/tests/test_core.py" "$tmp/work/tests/"
cp "$base/pyproject.toml" "$tmp/work/"
git -C "$tmp/work" add .
git -C "$tmp/work" commit -qm "Init studio"
git -C "$tmp/work" remote add origin "$tmp/fork.git"
git -C "$tmp/work" push -q -u origin main

cd "$tmp/work"
export QAS_UPSTREAM="$tmp/upstream"

# 1. No-op sync
head=$(git rev-parse HEAD)
bash scripts/sync_upstream.sh
test "$head" = "$(git rev-parse HEAD)"

# 2. Valid entry addition
printf '\n- [TestMLIP](https://example.org/test-mlip) Universal force field test.\n' >> "$tmp/upstream/README.md"
git -C "$tmp/upstream" commit -qam "Add TestMLIP"
bash scripts/sync_upstream.sh
grep -q "TestMLIP" data/catalog_sources.md

# 3. Malformed link triggers automatic rollback
head=$(git rev-parse HEAD)
printf '\n- [Broken](not-a-valid-url)\n' >> "$tmp/upstream/README.md"
git -C "$tmp/upstream" commit -qam "Broken entry"
if bash scripts/sync_upstream.sh; then exit 1; fi
test "$head" = "$(git rev-parse HEAD)"

echo "Sync verification PASSED (no-op, valid update, malformed rollback)."
