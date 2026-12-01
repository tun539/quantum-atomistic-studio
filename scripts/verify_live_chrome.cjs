'use strict';

/** Headless Chrome CDP audit across all 8 simulations, 4 tabs, desktop (1366x900) & mobile (390x844). */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.csv': 'text/csv', '.bib': 'application/x-bibtex', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const STUDIO_DIR = path.resolve(process.argv[process.argv.indexOf('--studio-dir') + 1] || path.resolve(__dirname, '..', '_site'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browserBin = () => [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean).find(p => fs.existsSync(p));

async function run() {
  const browser = browserBin();
  if (!browser) { console.error('No Chrome binary found.'); process.exit(2); }
  const server = http.createServer((req, res) => {
    const full = path.resolve(STUDIO_DIR, decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'index.html'));
    if (!full.startsWith(STUDIO_DIR) || !fs.existsSync(full)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}/`;
  const cdpPort = await new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qas-qa-'));
  let errBuf = '';
  const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profileDir}`, '--window-size=1366,900', '--no-first-run', '--no-default-browser-check', '--disable-gpu', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr?.on('data', c => { if (errBuf.length < 3000) errBuf += String(c); });

  try {
    let wsUrl = null;
    for (let i = 0; i < 100 && !wsUrl; i++) {
      if (proc.exitCode !== null) throw new Error(`Chrome exited (${proc.exitCode}): ${errBuf}`);
      try { const l = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json(); wsUrl = l.find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch {}
      if (!wsUrl) await sleep(250);
    }
    if (!wsUrl) throw new Error(`CDP timeout: ${errBuf}`);

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let mid = 0; const pend = new Map(), errors = [];
    ws.onmessage = ev => {
      const d = JSON.parse(ev.data);
      if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.reject(new Error(d.error.message)) : p.resolve(d.result); }
      else if (d.method === 'Runtime.exceptionThrown' || (d.method === 'Log.entryAdded' && d.params?.entry?.level === 'error' && !/favicon/.test((d.params?.entry?.url || '') + (d.params?.entry?.text || '')))) errors.push(d);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++mid; pend.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });

    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    const tNav = Date.now();
    await send('Page.navigate', { url: baseUrl });
    for (let w = 0; w < 40; w++) { await sleep(150); if ((await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true })).result?.value === 'complete') break; }
    await sleep(350);
    const loadMs = Date.now() - tNav;

    // Verify all 8 simulation pills switch & render 2 non-empty SVGs each
    const pills = (await send('Runtime.evaluate', { expression: '[...document.querySelectorAll("#sim-pills button")].map(b => b.dataset.sim)', returnByValue: true })).result.value;
    if (pills.length !== 8) throw new Error(`Expected 8 simulation pills, got ${pills.length}`);
    for (const sid of pills) {
      await send('Runtime.evaluate', { expression: `document.querySelector('#sim-pills button[data-sim="${sid}"]').click()`, returnByValue: true });
      await sleep(80);
      const r = (await send('Runtime.evaluate', { expression: '(() => { const s = [...document.querySelectorAll("#tab-sims svg")]; return { svgs: s.length, empty: s.filter(x => !x.querySelector("path,rect")).length, kpis: document.querySelectorAll("#sim-kpis .kpi").length }; })()', returnByValue: true })).result.value;
      if (r.svgs !== 2 || r.empty > 0 || r.kpis !== 4) throw new Error(`Sim ${sid} failed render check: ${JSON.stringify(r)}`);
    }

    for (const tab of ['sims', 'atlas', 'parity', 'workspace']) {
      await send('Runtime.evaluate', { expression: `document.getElementById('t-${tab}').click()`, returnByValue: true });
      await sleep(150);
      const chk = (await send('Runtime.evaluate', { expression: '(() => { const cv = document.getElementById("mol3d-canvas"); const c = cv.getContext("2d").getImageData(0,0,cv.width,cv.height).data; const u = new Set(); for (let i=0;i<c.length;i+=240) u.add((c[i]>>4)+","+(c[i+1]>>4)+","+(c[i+2]>>4)); return { ov: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2, bins: u.size }; })()', returnByValue: true })).result.value;
      if (chk.ov || chk.bins < 3) throw new Error(`Tab ${tab} failed: ${JSON.stringify(chk)}`);
    }

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(120);
    if ((await send('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth > document.documentElement.clientWidth + 2', returnByValue: true })).result.value) throw new Error('Mobile overflow at 390x844');

    await send('Runtime.evaluate', { expression: 'document.getElementById("btn-tour").click()', returnByValue: true });
    await sleep(300);
    const wsTxt = (await send('Runtime.evaluate', { expression: 'document.getElementById("ws-count").textContent', returnByValue: true })).result.value;
    if (!String(wsTxt).startsWith('1 packet') || errors.length) throw new Error(`Tour/error check failed: ws=${wsTxt}, errs=${JSON.stringify(errors)}`);
    console.log(`Chrome E2E PASSED | load+hydrate=${loadMs}ms | 8/8 sims & 4/4 tabs verified | MobileOverflow=false | RuntimeErrors=0`);
    ws.close();
  } finally {
    try { proc.kill(); } catch {}
    server.close();
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}
run().catch(e => { console.error(e); process.exit(1); });
