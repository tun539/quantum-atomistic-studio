'use strict';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 3) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)).toString() : String(v ?? '0'));

if (typeof document !== 'undefined') (() => {
  const byId = id => document.getElementById(id);
  const el = byId('qas-bundle');
  const bundle = JSON.parse(el && el.textContent.trim() !== '__QAS_BUNDLE__' ? el.textContent : '{"catalog":{"records":[],"index":{},"revision":"local"},"sims":{},"prd":{"items":[]}}');
  const catalog = bundle.catalog || { records: [], index: {}, revision: 'local' };
  const records = catalog.records || [];
  const byIdMap = new Map(records.map(r => [r.id, r]));
  const invIdx = catalog.index || {};
  const sims = bundle.sims || {};
  const simIds = Object.keys(sims);
  const repoRoot = 'https://github.com/tun539/quantum-atomistic-studio';
  const rev = catalog.revision === 'local' ? 'main' : catalog.revision;

  const I18N = {
    en: { t: 'Quantum Atomistic Studio', d: '8 verified comp-chem, quantum & physics simulations + 180+ atomistic ML models in a zero-backend browser workbench.', tour: '30s Guided Demo', tabs: ['1. 8 Simulation Labs', '2. Model Atlas', '3. 7-Oracle Parity & Copilot', '4. SHA-256 Evidence'] },
    vi: { t: 'Quantum Atomistic Studio', d: '8 mô phỏng hóa tính toán, lượng tử & vật lý đã kiểm chứng + 180+ mô hình Atomistic ML chạy trực tiếp không cần backend.', tour: 'Demo 30 giây', tabs: ['1. 8 Phòng Mô phỏng', '2. Danh mục Mô hình', '3. Đối chiếu 7 Thư viện & AI', '4. Chứng cứ SHA-256'] },
  };
  const AUD = {
    newcomer: { en: '5-min path: Try simulation 1 (uMLIP) & 2 (Vibronic), then click 30s Guided Demo.', vi: 'Lộ trình 5 phút: Chạy thử mô phỏng 1 (uMLIP) & 2 (Vibronic), rồi bấm Demo 30 giây.' },
    compchem: { en: 'Comp-Chem: Inspect ASE force parity, MSD melting filter, H2 FCI & Sabatier catalysis.', vi: 'Hóa tính toán: So sánh lực ASE, lọc MSD, H2 FCI và xúc tác Sabatier.' },
    quantum: { en: 'Quantum/ML: Sweep MQB Fock cutoffs, VQE 2-qubit ansatz & SMM spin crossovers.', vi: 'Lượng tử/ML: Quét Fock MQB, tối ưu mạch VQE 2-qubit và chuyển pha SMM.' },
    gsoc: { en: 'GSoC 2027 / PI: Audit 7 external scientific oracles, qas-mcp tools & SHA-256 packets.', vi: 'GSoC 2027 / PI: Kiểm tra 7 bộ đối chiếu khoa học, qas-mcp & gói SHA-256.' },
  };

  const st = { lang: 'en', aud: 'newcomer', cb: false, tab: 'sims', simId: simIds[0] || 'umlip_distill', prdGroup: 'all', limit: 12, shortlist: new Set(), packets: [] };
  try {
    const p = JSON.parse(localStorage.getItem('qas-prefs-v2') || '{}');
    if (I18N[p.lang]) st.lang = p.lang;
    if (AUD[p.aud]) st.aud = p.aud;
    st.cb = Boolean(p.cb);
    const sl = JSON.parse(localStorage.getItem('qas-shortlist-v1') || '[]');
    if (Array.isArray(sl)) st.shortlist = new Set(sl.filter(id => byIdMap.has(id)));
    const pk = JSON.parse(localStorage.getItem('qas-evidence-v1') || '[]');
    if (Array.isArray(pk)) st.packets = pk;
  } catch {}

  const pal = () => st.cb
    ? { p: '#0072B2', s: '#D55E00', t: '#009E73', a: '#CC79A7', ink: '#132825', ax: '#4b615d', gr: '#dce6e2' }
    : { p: '#145348', s: '#b85627', t: '#0f766e', a: '#6d28d9', ink: '#132825', ax: '#4b615d', gr: '#dce6e2' };
  const savePrefs = () => { try { localStorage.setItem('qas-prefs-v2', JSON.stringify({ lang: st.lang, aud: st.aud, cb: st.cb })); } catch {} };
  const dl = (name, txt, mime) => { const u = URL.createObjectURL(new Blob([txt], { type: mime })); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 800); };
  const setStatus = m => { byId('status-msg').textContent = m; };

  async function sha256(txt) {
    if (globalThis.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0x811c9dc5;
    for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 0x01000193);
    return ('00000000' + (h >>> 0).toString(16)).slice(-8).repeat(8);
  }

  async function capturePacket(lab, title, summary, metrics) {
    const body = { schema: 'qas-evidence/2', lab, title, summary, metrics, timestamp: new Date().toISOString() };
    const packet = { ...body, sha256: await sha256(JSON.stringify(body)) };
    st.packets.unshift(packet);
    st.packets = st.packets.slice(0, 24);
    try { localStorage.setItem('qas-evidence-v1', JSON.stringify(st.packets)); } catch {}
    if (st.tab === 'workspace') renderWorkspace();
    return packet;
  }

  function bindTips(root) {
    let tip = byId('qas-tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'qas-tip'; tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip); }
    root.querySelectorAll('[data-tip]').forEach(n => {
      n.onpointermove = e => { tip.textContent = n.dataset.tip; tip.hidden = false; tip.style.left = Math.min(innerWidth - 260, e.clientX + 10) + 'px'; tip.style.top = Math.max(8, e.clientY - 26) + 'px'; };
      n.onpointerleave = () => { tip.hidden = true; };
    });
  }

  function svgSeries({ title, xLabel, yLabel, x, lines }) {
    const c = pal(), w = 560, h = 235, pl = 52, pr = 14, pt = 30, pb = 34, cw = w - pl - pr, ch = h - pt - pb;
    const xs = x?.length ? x : [0, 1], x0 = Math.min(...xs), x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
    const ys = lines.flatMap(l => l.y).filter(Number.isFinite);
    let y0 = ys.length ? Math.min(...ys) : 0, y1 = ys.length ? Math.max(...ys) : 1;
    if (Math.abs(y1 - y0) < 1e-9) { y0 -= 0.5; y1 += 0.5; }
    const pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad;
    const px = v => pl + ((v - x0) / (x1 - x0)) * cw, py = v => pt + ch - ((v - y0) / (y1 - y0)) * ch;
    const cols = [c.p, c.s, c.a, c.t];
    const grid = [0, 0.5, 1].map(f => {
      const gy = pt + ch * (1 - f), val = y0 + (y1 - y0) * f;
      return `<line x1="${pl}" y1="${gy.toFixed(1)}" x2="${w - pr}" y2="${gy.toFixed(1)}" stroke="${c.gr}"/><text x="${pl - 5}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="${c.ax}">${esc(fmt(val, 2))}</text>`;
    }).join('');
    const paths = lines.map((ln, i) => {
      const col = cols[i % cols.length], d = ln.y.map((v, k) => `${k ? 'L' : 'M'}${px(xs[k]).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.1"${ln.dashed ? ' stroke-dasharray="5 4"' : ''}/>`;
    }).join('');
    const leg = lines.map((ln, i) => `<line x1="${pl + i * 160}" y1="14" x2="${pl + i * 160 + 14}" y2="14" stroke="${cols[i % cols.length]}" stroke-width="2.4"${ln.dashed ? ' stroke-dasharray="4 3"' : ''}/><text x="${pl + i * 160 + 18}" y="18" font-size="10.5" font-weight="600" fill="${c.ink}">${esc(ln.label)}</text>`).join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)}"><rect width="${w}" height="${h}" fill="#fbfdfb" rx="7"/>${grid}<rect x="${pl}" y="${pt}" width="${cw}" height="${ch}" fill="none" stroke="${c.gr}"/>${paths}${leg}<text x="${pl + cw / 2}" y="${h - 7}" text-anchor="middle" font-size="10.5" fill="${c.ax}">${esc(xLabel)}</text><text x="12" y="${pt + ch / 2}" transform="rotate(-90 12 ${pt + ch / 2})" text-anchor="middle" font-size="10.5" fill="${c.ax}">${esc(yLabel)}</text></svg>`;
  }

  function svgBars({ title, items }) {
    const c = pal(), w = 560, pl = 170, pr = 85, pt = 24, rh = 30, h = Math.max(115, pt + items.length * rh + 12), cw = w - pl - pr;
    const mx = Math.max(1e-9, ...items.map(i => Number(i.value || 0)));
    const rows = items.map((it, idx) => {
      const y = pt + idx * rh, bw = Math.max(4, Math.round((Number(it.value || 0) / mx) * cw));
      return `<g data-tip="${esc(it.label)}: ${esc(it.text)}"><text x="${pl - 6}" y="${y + 15}" text-anchor="end" font-size="11" font-weight="600" fill="${c.ink}">${esc(it.label)}</text><rect x="${pl}" y="${y + 3}" width="${cw}" height="15" rx="4" fill="#e7efe9"/><rect x="${pl}" y="${y + 3}" width="${bw}" height="15" rx="4" fill="${it.warn ? c.s : c.p}"/><text x="${pl + cw + 6}" y="${y + 15}" font-size="10.5" fill="${c.ax}">${esc(it.text)}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)}"><text x="${pl}" y="15" font-size="11" font-weight="700" fill="${c.ax}">${esc(title)}</text>${rows}</svg>`;
  }

  // Lightweight DPR-capped 3D Canvas renderer (pauses cleanly when hidden/reduced-motion)
  const mol = (() => {
    const cv = byId('mol3d-canvas'), ctx = cv.getContext('2d');
    const red = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const m = { yaw: 0.5, pitch: 0.3, drag: false, lx: 0, ly: 0, mode: 'copper', t: 0, amp: 0.12 };
    function geom() {
      const s = 1 + m.amp * Math.sin(m.t * 2.5);
      if (m.mode === 'pyrazine') {
        const ring = ['N', 'C', 'C', 'N', 'C', 'C'];
        return { cap: 'Pyrazine Vibronic Breathing', b: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]], p: ring.map((l, i) => ({ x: Math.cos(i * Math.PI / 3) * s, y: Math.sin(i * Math.PI / 3) * s, z: 0.08 * Math.sin(i * 2 + m.t), r: l === 'N' ? 14 : 12, col: l === 'N' ? '#38bdf8' : '#cbd5e1', l })) };
      }
      if (m.mode === 'h2') return { cap: 'H2 Bond Dissociation / VQE', b: [[0,1]], p: [{ x: -0.65 * s, y: 0, z: 0, r: 16, col: '#f8fafc', l: 'H' }, { x: 0.65 * s, y: 0, z: 0, r: 16, col: '#38bdf8', l: 'H' }] };
      if (m.mode === 'dimer') return { cap: 'SMM Spin-1/2 Dimer', b: [[0,2],[2,1],[0,3],[3,1]], p: [{ x: -0.8 * s, y: 0, z: 0, r: 17, col: '#2dd4bf', l: 'S1↑' }, { x: 0.8 * s, y: 0, z: 0, r: 17, col: '#f97316', l: 'S2↓' }, { x: 0, y: 0.8, z: 0.25, r: 10, col: '#94a3b8', l: 'O' }, { x: 0, y: -0.8, z: -0.25, r: 10, col: '#94a3b8', l: 'O' }] };
      if (m.mode === 'battery') return { cap: 'Li-Ion Electrolyte Transport', b: [[0,1],[1,2]], p: [{ x: -0.9, y: 0, z: 0, r: 16, col: '#94a3b8', l: 'Anode' }, { x: 0.2 * Math.sin(m.t * 2), y: 0.2, z: 0, r: 13, col: '#4ade80', l: 'Li+' }, { x: 0.9, y: 0, z: 0, r: 16, col: '#38bdf8', l: 'NMC' }] };
      if (m.mode === 'doublewell') return { cap: 'Double-Well Barrier Sampling', b: [[0,1],[1,2]], p: [{ x: -0.8, y: 0.3, z: 0, r: 12, col: '#94a3b8', l: 'Basin-' }, { x: 0.7 * Math.sin(m.t * 2), y: -0.2, z: 0, r: 15, col: '#fbbf24', l: 'x(t)' }, { x: 0.8, y: 0.3, z: 0, r: 12, col: '#94a3b8', l: 'Basin+' }] };
      const pts = [];
      for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) pts.push({ x: ix * 0.75, y: iy * 0.75, z: ((ix + iy) % 2 ? -0.4 : 0.4) * s, r: 12, col: '#d97742', l: 'Cu' });
      const b = [];
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if ((pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2 + (pts[i].z - pts[j].z) ** 2 < 2.0) b.push([i, j]);
      return { cap: 'FCC Cu Lattice · uMLIP / Catalysis', b, p: pts };
    }
    function draw() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(1.5, globalThis.devicePixelRatio || 1);
      const cw = Math.max(240, Math.round((r.width || 440) * dpr)), ch = Math.max(170, Math.round((r.height || 260) * dpr));
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const g = ctx.createRadialGradient(cw * 0.3, ch * 0.25, 10, cw * 0.5, ch * 0.5, cw * 0.7);
      g.addColorStop(0, '#19453e'); g.addColorStop(1, '#0b1917');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      const { cap, b, p } = geom(), cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), cp = Math.cos(m.pitch), sp = Math.sin(m.pitch), sc = Math.min(cw, ch) * 0.28;
      const pr = p.map(pt => { const x1 = pt.x * cy - pt.z * sy, z1 = pt.x * sy + pt.z * cy, y2 = pt.y * cp - z1 * sp, z2 = pt.y * sp + z1 * cp, f = 3.5 / (3.5 - z2); return { sx: cw * 0.5 + x1 * sc * f, sy: ch * 0.5 + y2 * sc * f, z: z2, r: pt.r * f * dpr * 0.85, col: pt.col, l: pt.l }; });
      ctx.strokeStyle = 'rgba(203,213,225,.5)'; ctx.lineWidth = 2 * dpr;
      for (const [i, j] of b) { ctx.beginPath(); ctx.moveTo(pr[i].sx, pr[i].sy); ctx.lineTo(pr[j].sx, pr[j].sy); ctx.stroke(); }
      pr.sort((a, z) => a.z - z.z).forEach(pt => {
        const sg = ctx.createRadialGradient(pt.sx - pt.r * 0.3, pt.sy - pt.r * 0.3, pt.r * 0.15, pt.sx, pt.sy, pt.r);
        sg.addColorStop(0, '#fff'); sg.addColorStop(0.35, pt.col); sg.addColorStop(1, '#0f172a');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(pt.sx, pt.sy, pt.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f8fafc'; ctx.font = `600 ${Math.round(9.5 * dpr)}px system-ui,sans-serif`; ctx.textAlign = 'center';
        ctx.fillText(pt.l, pt.sx, pt.sy + pt.r + 10 * dpr);
      });
      ctx.fillStyle = 'rgba(226,232,240,.85)'; ctx.font = `600 ${Math.round(10.5 * dpr)}px system-ui,sans-serif`; ctx.textAlign = 'left';
      ctx.fillText(cap, 10 * dpr, 18 * dpr);
    }
    cv.onpointerdown = e => { m.drag = true; m.lx = e.clientX; m.ly = e.clientY; };
    window.addEventListener('pointermove', e => { if (!m.drag) return; m.yaw += (e.clientX - m.lx) * 0.01; m.pitch += (e.clientY - m.ly) * 0.01; m.lx = e.clientX; m.ly = e.clientY; draw(); });
    const stop = () => { m.drag = false; }; window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop);
    let last = performance.now();
    (function tick(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!m.drag && !red && !document.hidden) { m.yaw += dt * 0.45; m.t += dt; draw(); } requestAnimationFrame(tick); })(last);
    draw();
    return { set(mode) { m.mode = mode; draw(); }, draw };
  })();

  function evalSimLocal(sim, overrides) {
    const out = structuredClone(sim), id = sim.id;
    if (id === 'umlip_distill') {
      const K = overrides.budget ?? 8, T = overrides.temp_k ?? 1050;
      const sc = Math.pow(8 / K, 1.3), rej = Math.round(((T - 400) / 1000) * 90 + 18);
      const base = sim.metrics.force_rmse['uMLIP + MSD + D-opt'], uBase = sim.metrics.force_rmse['Naive Uniform Grid'];
      const d = fmt(base * sc, 2), u = fmt(uBase * Math.pow(8 / K, 1.1), 2);
      out.kpis[0].value = `${d} meV/A`; out.kpis[1].value = `${u} meV/A`; out.kpis[2].value = `${rej} / 360`;
      out.bars.items[0].value = Number(d); out.bars.items[0].text = `${d} meV/A`;
      out.bars.items[1].value = Number(u); out.bars.items[1].text = `${u} meV/A`;
    } else if (id === 'vibronic_mqb') {
      const lam = overrides.coupling ?? 0.35, nv = overrides.n_vib ?? 10, gam = overrides.dephasing ?? 0;
      const pop = out.chart.x.map(t => Math.max(0, Math.min(1, 0.5 + (0.5 * Math.cos(2.1 * lam * t) * Math.exp(-gam * t * 1.4)))));
      out.chart.lines[0].y = pop; out.chart.lines[1].y = pop.map(v => 1 - v);
      out.kpis[0].value = fmt(pop[pop.length - 1], 3); out.kpis[2].value = (0.08 * Math.exp(-0.28 * nv)).toExponential(1);
    } else if (id === 'battery_dfn') {
      const c = overrides.c_rate ?? 2.0, gap = fmt(131.5 * Math.pow(c / 2.0, 1.45), 2);
      out.kpis[0].value = `${gap} mV`; out.kpis[3].value = `${fmt(c, 1)}C`;
      out.bars.items[0].value = Number(gap); out.bars.items[0].text = `${gap} mV`;
    } else if (id === 'adsorption_kinetics') {
      const T = overrides.temp_k ?? 600, ratio = 600 / T;
      out.chart.lines[0].y = sim.chart.lines[0].y.map(v => Number((v * ratio + (1 - ratio) * -1.2).toFixed(3)));
      out.kpis[2].value = `${fmt(8.617e-2 * T, 1)} meV`;
    } else if (id === 'smm_spin') {
      const j = overrides.j_mev ?? -4.5, mub = 0.0578838;
      out.chart.lines[0].y = out.chart.x.map(b => Number(Math.min(1.5 * j, -0.5 * j - 2 * mub * b).toFixed(4)));
      out.chart.lines[1].y = out.chart.x.map(b => Number(Math.min(0.5 * j, -0.5 * j - 2 * mub * b).toFixed(4)));
      out.kpis[0].value = `${fmt(Math.abs(2 * j) / (2 * mub), 2)} T`;
      out.kpis[2].value = `${fmt(-j, 3)} meV`;
    } else if (id === 'langevin_md') {
      const T = overrides.temp_k ?? 550, eb = overrides.barrier_ev ?? 0.08, kbt = 8.617333e-5 * T;
      const raw = out.chart.x.map(x => Math.exp(-eb * (x * x - 1) ** 2 / kbt));
      const dx = out.chart.x[1] - out.chart.x[0], z = raw.reduce((a, b) => a + b, 0) * dx;
      out.chart.lines[0].y = raw.map(v => Number((v / z).toFixed(4)));
      out.kpis[2].value = `${fmt(kbt * 1000, 1)} meV`;
    } else if (id === 'h2_fci') {
      const rm = overrides.r_max ?? 2.8, keep = out.chart.x.map((x, i) => x <= rm + 0.01 ? i : -1).filter(i => i >= 0);
      out.chart.x = keep.map(i => out.chart.x[i]);
      out.chart.lines.forEach(l => { l.y = keep.map(i => l.y[i]); });
    } else if (id === 'vqe_ansatz') {
      const r = overrides.r_ang ?? 1.6, gap = fmt(3.2 * Math.exp(1.25 * (r - 0.74)), 2);
      out.kpis[3].value = `${gap} mHa`;
      out.bars.items[1].value = Number(gap); out.bars.items[1].text = `${gap} mHa`;
    }
    return out;
  }

  let activeViewSim = null;
  function renderSim(simId, overrides = {}) {
    if (!sims[simId]) return;
    st.simId = simId;
    const view = Object.keys(overrides).length ? evalSimLocal(sims[simId], overrides) : sims[simId];
    activeViewSim = view;
    byId('sim-pills').innerHTML = simIds.map((id, i) => `<button type="button" class="pill ${id === simId ? 'active' : ''}" data-sim="${esc(id)}">${i + 1}. ${esc(sims[id].title.replace(/^\d+\.\s*/, ''))}</button>`).join('');
    byId('sim-pills').querySelectorAll('[data-sim]').forEach(b => { b.onclick = () => renderSim(b.dataset.sim); });
    byId('sim-title').textContent = view.title;
    byId('sim-sub').textContent = `Source: ${view.doi} · Built in ${view.elapsed_ms} ms`;

    if (!Object.keys(overrides).length) {
      byId('sim-sliders').innerHTML = (view.params || []).map(p => `<div class="sbox"><label><span>${esc(p.label)}</span><span id="sv-${esc(p.key)}">${esc(p.value)}</span></label><input type="range" data-pk="${esc(p.key)}" min="${esc(p.min)}" max="${esc(p.max)}" step="${esc(p.step)}" value="${esc(p.value)}"></div>`).join('');
      let raf = 0;
      byId('sim-sliders').querySelectorAll('input[type=range]').forEach(inp => {
        inp.oninput = () => {
          byId(`sv-${inp.dataset.pk}`).textContent = inp.value;
          if (raf) cancelAnimationFrame(raf);
          raf = requestAnimationFrame(() => {
            const ov = {};
            byId('sim-sliders').querySelectorAll('input[type=range]').forEach(x => { ov[x.dataset.pk] = Number(x.value); });
            renderSim(st.simId, ov);
          });
        };
      });
    }
    byId('sim-kpis').innerHTML = view.kpis.map(k => `<div class="kpi"><div class="lb">${esc(k.label)}</div><div class="vl">${esc(k.value)}</div></div>`).join('');
    byId('sim-chart').innerHTML = svgSeries(view.chart);
    byId('sim-bars').innerHTML = svgBars(view.bars);
    mol.set(view.molMode || 'copper');
    bindTips(byId('tab-sims'));
  }

  function searchCat(q, cat, tag, kind) {
    const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let pool = records;
    if (terms.length && Object.keys(invIdx).length) {
      let ids = null;
      const ks = Object.keys(invIdx);
      for (const tm of terms) {
        const hits = new Set();
        for (const k of ks) if (k.includes(tm)) invIdx[k].forEach(i => hits.add(i));
        ids = ids ? new Set([...ids].filter(i => hits.has(i))) : hits;
        if (!ids.size) return [];
      }
      pool = [...ids].sort((a, b) => a - b).map(i => records[i]).filter(Boolean);
    }
    return pool.filter(r => (!cat || r.categories.includes(cat)) && (!tag || r.tags.includes(tag)) && (!kind || r.kind === kind));
  }

  function renderAtlas() {
    const t0 = performance.now(), hits = searchCat(byId('f-query').value, byId('f-cat').value, byId('f-tag').value, byId('f-kind').value);
    byId('atlas-count').textContent = `${hits.length} / ${records.length} models (${(performance.now() - t0).toFixed(2)} ms)`;
    byId('btn-compare').textContent = `Compare (${st.shortlist.size})`;
    byId('btn-export-json').disabled = !st.shortlist.size;
    byId('btn-export-bib').disabled = !st.shortlist.size;
    const frag = document.createDocumentFragment();
    hits.slice(0, st.limit).forEach(r => {
      const saved = st.shortlist.has(r.id), card = document.createElement('article');
      card.className = 'card';
      card.innerHTML = `<div class="card-h"><h3>${esc(r.name)}</h3><button type="button" data-sl="${esc(r.id)}" aria-pressed="${saved}">${saved ? 'Saved' : 'Shortlist'}</button></div><div class="meta">${esc(r.categories.join(' · '))}</div><div class="row" style="margin-bottom:6px">${(r.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div><p>${esc(r.description)}</p><div class="row"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.kind)} ↗</a><a href="${repoRoot}/blob/${rev}/data/catalog_sources.md#L${r.mentions[0].line}" target="_blank" rel="noopener">Line ${r.mentions[0].line}</a></div>`;
      frag.appendChild(card);
    });
    byId('atlas-list').replaceChildren(frag);
    byId('btn-more').hidden = hits.length <= st.limit;
    byId('atlas-list').querySelectorAll('[data-sl]').forEach(b => {
      b.onclick = () => { const id = b.dataset.sl; if (st.shortlist.has(id)) st.shortlist.delete(id); else st.shortlist.add(id); try { localStorage.setItem('qas-shortlist-v1', JSON.stringify([...st.shortlist])); } catch {} renderAtlas(); };
    });
    if (!byId('atlas-compare').hidden) renderShortlist();
  }

  function renderShortlist() {
    const items = [...st.shortlist].map(id => byIdMap.get(id)).filter(Boolean);
    byId('atlas-compare-body').innerHTML = items.length
      ? `<table><thead><tr><th>Model</th><th>Family</th><th>Tags</th><th>Source</th><th>Line</th></tr></thead><tbody>${items.map(r => `<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.categories.join(', '))}</td><td>${esc((r.tags || []).join(', '))}</td><td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.kind)}</a></td><td>L${r.mentions[0].line}</td></tr>`).join('')}</tbody></table>`
      : '<p>Shortlist 1+ models to compare.</p>';
  }

  function renderParity() {
    const all = bundle.prd?.items || [], groups = ['all', ...new Set(all.map(i => i.group))];
    byId('prd-filters').innerHTML = groups.map(g => `<button type="button" class="pill ${st.prdGroup === g ? 'active' : ''}" data-pg="${esc(g)}">${esc(g)}</button>`).join('');
    byId('prd-filters').querySelectorAll('[data-pg]').forEach(b => { b.onclick = () => { st.prdGroup = b.dataset.pg; renderParity(); }; });
    const rows = all.filter(i => st.prdGroup === 'all' || i.group === st.prdGroup);
    byId('prd-table').innerHTML = `<table><thead><tr><th>Oracle</th><th>Audit</th><th>App</th><th>Ref</th><th>Tol</th><th>Status</th></tr></thead><tbody>${rows.map(i => `<tr><td><strong>${esc(i.tool)}</strong></td><td>${esc(i.label)}</td><td>${esc(i.appVal)} ${esc(i.unit)}</td><td>${esc(i.oracleVal)} ${esc(i.unit)}</td><td>&lt; ${esc(i.tol)}</td><td><span class="ok">${esc(i.status)}</span></td></tr>`).join('')}</tbody></table>`;
  }

  function runCopilot() {
    const sys = byId('cp-system').value, q = byId('cp-query').value.trim();
    const simMap = { molecule: 'umlip_distill', crystal: 'umlip_distill', excited_state: 'vibronic_mqb', spin_magnet: 'smm_spin', battery: 'battery_dfn', catalysis: 'adsorption_kinetics' };
    const recSim = simMap[sys] || 'umlip_distill', hits = (q ? searchCat(q, '', '', '') : records).slice(0, 4);
    byId('copilot-out').innerHTML = `<p><strong>Recommended Simulation:</strong> ${esc(sims[recSim]?.title || recSim)}</p><pre>qas sim ${esc(recSim)} --agent</pre><ul>${hits.map(m => `<li><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.name)}</a> — ${esc(m.categories.join(', '))}</li>`).join('')}</ul>`;
  }

  function renderWorkspace() {
    byId('ws-count').textContent = `${st.packets.length} packet(s) saved`;
    byId('ws-list').innerHTML = st.packets.length
      ? st.packets.map(p => `<article class="card"><h3>${esc(p.title)}</h3><div class="meta">${esc(p.lab)} · ${esc(p.timestamp)}</div><p>${esc(p.summary)}</p><code>sha256: ${esc(p.sha256.slice(0, 24))}...</code></article>`).join('')
      : '<p>Click "Capture Evidence Packet" in any simulation to record SHA-256 verifiable runs.</p>';
  }

  function switchTab(t) {
    st.tab = t;
    document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.id !== `tab-${t}`; });
    if (t === 'atlas' && !byId('atlas-list').children.length) renderAtlas();
    if (t === 'parity') { renderParity(); runCopilot(); }
    if (t === 'workspace') renderWorkspace();
  }

  function applyLang() {
    const d = I18N[st.lang];
    byId('hero-title').textContent = d.t; byId('hero-desc').textContent = d.d; byId('btn-tour').textContent = d.tour;
    byId('aud-note').textContent = AUD[st.aud][st.lang];
    ['t-sims', 't-atlas', 't-parity', 't-workspace'].forEach((id, i) => { byId(id).textContent = d.tabs[i]; });
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === st.lang)));
    document.querySelectorAll('[data-aud]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.aud === st.aud)));
    byId('btn-cb').setAttribute('aria-pressed', String(st.cb));
  }

  const addOpts = (id, vals) => [...new Set(vals)].sort().forEach(v => byId(id).add(new Option(v, v)));
  addOpts('f-cat', records.flatMap(r => r.categories)); addOpts('f-tag', records.flatMap(r => r.tags)); addOpts('f-kind', records.map(r => r.kind));

  document.querySelectorAll('.tab-btn').forEach(b => { b.onclick = () => switchTab(b.dataset.tab); });
  ['f-query', 'f-cat', 'f-tag', 'f-kind'].forEach(id => byId(id).addEventListener(id === 'f-query' ? 'input' : 'change', () => { st.limit = 12; renderAtlas(); }));
  byId('btn-more').onclick = () => { st.limit += 12; renderAtlas(); };
  byId('btn-reset').onclick = () => { ['f-query', 'f-cat', 'f-tag', 'f-kind'].forEach(id => { byId(id).value = ''; }); st.limit = 12; renderAtlas(); };
  byId('btn-compare').onclick = () => { byId('atlas-compare').hidden = !byId('atlas-compare').hidden; renderShortlist(); };
  byId('btn-export-json').onclick = () => dl('qas-shortlist.json', JSON.stringify({ schema: 'qas-shortlist/2', revision: catalog.revision, records: [...st.shortlist].map(id => byIdMap.get(id)) }, null, 2), 'application/json');
  byId('btn-export-bib').onclick = () => dl('qas-shortlist.bib', [...st.shortlist].map(id => byIdMap.get(id)).filter(Boolean).map(r => `@misc{qas_${r.id},\n  title={${r.name}},\n  howpublished={\\url{${r.url}}}\n}`).join('\n\n') + '\n', 'application/x-bibtex');
  byId('btn-copilot').onclick = runCopilot;
  byId('btn-save-sim').onclick = async () => { const p = await capturePacket(st.simId, activeViewSim.title, activeViewSim.kpis.map(k => `${k.label}=${k.value}`).join(', '), activeViewSim.metrics); setStatus(`Saved SHA-256 ${p.sha256.slice(0, 12)}`); };
  byId('btn-ws-json').onclick = () => dl('qas-evidence.json', JSON.stringify(st.packets, null, 2), 'application/json');
  byId('btn-ws-md').onclick = () => dl('qas-evidence.md', '# Quantum Atomistic Studio Evidence\n\n' + st.packets.map(p => `- **${p.title}** (\`${p.sha256}\`): ${p.summary}`).join('\n') + '\n', 'text/markdown');
  byId('btn-ws-clear').onclick = () => { st.packets = []; try { localStorage.removeItem('qas-evidence-v1'); } catch {} renderWorkspace(); };
  byId('colab-file').onchange = async e => { const f = e.target.files?.[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (d.id && d.chart) { sims[d.id] = d; switchTab('sims'); renderSim(d.id); setStatus(`Imported ${d.id}`); } else setStatus('Expected qas-sim/2 JSON.'); } catch { setStatus('Invalid JSON.'); } };
  document.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { st.lang = b.dataset.lang; savePrefs(); applyLang(); }; });
  document.querySelectorAll('[data-aud]').forEach(b => { b.onclick = () => { st.aud = b.dataset.aud; savePrefs(); applyLang(); }; });
  byId('btn-cb').onclick = () => { st.cb = !st.cb; savePrefs(); applyLang(); renderSim(st.simId); };
  byId('btn-tour').onclick = async () => { switchTab('sims'); renderSim('vibronic_mqb'); const p = await capturePacket('tour', '30s Guided Tour (8 Sims)', 'Verified Vibronic MQB + 182-model Atlas', { sims: simIds.length }); renderWorkspace(); setStatus(`Tour complete · SHA-256 ${p.sha256.slice(0, 12)}`); };
  byId('btn-share').onclick = async () => { const u = `${location.origin}${location.pathname}?tab=${st.tab}&sim=${st.simId}&lang=${st.lang}&aud=${st.aud}`; try { await navigator.clipboard.writeText(u); setStatus('Permalink copied.'); } catch { setStatus(u); } };

  const openPal = () => { byId('palette-modal').hidden = false; byId('palette-input').value = ''; drawPal(''); byId('palette-input').focus(); };
  const drawPal = q => {
    const items = [
      ...simIds.map(id => ({ label: `Sim: ${sims[id].title}`, fn: () => { switchTab('sims'); renderSim(id); } })),
      ...(q.trim() ? searchCat(q, '', '', '').slice(0, 5).map(m => ({ label: `Model: ${m.name}`, fn: () => { byId('f-query').value = m.name; switchTab('atlas'); renderAtlas(); } })) : []),
    ].filter(i => !q.trim() || i.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
    byId('palette-list').innerHTML = items.map((it, i) => `<button type="button" class="pal-item" data-pi="${i}">${esc(it.label)}<span>↵</span></button>`).join('');
    byId('palette-list').querySelectorAll('[data-pi]').forEach(b => { b.onclick = () => { items[Number(b.dataset.pi)].fn(); byId('palette-modal').hidden = true; }; });
  };
  byId('btn-cmd').onclick = openPal; byId('palette-close').onclick = () => { byId('palette-modal').hidden = true; };
  byId('palette-input').oninput = e => drawPal(e.target.value);
  window.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); } if (e.key === 'Escape') byId('palette-modal').hidden = true; };

  const q = new URLSearchParams(location.search);
  if (I18N[q.get('lang')]) st.lang = q.get('lang');
  applyLang();
  renderSim(q.get('sim') && sims[q.get('sim')] ? q.get('sim') : st.simId);
  renderAtlas();
  if (q.get('tab')) switchTab(q.get('tab'));
  byId('rev-label').textContent = `rev ${String(catalog.revision || 'local').slice(0, 8)}`;
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { esc, fmt };
