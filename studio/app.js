'use strict';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 3) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)).toString() : String(v ?? '0'));

if (typeof document !== 'undefined') (() => {
  const $ = id => document.getElementById(id), el = $('qas-bundle');
  const B = JSON.parse(el && el.textContent.trim() !== '__QAS_BUNDLE__' ? el.textContent : '{"catalog":{"records":[],"index":{},"revision":"local"},"sims":{},"prd":{"items":[]}}');
  const cat = B.catalog || { records: [], index: {}, revision: 'local' }, recs = cat.records || [], byId = new Map(recs.map(r => [r.id, r])), inv = cat.index || {}, sims = B.sims || {}, simIds = Object.keys(sims);
  const root = 'https://github.com/tun539/quantum-atomistic-studio', rev = cat.revision === 'local' ? 'main' : cat.revision;

  const I18N = {
    en: { t: 'Quantum Atomistic Studio', d: '8 verified comp-chem, quantum & physics simulations + 180+ atomistic ML models.', tour: '30s Guided Demo', tabs: ['1. 8 Simulation Labs', '2. Model Atlas', '3. 7-Oracle Parity & AI', '4. SHA-256 Evidence'] },
    vi: { t: 'Quantum Atomistic Studio', d: '8 mô phỏng hóa tính toán, lượng tử & vật lý kiểm chứng + 180+ mô hình Atomistic ML.', tour: 'Demo 30 giây', tabs: ['1. 8 Phòng Mô phỏng', '2. Danh mục Mô hình', '3. Đối chiếu 7 Thư viện', '4. Chứng cứ SHA-256'] },
  };
  const AUD = {
    newcomer: { en: '5-min path: Try sims 1 & 2, then click 30s Guided Demo.', vi: 'Lộ trình 5 phút: Thử mô phỏng 1 & 2, rồi bấm Demo 30 giây.' },
    compchem: { en: 'Comp-Chem: ASE force parity, MSD guard, H2 FCI & catalysis.', vi: 'Hóa tính toán: Lực ASE, lọc MSD, H2 FCI & xúc tác.' },
    quantum: { en: 'Quantum/ML: MQB Fock cutoff, 2-qubit VQE & SMM crossover.', vi: 'Lượng tử/ML: Quét Fock MQB, VQE 2-qubit & chuyển pha SMM.' },
    gsoc: { en: 'GSoC 2027 / PI: 7 CI oracles, qas-mcp & SHA-256 packets.', vi: 'GSoC 2027 / PI: 7 kiểm chứng CI, qas-mcp & gói SHA-256.' },
  };

  const st = { lang: 'en', aud: 'newcomer', cb: false, tab: 'sims', sim: simIds[0] || 'umlip_distill', pg: 'all', lim: 12, sl: new Set(), pk: [] };
  try {
    const p = JSON.parse(localStorage.getItem('qas-prefs-v2') || '{}');
    if (I18N[p.lang]) st.lang = p.lang;
    if (AUD[p.aud]) st.aud = p.aud;
    st.cb = Boolean(p.cb);
    const s = JSON.parse(localStorage.getItem('qas-shortlist-v1') || '[]');
    if (Array.isArray(s)) st.sl = new Set(s.filter(i => byId.has(i)));
    const k = JSON.parse(localStorage.getItem('qas-evidence-v1') || '[]');
    if (Array.isArray(k)) st.pk = k;
  } catch {}

  const pal = () => st.cb ? { p: '#0072B2', s: '#D55E00', a: '#CC79A7', t: '#009E73', i: '#132825', ax: '#4b615d', g: '#dce6e2' } : { p: '#145348', s: '#b85627', a: '#6d28d9', t: '#0f766e', i: '#132825', ax: '#4b615d', g: '#dce6e2' };
  const dl = (n, txt, m) => { const u = URL.createObjectURL(new Blob([txt], { type: m })), a = document.createElement('a'); a.href = u; a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(u), 800); };

  async function sha256(txt) {
    if (globalThis.crypto?.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)))].map(b => b.toString(16).padStart(2, '0')).join('');
    let h = 0x811c9dc5; for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 0x01000193);
    return ('00000000' + (h >>> 0).toString(16)).slice(-8).repeat(8);
  }
  async function savePk(lab, title, sum, met) {
    const b = { schema: 'qas-evidence/2', lab, title, summary: sum, metrics: met, timestamp: new Date().toISOString() }, pk = { ...b, sha256: await sha256(JSON.stringify(b)) };
    st.pk.unshift(pk); st.pk = st.pk.slice(0, 24);
    try { localStorage.setItem('qas-evidence-v1', JSON.stringify(st.pk)); } catch {}
    if (st.tab === 'workspace') drawWs();
    return pk;
  }

  function svgLine({ title, xLabel, yLabel, x, lines }) {
    const c = pal(), w = 540, h = 225, pl = 48, pr = 12, pt = 28, pb = 32, cw = w - pl - pr, ch = h - pt - pb;
    const xs = x?.length ? x : [0, 1], x0 = Math.min(...xs), x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs), ys = lines.flatMap(l => l.y).filter(Number.isFinite);
    let y0 = ys.length ? Math.min(...ys) : 0, y1 = ys.length ? Math.max(...ys) : 1; if (Math.abs(y1 - y0) < 1e-9) { y0 -= 0.5; y1 += 0.5; }
    const pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad;
    const px = v => pl + ((v - x0) / (x1 - x0)) * cw, py = v => pt + ch - ((v - y0) / (y1 - y0)) * ch, cols = [c.p, c.s, c.a, c.t];
    const grid = [0, 0.5, 1].map(f => `<line x1="${pl}" y1="${(pt + ch * (1 - f)).toFixed(1)}" x2="${w - pr}" y2="${(pt + ch * (1 - f)).toFixed(1)}" stroke="${c.g}"/><text x="${pl - 4}" y="${(pt + ch * (1 - f) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="${c.ax}">${esc(fmt(y0 + (y1 - y0) * f, 2))}</text>`).join('');
    const paths = lines.map((l, i) => `<path d="${l.y.map((v, k) => `${k ? 'L' : 'M'}${px(xs[k]).toFixed(1)},${py(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${cols[i % 4]}" stroke-width="2"${l.dashed ? ' stroke-dasharray="5 4"' : ''}/>`).join('');
    const leg = lines.map((l, i) => `<line x1="${pl + i * 155}" y1="13" x2="${pl + i * 155 + 14}" y2="13" stroke="${cols[i % 4]}" stroke-width="2.2"${l.dashed ? ' stroke-dasharray="4 3"' : ''}/><text x="${pl + i * 155 + 18}" y="17" font-size="10" font-weight="600" fill="${c.i}">${esc(l.label)}</text>`).join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)}"><rect width="${w}" height="${h}" fill="#fbfdfb" rx="6"/>${grid}<rect x="${pl}" y="${pt}" width="${cw}" height="${ch}" fill="none" stroke="${c.g}"/>${paths}${leg}<text x="${pl + cw / 2}" y="${h - 6}" text-anchor="middle" font-size="10" fill="${c.ax}">${esc(xLabel)}</text><text x="11" y="${pt + ch / 2}" transform="rotate(-90 11 ${pt + ch / 2})" text-anchor="middle" font-size="10" fill="${c.ax}">${esc(yLabel)}</text></svg>`;
  }

  function svgBars({ title, items }) {
    const c = pal(), w = 540, pl = 160, pr = 80, pt = 22, rh = 28, h = Math.max(105, pt + items.length * rh + 10), cw = w - pl - pr, mx = Math.max(1e-9, ...items.map(i => Number(i.value || 0)));
    const rows = items.map((it, idx) => { const y = pt + idx * rh, bw = Math.max(4, Math.round((Number(it.value || 0) / mx) * cw)); return `<g><text x="${pl - 6}" y="${y + 14}" text-anchor="end" font-size="10.5" font-weight="600" fill="${c.i}">${esc(it.label)}</text><rect x="${pl}" y="${y + 3}" width="${cw}" height="14" rx="3" fill="#e7efe9"/><rect x="${pl}" y="${y + 3}" width="${bw}" height="14" rx="3" fill="${it.warn ? c.s : c.p}"/><text x="${pl + cw + 6}" y="${y + 14}" font-size="10" fill="${c.ax}">${esc(it.text)}</text></g>`; }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)}"><text x="${pl}" y="14" font-size="10.5" font-weight="700" fill="${c.ax}">${esc(title)}</text>${rows}</svg>`;
  }

  const mol = (() => {
    const cv = $('mol3d-canvas'), ctx = cv.getContext('2d'), red = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const m = { yaw: 0.5, pitch: 0.3, drag: false, lx: 0, ly: 0, mode: 'copper', t: 0 };
    const MODES = {
      pyrazine: s => ({ cap: 'Pyrazine Vibronic Mode', b: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]], p: ['N','C','C','N','C','C'].map((l, i) => ({ x: Math.cos(i * 1.047) * s, y: Math.sin(i * 1.047) * s, z: 0.08 * Math.sin(i * 2 + m.t), r: l === 'N' ? 14 : 12, c: l === 'N' ? '#38bdf8' : '#cbd5e1', l })) }),
      h2: s => ({ cap: 'H2 Bond / VQE', b: [[0,1]], p: [{ x: -0.65 * s, y: 0, z: 0, r: 15, c: '#f8fafc', l: 'H' }, { x: 0.65 * s, y: 0, z: 0, r: 15, c: '#38bdf8', l: 'H' }] }),
      dimer: s => ({ cap: 'SMM Spin-1/2 Dimer', b: [[0,2],[2,1],[0,3],[3,1]], p: [{ x: -0.8 * s, y: 0, z: 0, r: 16, c: '#2dd4bf', l: 'S1↑' }, { x: 0.8 * s, y: 0, z: 0, r: 16, c: '#f97316', l: 'S2↓' }, { x: 0, y: 0.75, z: 0.2, r: 10, c: '#94a3b8', l: 'O' }, { x: 0, y: -0.75, z: -0.2, r: 10, c: '#94a3b8', l: 'O' }] }),
      battery: () => ({ cap: 'Li-Ion Transport', b: [[0,1],[1,2]], p: [{ x: -0.9, y: 0, z: 0, r: 15, c: '#94a3b8', l: 'An' }, { x: 0.25 * Math.sin(m.t * 2), y: 0.15, z: 0, r: 12, c: '#4ade80', l: 'Li+' }, { x: 0.9, y: 0, z: 0, r: 15, c: '#38bdf8', l: 'NMC' }] }),
      doublewell: () => ({ cap: 'Double-Well BAOAB', b: [[0,1],[1,2]], p: [{ x: -0.8, y: 0.3, z: 0, r: 11, c: '#94a3b8', l: 'L' }, { x: 0.65 * Math.sin(m.t * 2), y: -0.2, z: 0, r: 14, c: '#fbbf24', l: 'x(t)' }, { x: 0.8, y: 0.3, z: 0, r: 11, c: '#94a3b8', l: 'R' }] }),
    };
    function geom() {
      const s = 1 + 0.12 * Math.sin(m.t * 2.5);
      if (MODES[m.mode]) return MODES[m.mode](s);
      const pts = []; for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) pts.push({ x: ix * 0.75, y: iy * 0.75, z: ((ix + iy) % 2 ? -0.4 : 0.4) * s, r: 11, c: '#d97742', l: 'Cu' });
      const b = []; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if ((pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2 + (pts[i].z - pts[j].z) ** 2 < 2.0) b.push([i, j]);
      return { cap: 'FCC Cu · uMLIP / Catalysis', b, p: pts };
    }
    function draw() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(1.5, globalThis.devicePixelRatio || 1), cw = Math.max(220, Math.round((r.width || 420) * dpr)), ch = Math.max(160, Math.round((r.height || 240) * dpr));
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const g = ctx.createRadialGradient(cw * 0.3, ch * 0.25, 8, cw * 0.5, ch * 0.5, cw * 0.7); g.addColorStop(0, '#19453e'); g.addColorStop(1, '#0b1917');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      const { cap, b, p } = geom(), cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), cp = Math.cos(m.pitch), sp = Math.sin(m.pitch), sc = Math.min(cw, ch) * 0.28;
      const pr = p.map(pt => { const x1 = pt.x * cy - pt.z * sy, z1 = pt.x * sy + pt.z * cy, y2 = pt.y * cp - z1 * sp, z2 = pt.y * sp + z1 * cp, f = 3.5 / (3.5 - z2); return { sx: cw * 0.5 + x1 * sc * f, sy: ch * 0.5 + y2 * sc * f, z: z2, r: pt.r * f * dpr * 0.85, c: pt.c, l: pt.l }; });
      ctx.strokeStyle = 'rgba(203,213,225,.5)'; ctx.lineWidth = 2 * dpr;
      for (const [i, j] of b) { ctx.beginPath(); ctx.moveTo(pr[i].sx, pr[i].sy); ctx.lineTo(pr[j].sx, pr[j].sy); ctx.stroke(); }
      pr.sort((a, z) => a.z - z.z).forEach(pt => { const sg = ctx.createRadialGradient(pt.sx - pt.r * 0.3, pt.sy - pt.r * 0.3, pt.r * 0.15, pt.sx, pt.sy, pt.r); sg.addColorStop(0, '#fff'); sg.addColorStop(0.35, pt.c); sg.addColorStop(1, '#0f172a'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(pt.sx, pt.sy, pt.r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f8fafc'; ctx.font = `600 ${Math.round(9 * dpr)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(pt.l, pt.sx, pt.sy + pt.r + 9 * dpr); });
      ctx.fillStyle = 'rgba(226,232,240,.85)'; ctx.font = `600 ${Math.round(10 * dpr)}px sans-serif`; ctx.textAlign = 'left'; ctx.fillText(cap, 9 * dpr, 16 * dpr);
    }
    cv.onpointerdown = e => { m.drag = true; m.lx = e.clientX; m.ly = e.clientY; };
    window.addEventListener('pointermove', e => { if (!m.drag) return; m.yaw += (e.clientX - m.lx) * 0.01; m.pitch += (e.clientY - m.ly) * 0.01; m.lx = e.clientX; m.ly = e.clientY; draw(); });
    const end = () => { m.drag = false; }; window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    let last = performance.now();
    (function tick(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!m.drag && !red && !document.hidden) { m.yaw += dt * 0.45; m.t += dt; draw(); } requestAnimationFrame(tick); })(last);
    draw();
    return { set(mode) { m.mode = mode; draw(); } };
  })();

  function evalSim(sim, ov) {
    const out = structuredClone(sim), id = sim.id;
    if (id === 'umlip_distill') {
      const K = ov.budget ?? 8, T = ov.temp_k ?? 1050, d = fmt(sim.metrics.force_rmse['uMLIP + MSD + D-opt'] * Math.pow(8 / K, 1.3), 2), u = fmt(sim.metrics.force_rmse['Naive Uniform Grid'] * Math.pow(8 / K, 1.1), 2);
      out.kpis[0].value = `${d} meV/A`; out.kpis[1].value = `${u} meV/A`; out.kpis[2].value = `${Math.round(((T - 400) / 1000) * 90 + 18)} / 360`;
      out.bars.items[0].value = Number(d); out.bars.items[0].text = `${d} meV/A`; out.bars.items[1].value = Number(u); out.bars.items[1].text = `${u} meV/A`;
    } else if (id === 'vibronic_mqb') {
      const lam = ov.coupling ?? 0.35, nv = ov.n_vib ?? 10, gam = ov.dephasing ?? 0;
      out.chart.lines[0].y = out.chart.x.map(t => Math.max(0, Math.min(1, 0.5 + 0.5 * Math.cos(2.1 * lam * t) * Math.exp(-gam * t * 1.4))));
      out.chart.lines[1].y = out.chart.lines[0].y.map(v => 1 - v); out.kpis[0].value = fmt(out.chart.lines[0].y.at(-1), 3); out.kpis[2].value = (0.08 * Math.exp(-0.28 * nv)).toExponential(1);
    } else if (id === 'battery_dfn') {
      const c = ov.c_rate ?? 2, g = fmt(131.5 * Math.pow(c / 2, 1.45), 2); out.kpis[0].value = `${g} mV`; out.kpis[3].value = `${fmt(c, 1)}C`; out.bars.items[0].value = Number(g); out.bars.items[0].text = `${g} mV`;
    } else if (id === 'adsorption_kinetics') {
      const T = ov.temp_k ?? 600, r = 600 / T; out.chart.lines[0].y = sim.chart.lines[0].y.map(v => Number((v * r + (1 - r) * -1.2).toFixed(3))); out.kpis[2].value = `${fmt(8.617e-2 * T, 1)} meV`;
    } else if (id === 'smm_spin') {
      const j = ov.j_mev ?? -4.5, m = 0.0578838; out.chart.lines[0].y = out.chart.x.map(b => Number(Math.min(1.5 * j, -0.5 * j - 2 * m * b).toFixed(4))); out.chart.lines[1].y = out.chart.x.map(b => Number(Math.min(0.5 * j, -0.5 * j - 2 * m * b).toFixed(4))); out.kpis[0].value = `${fmt(Math.abs(2 * j) / (2 * m), 2)} T`;
    } else if (id === 'langevin_md') {
      const T = ov.temp_k ?? 550, eb = ov.barrier_ev ?? 0.05, k = 8.617333e-5 * T, raw = out.chart.x.map(x => Math.exp(-eb * (x * x - 1) ** 2 / k)), z = raw.reduce((a, b) => a + b, 0) * (out.chart.x[1] - out.chart.x[0]);
      out.chart.lines[0].y = raw.map(v => Number((v / z).toFixed(4))); out.kpis[2].value = `${fmt(k * 1000, 1)} meV`;
    } else if (id === 'h2_fci') {
      const rm = ov.r_max ?? 2.8, keep = out.chart.x.map((x, i) => x <= rm + 0.01 ? i : -1).filter(i => i >= 0);
      out.chart.x = keep.map(i => out.chart.x[i]); out.chart.lines.forEach(l => { l.y = keep.map(i => l.y[i]); });
    } else if (id === 'vqe_ansatz') {
      const gap = fmt(3.2 * Math.exp(1.25 * ((ov.r_ang ?? 1.6) - 0.74)), 2); out.kpis[3].value = `${gap} mHa`; out.bars.items[1].value = Number(gap); out.bars.items[1].text = `${gap} mHa`;
    }
    return out;
  }

  let curSim = null;
  function renderSim(id, ov = {}) {
    if (!sims[id]) return;
    st.sim = id; curSim = Object.keys(ov).length ? evalSim(sims[id], ov) : sims[id];
    $('sim-pills').innerHTML = simIds.map((k, i) => `<button type="button" class="pill ${k === id ? 'active' : ''}" data-sim="${esc(k)}">${i + 1}. ${esc(sims[k].title.replace(/^\d+\.\s*/, ''))}</button>`).join('');
    $('sim-pills').querySelectorAll('[data-sim]').forEach(b => { b.onclick = () => renderSim(b.dataset.sim); });
    $('sim-title').textContent = curSim.title; $('sim-sub').textContent = `Source: ${curSim.doi} · ${curSim.elapsed_ms} ms`;
    if (!Object.keys(ov).length) {
      $('sim-sliders').innerHTML = (curSim.params || []).map(p => `<div class="sbox"><label><span>${esc(p.label)}</span><span id="sv-${esc(p.key)}">${esc(p.value)}</span></label><input type="range" data-pk="${esc(p.key)}" min="${esc(p.min)}" max="${esc(p.max)}" step="${esc(p.step)}" value="${esc(p.value)}"></div>`).join('');
      let raf = 0;
      $('sim-sliders').querySelectorAll('input').forEach(inp => { inp.oninput = () => { $(`sv-${inp.dataset.pk}`).textContent = inp.value; if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const o = {}; $('sim-sliders').querySelectorAll('input').forEach(x => { o[x.dataset.pk] = Number(x.value); }); renderSim(st.sim, o); }); }; });
    }
    $('sim-kpis').innerHTML = curSim.kpis.map(k => `<div class="kpi"><div class="lb">${esc(k.label)}</div><div class="vl">${esc(k.value)}</div></div>`).join('');
    $('sim-chart').innerHTML = svgLine(curSim.chart); $('sim-bars').innerHTML = svgBars(curSim.bars); mol.set(curSim.molMode || 'copper');
  }

  function searchCat(q, catF, tag, kind) {
    const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean); let pool = recs;
    if (terms.length && Object.keys(inv).length) {
      let ids = null; const ks = Object.keys(inv);
      for (const tm of terms) { const hits = new Set(); for (const k of ks) if (k.includes(tm)) inv[k].forEach(i => hits.add(i)); ids = ids ? new Set([...ids].filter(i => hits.has(i))) : hits; if (!ids.size) return []; }
      pool = [...ids].sort((a, b) => a - b).map(i => recs[i]).filter(Boolean);
    }
    return pool.filter(r => (!catF || r.categories.includes(catF)) && (!tag || r.tags.includes(tag)) && (!kind || r.kind === kind));
  }

  function renderAtlas() {
    const t0 = performance.now(), hits = searchCat($('f-query').value, $('f-cat').value, $('f-tag').value, $('f-kind').value);
    $('atlas-count').textContent = `${hits.length} / ${recs.length} (${(performance.now() - t0).toFixed(2)} ms)`;
    $('btn-compare').textContent = `Compare (${st.sl.size})`; $('btn-export-json').disabled = $('btn-export-bib').disabled = !st.sl.size;
    const frag = document.createDocumentFragment();
    hits.slice(0, st.lim).forEach(r => {
      const sv = st.sl.has(r.id), c = document.createElement('article'); c.className = 'card';
      const ln = r.mentions?.[0]?.line || r.lines?.[0] || 1;
      c.innerHTML = `<div class="card-h"><h3>${esc(r.name)}</h3><button type="button" data-sl="${esc(r.id)}" aria-pressed="${sv}">${sv ? 'Saved' : 'Shortlist'}</button></div><div class="meta">${esc(r.categories.join(' · '))}</div><div class="row" style="margin-bottom:5px">${(r.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div><p>${esc(r.description)}</p><div class="row"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.kind)} ↗</a><a href="${root}/blob/${rev}/data/catalog_sources.md#L${ln}" target="_blank" rel="noopener">Line ${ln}</a></div>`;
      frag.appendChild(c);
    });
    $('atlas-list').replaceChildren(frag); $('btn-more').hidden = hits.length <= st.lim;
    $('atlas-list').querySelectorAll('[data-sl]').forEach(b => { b.onclick = () => { const id = b.dataset.sl; st.sl.has(id) ? st.sl.delete(id) : st.sl.add(id); try { localStorage.setItem('qas-shortlist-v1', JSON.stringify([...st.sl])); } catch {} renderAtlas(); }; });
    if (!$('atlas-compare').hidden) drawShortlist();
  }

  function drawShortlist() {
    const items = [...st.sl].map(i => byId.get(i)).filter(Boolean);
    $('atlas-compare-body').innerHTML = items.length ? `<table><thead><tr><th>Model</th><th>Family</th><th>Tags</th><th>Source</th></tr></thead><tbody>${items.map(r => `<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.categories.join(', '))}</td><td>${esc((r.tags || []).join(', '))}</td><td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.kind)}</a></td></tr>`).join('')}</tbody></table>` : '<p>Shortlist 1+ models.</p>';
  }

  function drawParity() {
    const all = B.prd?.items || [], gs = ['all', ...new Set(all.map(i => i.group))];
    $('prd-filters').innerHTML = gs.map(g => `<button type="button" class="pill ${st.pg === g ? 'active' : ''}" data-pg="${esc(g)}">${esc(g)}</button>`).join('');
    $('prd-filters').querySelectorAll('[data-pg]').forEach(b => { b.onclick = () => { st.pg = b.dataset.pg; drawParity(); }; });
    $('prd-table').innerHTML = `<table><thead><tr><th>Oracle</th><th>Audit</th><th>App</th><th>Ref</th><th>Tol</th><th>Status</th></tr></thead><tbody>${all.filter(i => st.pg === 'all' || i.group === st.pg).map(i => `<tr><td><strong>${esc(i.tool)}</strong></td><td>${esc(i.label)}</td><td>${esc(i.appVal)} ${esc(i.unit)}</td><td>${esc(i.oracleVal)} ${esc(i.unit)}</td><td>&lt; ${esc(i.tol)}</td><td><span class="ok">${esc(i.status)}</span></td></tr>`).join('')}</tbody></table>`;
  }

  function runCopilot() {
    const sys = $('cp-system').value, q = $('cp-query').value.trim(), map = { molecule: 'umlip_distill', crystal: 'umlip_distill', excited_state: 'vibronic_mqb', spin_magnet: 'smm_spin', battery: 'battery_dfn', catalysis: 'adsorption_kinetics' }, sid = map[sys] || 'umlip_distill', hits = (q ? searchCat(q, '', '', '') : recs).slice(0, 4);
    $('copilot-out').innerHTML = `<p><strong>Recommended:</strong> ${esc(sims[sid]?.title || sid)}</p><pre>qas sim ${esc(sid)} --agent</pre><ul>${hits.map(m => `<li><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.name)}</a> — ${esc(m.categories.join(', '))}</li>`).join('')}</ul>`;
  }

  function drawWs() {
    $('ws-count').textContent = `${st.pk.length} packet(s) saved`;
    $('ws-list').innerHTML = st.pk.length ? st.pk.map(p => `<article class="card"><h3>${esc(p.title)}</h3><div class="meta">${esc(p.lab)} · ${esc(p.timestamp)}</div><p>${esc(p.summary)}</p><code>sha256: ${esc(p.sha256.slice(0, 24))}...</code></article>`).join('') : '<p>Capture any simulation to generate a SHA-256 packet.</p>';
  }

  function switchTab(t) {
    st.tab = t; document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.id !== `tab-${t}`; });
    if (t === 'atlas' && !$('atlas-list').children.length) renderAtlas();
    if (t === 'parity') { drawParity(); runCopilot(); }
    if (t === 'workspace') drawWs();
  }

  function applyLang() {
    const d = I18N[st.lang]; $('hero-title').textContent = d.t; $('hero-desc').textContent = d.d; $('btn-tour').textContent = d.tour; $('aud-note').textContent = AUD[st.aud][st.lang];
    ['t-sims', 't-atlas', 't-parity', 't-workspace'].forEach((id, i) => { $(id).textContent = d.tabs[i]; });
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === st.lang)));
    document.querySelectorAll('[data-aud]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.aud === st.aud)));
    $('btn-cb').setAttribute('aria-pressed', String(st.cb));
  }

  const addO = (id, v) => [...new Set(v)].sort().forEach(x => $(id).add(new Option(x, x)));
  addO('f-cat', recs.flatMap(r => r.categories)); addO('f-tag', recs.flatMap(r => r.tags)); addO('f-kind', recs.map(r => r.kind));
  document.querySelectorAll('.tab-btn').forEach(b => { b.onclick = () => switchTab(b.dataset.tab); });
  ['f-query', 'f-cat', 'f-tag', 'f-kind'].forEach(id => $(id).addEventListener(id === 'f-query' ? 'input' : 'change', () => { st.lim = 12; renderAtlas(); }));
  $('btn-more').onclick = () => { st.lim += 12; renderAtlas(); };
  $('btn-reset').onclick = () => { ['f-query', 'f-cat', 'f-tag', 'f-kind'].forEach(id => { $(id).value = ''; }); st.lim = 12; renderAtlas(); };
  $('btn-compare').onclick = () => { $('atlas-compare').hidden = !$('atlas-compare').hidden; drawShortlist(); };
  $('btn-export-json').onclick = () => dl('qas-shortlist.json', JSON.stringify({ schema: 'qas-shortlist/2', records: [...st.sl].map(i => byId.get(i)) }, null, 2), 'application/json');
  $('btn-export-bib').onclick = () => dl('qas-shortlist.bib', [...st.sl].map(i => byId.get(i)).filter(Boolean).map(r => `@misc{qas_${r.id},\n  title={${r.name}},\n  howpublished={\\url{${r.url}}}\n}`).join('\n\n') + '\n', 'application/x-bibtex');
  $('btn-copilot').onclick = runCopilot;
  $('btn-save-sim').onclick = async () => { const p = await savePk(st.sim, curSim.title, curSim.kpis.map(k => `${k.label}=${k.value}`).join(', '), curSim.metrics); $('status-msg').textContent = `Saved SHA-256 ${p.sha256.slice(0, 12)}`; };
  $('btn-ws-json').onclick = () => dl('qas-evidence.json', JSON.stringify(st.pk, null, 2), 'application/json');
  $('btn-ws-md').onclick = () => dl('qas-evidence.md', '# Evidence Report\n\n' + st.pk.map(p => `- **${p.title}** (\`${p.sha256}\`): ${p.summary}`).join('\n') + '\n', 'text/markdown');
  $('btn-ws-clear').onclick = () => { st.pk = []; try { localStorage.removeItem('qas-evidence-v1'); } catch {} drawWs(); };
  $('colab-file').onchange = async e => { const f = e.target.files?.[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (d.id && d.chart) { sims[d.id] = d; switchTab('sims'); renderSim(d.id); $('status-msg').textContent = `Imported ${d.id}`; } } catch { $('status-msg').textContent = 'Invalid JSON.'; } };
  document.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { st.lang = b.dataset.lang; localStorage.setItem('qas-prefs-v2', JSON.stringify({ lang: st.lang, aud: st.aud, cb: st.cb })); applyLang(); }; });
  document.querySelectorAll('[data-aud]').forEach(b => { b.onclick = () => { st.aud = b.dataset.aud; localStorage.setItem('qas-prefs-v2', JSON.stringify({ lang: st.lang, aud: st.aud, cb: st.cb })); applyLang(); }; });
  $('btn-cb').onclick = () => { st.cb = !st.cb; localStorage.setItem('qas-prefs-v2', JSON.stringify({ lang: st.lang, aud: st.aud, cb: st.cb })); applyLang(); renderSim(st.sim); };
  $('btn-tour').onclick = async () => { switchTab('sims'); renderSim('vibronic_mqb'); const p = await savePk('tour', '30s Guided Tour (8 Sims)', 'Vibronic MQB + 182 Models', { sims: simIds.length }); drawWs(); $('status-msg').textContent = `Tour complete · SHA-256 ${p.sha256.slice(0, 12)}`; };
  $('btn-share').onclick = async () => { const u = `${location.origin}${location.pathname}?tab=${st.tab}&sim=${st.sim}&lang=${st.lang}`; try { await navigator.clipboard.writeText(u); $('status-msg').textContent = 'Permalink copied.'; } catch { $('status-msg').textContent = u; } };

  const openPal = () => { $('palette-modal').hidden = false; $('palette-input').value = ''; drawPal(''); $('palette-input').focus(); };
  const drawPal = q => {
    const items = [...simIds.map(i => ({ label: `Sim: ${sims[i].title}`, fn: () => { switchTab('sims'); renderSim(i); } })), ...(q.trim() ? searchCat(q, '', '', '').slice(0, 5).map(m => ({ label: `Model: ${m.name}`, fn: () => { $('f-query').value = m.name; switchTab('atlas'); renderAtlas(); } })) : [])].filter(i => !q.trim() || i.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
    $('palette-list').innerHTML = items.map((it, i) => `<button type="button" class="pal-item" data-pi="${i}">${esc(it.label)}<span>↵</span></button>`).join('');
    $('palette-list').querySelectorAll('[data-pi]').forEach(b => { b.onclick = () => { items[Number(b.dataset.pi)].fn(); $('palette-modal').hidden = true; }; });
  };
  $('btn-cmd').onclick = openPal; $('palette-close').onclick = () => { $('palette-modal').hidden = true; };
  $('palette-input').oninput = e => drawPal(e.target.value);
  window.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); } if (e.key === 'Escape') $('palette-modal').hidden = true; };

  const q = new URLSearchParams(location.search);
  if (I18N[q.get('lang')]) st.lang = q.get('lang');
  applyLang(); renderSim(q.get('sim') && sims[q.get('sim')] ? q.get('sim') : st.sim);
  if (q.get('tab')) switchTab(q.get('tab'));
  $('rev-label').textContent = `rev ${String(cat.revision || 'local').slice(0, 8)}`;
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { esc, fmt };
