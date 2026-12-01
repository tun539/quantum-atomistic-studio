'use strict';

/**
 * Headless Chrome/Chromium visual, canvas, SVG, and responsive E2E audit across all 5 tabs.
 * Checks desktop (1366x900) and mobile (390x844), zero runtime errors, non-blank 3D canvas,
 * and interactive tab hydration.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.bib': 'application/x-bibtex',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null;
}

const STUDIO_DIR = path.resolve(parseArg('--studio-dir') || path.resolve(__dirname, '..', '_site'));

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  const browser = findBrowser();
  if (!browser) {
    console.error('No headless Chrome/Chromium found.');
    process.exit(2);
  }

  let baseUrl = parseArg('--base-url');
  let server = null;
  if (!baseUrl) {
    server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'index.html');
      const full = path.resolve(STUDIO_DIR, rel);
      if (!full.startsWith(STUDIO_DIR) || !fs.existsSync(full)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/`;
  }

  const cdpPort = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const p = probe.address().port;
      probe.close(() => resolve(p));
    });
  });

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qas-chrome-'));
  let stderrBuf = '';
  const proc = spawn(browser, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--window-size=1366,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr?.on('data', chunk => {
    if (stderrBuf.length < 4000) stderrBuf += String(chunk);
  });

  try {
    let wsUrl = null;
    for (let i = 0; i < 100; i++) {
      if (proc.exitCode !== null) {
        throw new Error(`Chrome exited early (${proc.exitCode}): ${stderrBuf.trim()}`);
      }
      try {
        const resp = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
        const pages = await resp.json();
        wsUrl = pages.find(t => t.type === 'page')?.webSocketDebuggerUrl;
        if (wsUrl) break;
      } catch {}
      await sleep(250);
    }
    if (!wsUrl) throw new Error(`Chrome DevTools failed to start: ${stderrBuf.trim()}`);

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let mid = 0;
    const pend = new Map();
    const errors = [];
    ws.onmessage = ev => {
      const d = JSON.parse(ev.data);
      if (d.id && pend.has(d.id)) {
        const p = pend.get(d.id);
        pend.delete(d.id);
        d.error ? p.reject(new Error(d.error.message)) : p.resolve(d.result);
      } else if (
        d.method === 'Runtime.exceptionThrown' ||
        (d.method === 'Log.entryAdded' &&
          d.params?.entry?.level === 'error' &&
          !/favicon/.test((d.params?.entry?.url || '') + (d.params?.entry?.text || '')))
      ) {
        errors.push(d);
      }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++mid;
      pend.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    for (let w = 0; w < 40; w++) {
      await sleep(200);
      const st = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
      if (st.result?.value === 'complete') break;
    }
    await sleep(500);

    for (const tabId of ['atlas', 'umlip', 'vibronic', 'parity', 'workspace']) {
      await send('Runtime.evaluate', { expression: `document.getElementById('t-${tabId}').click()`, returnByValue: true });
      await sleep(250);
      const audit = await send('Runtime.evaluate', {
        expression: `(() => {
          const overflowDesk = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
          const svgs = [...document.querySelectorAll('svg')].filter(s => { const r = s.getBoundingClientRect(); return r.width > 40 && r.height > 40; });
          const emptySvg = svgs.filter(s => s.querySelectorAll('path,rect,circle,line').length === 0).length;
          const cvs = document.getElementById('mol3d-canvas');
          const ctx = cvs.getContext('2d');
          const d = ctx.getImageData(0, 0, cvs.width, cvs.height).data;
          const uniq = new Set();
          for (let i = 0; i < d.length; i += 200) {
            uniq.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
            if (uniq.size >= 4) break;
          }
          return { overflowDesk, emptySvg, svgCount: svgs.length, canvasColors: uniq.size, cards: document.querySelectorAll('#atlas-list .card').length };
        })()`,
        returnByValue: true,
      });
      const r = audit.result.value;
      console.log(`Tab=${tabId.padEnd(10)} | overflowDesk=${r.overflowDesk} | svgs=${r.svgCount} (empty=${r.emptySvg}) | canvasBins=${r.canvasColors} | cards=${r.cards}`);
      if (r.overflowDesk || r.emptySvg > 0 || r.canvasColors < 3 || r.cards < 1) {
        throw new Error(`Visual audit failed on tab ${tabId}: ${JSON.stringify(r)}`);
      }
    }

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(150);
    const mob = await send('Runtime.evaluate', {
      expression: 'document.documentElement.scrollWidth > document.documentElement.clientWidth + 2',
      returnByValue: true,
    });
    if (mob.result.value) throw new Error('Mobile horizontal overflow detected at 390x844');

    await send('Runtime.evaluate', { expression: `document.getElementById('btn-tour').click()`, returnByValue: true });
    await sleep(400);
    const wsCount = await send('Runtime.evaluate', { expression: `document.getElementById('ws-count').textContent`, returnByValue: true });
    console.log(`MobileOverflow=false | GuidedTourWorkspace="${wsCount.result.value}" | RuntimeErrors=${errors.length}`);
    if (!String(wsCount.result.value).startsWith('1 packet')) {
      throw new Error(`Expected guided tour to save 1 evidence packet, got: ${wsCount.result.value}`);
    }
    if (errors.length) throw new Error(`Console/runtime errors: ${JSON.stringify(errors)}`);
    ws.close();
  } finally {
    try { proc.kill(); } catch {}
    if (server) server.close();
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

run().catch(err => { console.error(err); process.exit(1); });
