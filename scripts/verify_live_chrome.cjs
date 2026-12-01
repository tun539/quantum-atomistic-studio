'use strict';

/** Headless Chrome CDP audit across 8 sims, 4 tabs, desktop/mobile & browser paint timing. */
const { spawn } = require('node:child_process');
const fs = require('node:fs'), http = require('node:http'), net = require('node:net'), os = require('node:os'), path = require('node:path');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.csv': 'text/csv', '.bib': 'application/x-bibtex', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const DIR = path.resolve(process.argv[process.argv.indexOf('--studio-dir') + 1] || path.resolve(__dirname, '..', '_site'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const findBin = () => [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean).find(p => fs.existsSync(p));

async function run() {
  const bin = findBin(); if (!bin) process.exit(2);
  const srv = http.createServer((req, res) => {
    const f = path.resolve(DIR, decodeURIComponent((req.url || '/').split('?')[0].replace(/^\/+/, '') || 'index.html'));
    if (!f.startsWith(DIR) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const port = await new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'qas-qa-')); let err = '';
  const proc = spawn(bin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1366,900', '--no-first-run', '--no-default-browser-check', '--disable-gpu', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr?.on('data', c => { if (err.length < 2000) err += String(c); });
  try {
    let wsUrl = null;
    for (let i = 0; i < 100 && !wsUrl; i++) {
      if (proc.exitCode !== null) throw new Error(`Chrome exited: ${err}`);
      try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); wsUrl = l.find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch {}
      if (!wsUrl) await sleep(200);
    }
    if (!wsUrl) throw new Error(`CDP timeout: ${err}`);
    const ws = new WebSocket(wsUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let mid = 0; const pend = new Map(), errs = [];
    ws.onmessage = ev => {
      const d = JSON.parse(ev.data);
      if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.reject(new Error(d.error.message)) : p.resolve(d.result); }
      else if (d.method === 'Runtime.exceptionThrown' || (d.method === 'Log.entryAdded' && d.params?.entry?.level === 'error' && !/favicon/.test((d.params?.entry?.url || '') + (d.params?.entry?.text || '')))) errs.push(d);
    };
    const send = (m, p = {}) => new Promise((res, rej) => { const id = ++mid; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method: m, params: p })); });
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    for (let w = 0; w < 40; w++) { await sleep(60); if ((await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true })).result?.value === 'complete') break; }
    const perf = (await send('Runtime.evaluate', { expression: 'Math.round(performance.getEntriesByType("navigation")[0]?.domComplete || 0)', returnByValue: true })).result.value;

    const pills = (await send('Runtime.evaluate', { expression: '[...document.querySelectorAll("#sim-pills button")].map(b => b.dataset.sim)', returnByValue: true })).result.value;
    if (pills.length !== 8) throw new Error(`Expected 8 sims, got ${pills.length}`);
    for (const sid of pills) {
      await send('Runtime.evaluate', { expression: `document.querySelector('#sim-pills button[data-sim="${sid}"]').click()`, returnByValue: true });
      const r = (await send('Runtime.evaluate', { expression: '(() => { const s = [...document.querySelectorAll("#tab-sims svg")]; return { svgs: s.length, empty: s.filter(x => !x.querySelector("path,rect")).length, kpis: document.querySelectorAll("#sim-kpis .kpi").length }; })()', returnByValue: true })).result.value;
      if (r.svgs !== 2 || r.empty > 0 || r.kpis !== 4) throw new Error(`Sim ${sid} failed: ${JSON.stringify(r)}`);
    }
    for (const t of ['sims', 'atlas', 'parity', 'workspace']) {
      await send('Runtime.evaluate', { expression: `document.getElementById('t-${t}').click()`, returnByValue: true });
      await sleep(80);
      const chk = (await send('Runtime.evaluate', { expression: '(() => { const cv = document.getElementById("mol3d-canvas"); const c = cv.getContext("2d").getImageData(0,0,cv.width,cv.height).data; const u = new Set(); for (let i=0;i<c.length;i+=240) u.add((c[i]>>4)+","+(c[i+1]>>4)+","+(c[i+2]>>4)); return { ov: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2, bins: u.size }; })()', returnByValue: true })).result.value;
      if (chk.ov || chk.bins < 3) throw new Error(`Tab ${t} failed: ${JSON.stringify(chk)}`);
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(60);
    if ((await send('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth > document.documentElement.clientWidth + 2', returnByValue: true })).result.value) throw new Error('Mobile overflow');
    await send('Runtime.evaluate', { expression: 'document.getElementById("btn-tour").click()', returnByValue: true });
    await sleep(250);
    const wsTxt = (await send('Runtime.evaluate', { expression: 'document.getElementById("ws-count").textContent', returnByValue: true })).result.value;
    if (!String(wsTxt).startsWith('1 packet') || errs.length) throw new Error(`Tour/errs: ${wsTxt} ${JSON.stringify(errs)}`);
    console.log(`Chrome E2E PASSED | domComplete=${perf}ms | 8/8 sims & 4/4 tabs | MobileOverflow=false | Errors=0`);
    ws.close();
  } finally { try { proc.kill(); } catch {} srv.close(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }
}
run().catch(e => { console.error(e); process.exit(1); });
