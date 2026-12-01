'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(ROOT, '_site');

for (const f of ['studio/app.js', 'scripts/verify_live_chrome.cjs', 'tests/test_web.cjs']) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, f)]);
}

const prd = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio/prds/benchmarks.prd.json'), 'utf8'));
assert.equal(prd.items.length, 8);

const Qas = require(path.join(ROOT, 'studio/app.js'));
assert.equal(Qas.esc('<script>'), '&lt;script&gt;');
assert.equal(Qas.fmt(1.23456, 2), '1.23');

if (fs.existsSync(SITE)) {
  const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  const bundle = JSON.parse(html.match(/<script id="qas-bundle" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(Object.keys(bundle.sims).length, 8);
  assert.ok(bundle.catalog.count > 150);
  for (const f of ['llms.txt', 'llms-full.txt', 'robots.txt', 'sitemap.xml', 'catalog.json', 'catalog.csv', 'catalog.bib', 'quantum-atomistic-studio-offline.zip']) {
    assert.ok(fs.existsSync(path.join(SITE, f)), `Missing ${f}`);
  }
  new vm.Script(fs.readFileSync(path.join(SITE, 'app.js'), 'utf8'));
}
console.log('v0.2 Web bundle (8 sims, 8-oracle PRD, GEO artifacts) PASSED.');
