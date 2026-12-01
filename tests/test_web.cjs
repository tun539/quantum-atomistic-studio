'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(ROOT, '_site');

// 1. Verify syntax of all studio and script JS files
for (const file of [
  'studio/core.js',
  'studio/charts.js',
  'studio/mol3d.js',
  'studio/labs.js',
  'scripts/verify_live_chrome.cjs',
  'tests/test_web.cjs',
]) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, file)]);
}

// 2. Verify declarative PRD manifest
const prd = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio/prds/benchmarks.prd.json'), 'utf8'));
assert.ok(Array.isArray(prd.items) && prd.items.length >= 6);
for (const item of prd.items) {
  for (const k of ['id', 'tool', 'group', 'label', 'appVal', 'oracleVal', 'tol', 'unit', 'status']) {
    assert.ok(item[k] !== undefined && item[k] !== '', `Missing PRD key ${k}`);
  }
}

// 3. Verify core utility functions
const QasCore = require(path.join(ROOT, 'studio/core.js'));
assert.equal(QasCore.esc('<script>'), '&lt;script&gt;');
assert.equal(QasCore.fmt(1.23456, 2), '1.23');

// 4. Verify built _site output if present
if (fs.existsSync(SITE)) {
  const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  const match = html.match(/<script id="qas-bundle" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'Missing embedded qas-bundle JSON in _site/index.html');
  const bundle = JSON.parse(match[1]);
  const cat = JSON.parse(fs.readFileSync(path.join(SITE, 'catalog.json'), 'utf8'));
  assert.equal(bundle.catalog.count, cat.count);
  assert.ok(cat.count > 150);
  for (const required of ['llms.txt', 'llms-full.txt', 'robots.txt', 'sitemap.xml', 'catalog.csv', 'catalog.bib', 'quantum-atomistic-studio-offline.zip']) {
    assert.ok(fs.existsSync(path.join(SITE, required)), `Missing built artifact: ${required}`);
  }
  const inlineJs = new vm.Script(fs.readFileSync(path.join(SITE, 'labs.js'), 'utf8'));
  assert.ok(inlineJs);
}

console.log('Web bundle, PRD manifest, and JS syntax checks PASSED.');
