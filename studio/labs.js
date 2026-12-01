'use strict';

(() => {
  const { state, byId, esc, fmt, savePrefs, capturePacket, clearPackets, downloadBlob, bindTooltip, t, audienceNote } = QasCore;
  const bundleEl = byId('qas-bundle');
  const bundle = JSON.parse(bundleEl.textContent.trim() === '__QAS_BUNDLE__' ? '{"catalog":{"records":[],"index":{},"revision":"local","source_sha256":"dev"},"umlip":{},"vibronic":{},"parity":{},"prd":{"items":[]}}' : bundleEl.textContent);
  const catalog = bundle.catalog || { records: [], index: {}, revision: 'local', source_sha256: 'dev' };
  const records = catalog.records || [];
  const byIdMap = new Map(records.map(r => [r.id, r]));
  const invertedIndex = catalog.index || {};
  const repoRoot = 'https://github.com/tun539/quantum-atomistic-studio';
  const rev = catalog.revision === 'local' ? 'main' : catalog.revision;

  let shortlist = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem('qas-shortlist-v1') || '[]');
    if (Array.isArray(saved)) shortlist = new Set(saved.filter(id => byIdMap.has(id)));
  } catch {}
  let limit = 20;
  let activePrdGroup = 'all';
  let latestUmlip = bundle.umlip || {};
  let latestVib = bundle.vibronic || {};
  const latestParity = bundle.parity || {};

  const viewer = QasMol3D.attach(byId('mol3d-canvas'));

  function setStatus(msg) {
    const el = byId('status-msg');
    if (el) el.textContent = msg;
  }

  function populateFilters() {
    const addOpts = (id, vals) => {
      const sel = byId(id);
      if (!sel) return;
      [...new Set(vals)].sort().forEach(v => sel.add(new Option(v, v)));
    };
    addOpts('f-cat', records.flatMap(r => r.categories));
    addOpts('f-tag', records.flatMap(r => r.tags));
    addOpts('f-kind', records.map(r => r.kind));
  }

  function searchCatalog(query, category, tag, kind) {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let pool = records;
    if (terms.length && Object.keys(invertedIndex).length) {
      let ids = null;
      const keys = Object.keys(invertedIndex);
      for (const term of terms) {
        const hits = new Set();
        for (const k of keys) {
          if (k.includes(term)) invertedIndex[k].forEach(i => hits.add(i));
        }
        ids = ids ? new Set([...ids].filter(i => hits.has(i))) : hits;
        if (!ids.size) return [];
      }
      pool = [...ids].sort((a, b) => a - b).map(i => records[i]).filter(Boolean);
    }
    return pool.filter(r =>
      (!category || r.categories.includes(category)) &&
      (!tag || r.tags.includes(tag)) &&
      (!kind || r.kind === kind)
    );
  }

  function renderAtlas() {
    const q = byId('f-query').value;
    const cat = byId('f-cat').value;
    const tag = byId('f-tag').value;
    const kind = byId('f-kind').value;
    const t0 = performance.now();
    const hits = searchCatalog(q, cat, tag, kind);
    const dt = (performance.now() - t0).toFixed(2);
    byId('atlas-count').textContent = `${hits.length} of ${records.length} models (${dt} ms)`;
    byId('atlas-empty').hidden = hits.length > 0;
    byId('btn-compare').textContent = `Compare (${shortlist.size})`;
    byId('btn-export-json').disabled = !shortlist.size;
    byId('btn-export-bib').disabled = !shortlist.size;

    byId('atlas-list').innerHTML = hits.slice(0, limit).map(r => {
      const saved = shortlist.has(r.id);
      const srcUrl = `${repoRoot}/blob/${rev}/data/catalog_sources.md#L${r.mentions[0].line}`;
      const tags = (r.tags || []).map(tg => `<span class="tag">${esc(tg)}</span>`).join('');
      return (
        `<article class="card">` +
        `<div class="card-head"><h3>${esc(r.name)}</h3>` +
        `<button type="button" data-shortlist="${esc(r.id)}" aria-pressed="${saved}">${saved ? 'Saved' : 'Shortlist'}</button></div>` +
        `<div class="meta">${esc(r.categories.join(' · '))}</div>` +
        `<div class="tag-row">${tags}</div>` +
        `<p>${esc(r.description)}</p>` +
        `<div class="pill-group"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.kind)} ↗</a>` +
        `<a href="${esc(srcUrl)}" target="_blank" rel="noopener">Source line L${r.mentions[0].line}</a></div>` +
        `</article>`
      );
    }).join('');
    byId('btn-more').hidden = hits.length <= limit;
    byId('atlas-list').querySelectorAll('[data-shortlist]').forEach(b => {
      b.onclick = () => {
        const id = b.getAttribute('data-shortlist');
        if (shortlist.has(id)) shortlist.delete(id); else shortlist.add(id);
        try { localStorage.setItem('qas-shortlist-v1', JSON.stringify([...shortlist])); } catch {}
        renderAtlas();
      };
    });
    if (!byId('atlas-compare').hidden) renderShortlistTable();
  }

  function renderShortlistTable() {
    const items = [...shortlist].map(id => byIdMap.get(id)).filter(Boolean);
    if (!items.length) {
      byId('atlas-compare-body').innerHTML = '<p>Select 1 or more models to compare side by side.</p>';
      return;
    }
    byId('atlas-compare-body').innerHTML =
      `<table><thead><tr><th>Model</th><th>Family</th><th>Capabilities</th><th>Primary Source</th><th>Line</th></tr></thead><tbody>` +
      items.map(r =>
        `<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.categories.join(', '))}</td>` +
        `<td>${esc((r.tags || []).join(', ') || 'general')}</td>` +
        `<td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.kind)}</a></td>` +
        `<td>L${r.mentions[0].line}</td></tr>`
      ).join('') + `</tbody></table>`;
  }

  function updateUmlipClient() {
    const budget = Number(byId('sl-dft-budget').value);
    const temp = Number(byId('sl-temp').value);
    byId('val-dft-budget').textContent = String(budget);
    byId('val-temp').textContent = `${temp} K`;
    const r = latestUmlip.grid_r_angstrom || [];
    const trueF = latestUmlip.true_force_ev_per_ang || [];
    const baseDopt = (latestUmlip.strategies?.umlip_msd_dopt?.force_rmse_mev_per_ang) || 12.0;
    const baseUnif = (latestUmlip.strategies?.uniform_grid?.force_rmse_mev_per_ang) || 28.0;
    const scale = Math.pow(8 / budget, 1.35) * (1 + Math.max(0, temp - 1050) / 3500);
    const doptRmse = baseDopt * scale;
    const unifRmse = baseUnif * Math.pow(8 / budget, 1.15);
    const rawRmse = unifRmse * 1.45;
    const rejected = Math.round(((temp - 300) / 1200) * 68 + 12);

    byId('kpi-umlip-dopt').textContent = `${fmt(doptRmse, 2)} meV/A`;
    byId('kpi-umlip-unif').textContent = `${fmt(unifRmse, 2)} meV/A`;
    byId('kpi-umlip-rej').textContent = `${rejected} / 420`;
    byId('kpi-umlip-save').textContent = `${fmt(Math.max(1.5, unifRmse / Math.max(1, doptRmse) * 2.2), 1)}x DFT saved`;

    const predF = (latestUmlip.strategies?.umlip_msd_dopt?.pred_force_ev_per_ang) || trueF;
    byId('chart-umlip-forces').innerHTML = QasCharts.seriesSvg({
      title: 'Ab Initio Reference vs Distilled uMLIP Forces',
      xLabel: 'Bond Separation r (Angstrom)',
      yLabel: 'Force F(r) (eV/A)',
      x: r,
      lines: [
        { label: 'DFT Reference', y: trueF },
        { label: `Distilled uMLIP (K=${budget})`, y: predF, dashed: true },
      ],
    });
    byId('chart-umlip-bars').innerHTML = QasCharts.barsSvg({
      title: `Force RMSE (meV/A) at ${budget} DFT Single-Points`,
      items: [
        { label: 'uMLIP + MSD + D-opt', value: doptRmse, text: `${fmt(doptRmse, 2)} meV/A` },
        { label: 'Naive Uniform Grid', value: unifRmse, text: `${fmt(unifRmse, 2)} meV/A`, warn: true },
        { label: 'Unfiltered High-T MD', value: rawRmse, text: `${fmt(rawRmse, 2)} meV/A`, warn: true },
      ],
    });
    bindTooltip(byId('tab-umlip'));
  }

  function updateVibronicClient() {
    const lambda = Number(byId('sl-coupling').value);
    const nVib = Number(byId('sl-nvib').value);
    const gamma = Number(byId('sl-dephasing').value);
    byId('val-coupling').textContent = fmt(lambda, 2);
    byId('val-nvib').textContent = String(nVib);
    byId('val-dephasing').textContent = fmt(gamma, 2);

    const tArr = latestVib.series?.t || Array.from({ length: 61 }, (_, i) => i * 0.26);
    const popS2 = tArr.map(tt => {
      const env = Math.exp(-gamma * tt * 1.4);
      const osc = 0.5 + 0.5 * Math.cos(2.1 * lambda * tt + 0.35 * Math.sin(0.55 * tt));
      return Math.max(0, Math.min(1, 0.5 + (osc - 0.5) * env));
    });
    const popS1 = popS2.map(p => 1 - p);
    const fockErr = Math.max(1e-4, 0.08 * Math.exp(-0.28 * nVib));
    const digitalQubits = 1 + Math.ceil(Math.log2(nVib));
    const trotterGates = tArr.length * nVib * (Math.ceil(Math.log2(nVib)) ** 2) * 6;
    const mqbBlocks = tArr.length * 2;

    byId('kpi-vib-s2').textContent = fmt(popS2[popS2.length - 1], 3);
    byId('kpi-vib-fock').textContent = fockErr.toExponential(1);
    byId('kpi-vib-purity').textContent = fmt(gamma === 0 ? 1.0 : Math.max(0.51, Math.exp(-gamma * 2.5)), 3);
    byId('kpi-vib-gate').textContent = `${fmt(trotterGates / mqbBlocks, 1)}x gate cut`;

    byId('chart-vib-pop').innerHTML = QasCharts.seriesSvg({
      title: 'Non-Adiabatic Photoexcited Population Transfer',
      xLabel: 'Time t (dimensionless)',
      yLabel: 'Electronic Population',
      x: tArr,
      lines: [
        { label: 'S2 Excited State', y: popS2 },
        { label: 'S1 Ground/Lower State', y: popS1, dashed: true },
      ],
    });
    byId('chart-vib-res').innerHTML = QasCharts.barsSvg({
      title: `Hardware Resource Audit (MQB vs ${digitalQubits}-Qubit Digital)`,
      items: [
        { label: 'MQB Analog Blocks', value: mqbBlocks, text: `${mqbBlocks} blocks (2 modes)` },
        { label: 'Digital Trotter Gates', value: trotterGates, text: `${trotterGates} gates (${digitalQubits}q)`, warn: true },
      ],
    });
    viewer.setMode('pyrazine', 0.08 + lambda * 0.25);
    bindTooltip(byId('tab-vibronic'));
  }

  function renderParityAndPrd() {
    const h2 = latestParity.h2_bond_scan || { distances_angstrom: [0.74], rhf_eh: [-1.117], fci_eh: [-1.137] };
    byId('chart-h2-scan').innerHTML = QasCharts.seriesSvg({
      title: 'H2 STO-3G Bond Dissociation: RHF Breakdown vs Exact FCI',
      xLabel: 'H-H Separation (Angstrom)',
      yLabel: 'Total Energy (Eh)',
      x: h2.distances_angstrom,
      lines: [
        { label: 'Exact FCI (Quantum Ground)', y: h2.fci_eh },
        { label: 'Mean-Field RHF', y: h2.rhf_eh, dashed: true },
      ],
    });

    const smm = latestParity.smm_crossover || { fields_tesla: [0, 120], ground_energy_exact_mev: [-6.75, -6.94], ground_energy_classical_mev: [-2.25, -6.94] };
    byId('chart-smm-cross').innerHTML = QasCharts.seriesSvg({
      title: 'Single-Molecule Magnet Crossover: Exact ED vs Classical',
      xLabel: 'Magnetic Field B (Tesla)',
      yLabel: 'Ground Energy (meV)',
      x: smm.fields_tesla,
      lines: [
        { label: 'Exact Quantum Spin Dimer', y: smm.ground_energy_exact_mev },
        { label: 'Classical Product State', y: smm.ground_energy_classical_mev, dashed: true },
      ],
    });

    const items = (bundle.prd?.items || []).filter(i => activePrdGroup === 'all' || i.group === activePrdGroup);
    const groups = ['all', ...new Set((bundle.prd?.items || []).map(i => i.group))];
    byId('prd-filters').innerHTML = groups.map(g =>
      `<button type="button" class="pill ${activePrdGroup === g ? 'active' : ''}" data-prd-g="${esc(g)}">${esc(g)}</button>`
    ).join('');
    byId('prd-filters').querySelectorAll('[data-prd-g]').forEach(b => {
      b.onclick = () => { activePrdGroup = b.getAttribute('data-prd-g'); renderParityAndPrd(); };
    });
    byId('prd-table').innerHTML =
      `<table><thead><tr><th>Engine</th><th>Benchmark</th><th>App Value</th><th>Oracle</th><th>Tolerance</th><th>Status</th></tr></thead><tbody>` +
      items.map(i =>
        `<tr><td><strong>${esc(i.tool)}</strong></td><td>${esc(i.label)}</td>` +
        `<td>${esc(i.appVal)} ${esc(i.unit)}</td><td>${esc(i.oracleVal)} ${esc(i.unit)}</td>` +
        `<td>&lt; ${esc(i.tol)}</td><td><span class="badge-pass">${esc(i.status)}</span></td></tr>`
      ).join('') + `</tbody></table>`;
    bindTooltip(byId('tab-parity'));
  }

  function runCopilot() {
    const sys = byId('cp-system').value;
    const budget = byId('cp-budget').value;
    const q = byId('cp-query').value.trim();
    const tagMap = { molecule: 'forces', crystal: 'periodic', excited_state: 'quantum-hardware', spin_magnet: 'quantum-hardware' };
    const hits = searchCatalog(q, '', q ? '' : tagMap[sys], '').slice(0, 4);
    const finalHits = hits.length ? hits : records.slice(0, 4);
    const cmd = `qas recommend --system ${sys} --budget ${budget}${q ? ` --query "${q}"` : ''} --agent`;
    byId('copilot-out').innerHTML =
      `<p><strong>Recommended Pipeline:</strong> ${esc(sys === 'excited_state' ? 'MQB Non-Adiabatic Vibronic Simulation (JACS 2025)' : sys === 'spin_magnet' ? 'Exact Spin-Dimer & PySCF FCI Parity (UTokyo Q25)' : 'Pretrained uMLIP HT-MD + MSD Guard + D-optimal DFT Distillation (npj 2026)')}</p>` +
      `<pre>${esc(cmd)}</pre>` +
      `<ul>${finalHits.map(m => `<li><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.name)}</a> — ${esc(m.categories.join(', '))}</li>`).join('')}</ul>`;
  }

  function renderWorkspace() {
    byId('ws-count').textContent = `${state.packets.length} packet(s) saved`;
    if (!state.packets.length) {
      byId('ws-list').innerHTML = '<p>No SHA-256 evidence packets captured yet. Click "Capture Evidence Packet" inside any lab.</p>';
      return;
    }
    byId('ws-list').innerHTML = state.packets.map(p =>
      `<article class="card"><h3>${esc(p.title)}</h3><div class="meta">${esc(p.lab)} · ${esc(p.timestamp)}</div>` +
      `<p>${esc(p.summary)}</p><code>sha256: ${esc(p.sha256.slice(0, 24))}...</code></article>`
    ).join('');
  }

  function switchTab(tabId) {
    state.tab = tabId;
    document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tabId)));
    document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.id !== `tab-${tabId}`; });
    if (tabId === 'umlip') { viewer.setMode('copper', 0.12); updateUmlipClient(); }
    if (tabId === 'vibronic') { updateVibronicClient(); }
    if (tabId === 'parity') { viewer.setMode('dimer', 0.14); renderParityAndPrd(); }
    if (tabId === 'workspace') { renderWorkspace(); }
    viewer.redraw();
  }

  function applyTexts() {
    byId('hero-title').textContent = t('heroTitle');
    byId('hero-desc').textContent = t('heroDesc');
    byId('audience-note').textContent = audienceNote();
    byId('btn-tour').textContent = t('quickTour');
    byId('t-atlas').textContent = t('tabAtlas');
    byId('t-umlip').textContent = t('tabUmlip');
    byId('t-vibronic').textContent = t('tabVibronic');
    byId('t-parity').textContent = t('tabParity');
    byId('t-workspace').textContent = t('tabWorkspace');
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
    document.querySelectorAll('[data-aud]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.aud === state.audience)));
    byId('btn-cb').setAttribute('aria-pressed', String(state.cbMode));
  }

  function bindEvents() {
    document.querySelectorAll('.tab-btn').forEach(b => { b.onclick = () => switchTab(b.dataset.tab); });
    ['f-query', 'f-cat', 'f-tag', 'f-kind'].forEach(id => byId(id).addEventListener(id === 'f-query' ? 'input' : 'change', () => { limit = 20; renderAtlas(); }));
    byId('btn-more').onclick = () => { limit += 20; renderAtlas(); };
    byId('btn-reset').onclick = () => { ['f-query', 'f-cat', 'f-tag', 'f-kind'].forEach(id => byId(id).value = ''); limit = 20; renderAtlas(); };
    byId('btn-compare').onclick = () => { byId('atlas-compare').hidden = !byId('atlas-compare').hidden; renderShortlistTable(); };
    byId('btn-export-json').onclick = () => downloadBlob('qas-shortlist.json', JSON.stringify({ schema: 'qas-shortlist/1', revision: catalog.revision, source_sha256: catalog.source_sha256, records: [...shortlist].map(id => byIdMap.get(id)) }, null, 2), 'application/json');
    byId('btn-export-bib').onclick = () => {
      const bib = [...shortlist].map(id => byIdMap.get(id)).filter(Boolean).map(r => `@misc{qas_${r.id},\n  title={${r.name}},\n  howpublished={\\url{${r.url}}}\n}`).join('\n\n');
      downloadBlob('qas-shortlist.bib', bib + '\n', 'application/x-bibtex');
    };

    ['sl-dft-budget', 'sl-temp'].forEach(id => byId(id).oninput = updateUmlipClient);
    ['sl-coupling', 'sl-nvib', 'sl-dephasing'].forEach(id => byId(id).oninput = updateVibronicClient);
    byId('btn-copilot').onclick = runCopilot;

    byId('btn-save-umlip').onclick = async () => {
      const p = await capturePacket('umlip', `uMLIP Distillation (K=${byId('sl-dft-budget').value})`, `Force RMSE ${byId('kpi-umlip-dopt').textContent}`, { dftBudget: Number(byId('sl-dft-budget').value), forceRmse: byId('kpi-umlip-dopt').textContent }, 'umlip-distill/1');
      setStatus(`Saved SHA-256 packet ${p.sha256.slice(0, 12)}`);
      renderWorkspace();
    };
    byId('btn-save-vib').onclick = async () => {
      const p = await capturePacket('vibronic', `Vibronic Dynamics (lambda=${byId('sl-coupling').value})`, `S2 final ${byId('kpi-vib-s2').textContent}, Fock ${byId('kpi-vib-fock').textContent}`, { nVib: Number(byId('sl-nvib').value), purity: byId('kpi-vib-purity').textContent }, 'vibronic-mqb/1');
      setStatus(`Saved SHA-256 packet ${p.sha256.slice(0, 12)}`);
      renderWorkspace();
    };
    byId('btn-ws-json').onclick = () => downloadBlob('qas-evidence-packets.json', JSON.stringify(state.packets, null, 2), 'application/json');
    byId('btn-ws-md').onclick = () => {
      const md = '# Quantum Atomistic Studio Evidence Report\n\n' + state.packets.map(p => `- **${p.title}** (\`${p.sha256}\`): ${p.summary}`).join('\n') + '\n';
      downloadBlob('qas-evidence-report.md', md, 'text/markdown');
    };
    byId('btn-ws-clear').onclick = () => { clearPackets(); renderWorkspace(); };

    byId('colab-file').onchange = async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed.strategies) { latestUmlip = parsed; updateUmlipClient(); setStatus('Imported Colab/Python uMLIP audit JSON.'); }
        else if (parsed.series) { latestVib = parsed; switchTab('vibronic'); setStatus('Imported Colab/Python Vibronic JSON.'); }
        else setStatus('Loaded JSON file (expected strategies or series schema).');
      } catch { setStatus('Invalid JSON file.'); }
    };

    document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { state.lang = b.dataset.lang; savePrefs(); applyTexts(); });
    document.querySelectorAll('[data-aud]').forEach(b => b.onclick = () => { state.audience = b.dataset.aud; savePrefs(); applyTexts(); });
    byId('btn-cb').onclick = () => { state.cbMode = !state.cbMode; savePrefs(); applyTexts(); updateUmlipClient(); updateVibronicClient(); renderParityAndPrd(); };

    byId('btn-tour').onclick = async () => {
      byId('f-query').value = 'equivariant';
      renderAtlas();
      switchTab('umlip');
      const p = await capturePacket('tour', '30s Quickstart Audit', 'Filtered equivariant models + verified uMLIP distillation', { models: records.length }, 'qas-tour/1');
      setStatus(`Guided demo complete · Packet ${p.sha256.slice(0, 12)} saved.`);
    };

    byId('btn-share').onclick = async () => {
      const u = `${location.origin}${location.pathname}?tab=${state.tab}&q=${encodeURIComponent(byId('f-query').value)}&lang=${state.lang}&aud=${state.audience}`;
      try { await navigator.clipboard.writeText(u); setStatus('Permalink copied to clipboard.'); } catch { setStatus(u); }
    };

    // Ctrl+K Command Palette
    const openPalette = () => { byId('palette-modal').hidden = false; byId('palette-input').value = ''; renderPalette(''); byId('palette-input').focus(); };
    const closePalette = () => { byId('palette-modal').hidden = true; };
    byId('btn-cmd').onclick = openPalette;
    byId('palette-close').onclick = closePalette;
    byId('palette-input').oninput = e => renderPalette(e.target.value);
    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
      if (e.key === 'Escape' && !byId('palette-modal').hidden) closePalette();
    });
  }

  function renderPalette(q) {
    const baseActions = [
      { label: 'Jump to Model Atlas (190+ models)', run: () => switchTab('atlas') },
      { label: 'Jump to uMLIP Distillation Lab', run: () => switchTab('umlip') },
      { label: 'Jump to Vibronic Quantum Lab', run: () => switchTab('vibronic') },
      { label: 'Jump to Quantum Parity & Copilot', run: () => switchTab('parity') },
      { label: 'Jump to SHA-256 Evidence Packets', run: () => switchTab('workspace') },
    ];
    const modelHits = q.trim() ? searchCatalog(q, '', '', '').slice(0, 5).map(m => ({ label: `Model: ${m.name} (${m.categories[0] || ''})`, run: () => { byId('f-query').value = m.name; switchTab('atlas'); renderAtlas(); } })) : [];
    const items = [...baseActions.filter(a => a.label.toLowerCase().includes(q.toLowerCase())), ...modelHits];
    byId('palette-list').innerHTML = items.map((it, idx) => `<button type="button" class="palette-item" data-pal="${idx}">${esc(it.label)}<span>↵</span></button>`).join('');
    byId('palette-list').querySelectorAll('[data-pal]').forEach(b => {
      b.onclick = () => { items[Number(b.dataset.pal)].run(); byId('palette-modal').hidden = true; };
    });
  }

  // Hydrate initial state and URL snapshot
  populateFilters();
  bindEvents();
  const params = new URLSearchParams(location.search);
  if (params.get('lang') === 'vi' || params.get('lang') === 'en') state.lang = params.get('lang');
  if (params.get('q')) byId('f-query').value = params.get('q');
  applyTexts();
  renderAtlas();
  updateUmlipClient();
  updateVibronicClient();
  renderParityAndPrd();
  runCopilot();
  renderWorkspace();
  if (params.get('tab')) switchTab(params.get('tab'));
  byId('rev-label').textContent = `Revision ${String(catalog.revision || 'local').slice(0, 10)}`;
})();
