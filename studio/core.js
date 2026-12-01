'use strict';

const QasCore = (() => {
  const I18N = {
    en: {
      heroTitle: 'Quantum Atomistic Studio',
      heroDesc: 'Zero-backend drylab workbench unifying 190+ atomistic ML models, data-efficient uMLIP distillation, light-driven vibronic quantum dynamics, and ASE/PySCF/pymatgen/RDKit parity audits.',
      tabAtlas: '1. Model Atlas',
      tabUmlip: '2. uMLIP Distillation',
      tabVibronic: '3. Vibronic Quantum',
      tabParity: '4. Quantum Parity & Copilot',
      tabWorkspace: '5. Evidence Packets',
      quickTour: '30s Guided Demo',
      resetFilters: 'Reset',
      exportJson: 'Export JSON',
      exportMd: 'Export Markdown',
      exportBib: 'Export BibTeX',
    },
    vi: {
      heroTitle: 'Quantum Atomistic Studio',
      heroDesc: 'Nền tảng drylab chạy trực tiếp trên trình duyệt: tìm kiếm 190+ mô hình Atomistic ML, chưng cất uMLIP ít dữ liệu DFT, động học lượng tử vibronic kích thích quang học và kiểm chứng chéo ASE/PySCF/pymatgen/RDKit.',
      tabAtlas: '1. Danh mục Mô hình',
      tabUmlip: '2. Chưng cất uMLIP',
      tabVibronic: '3. Động học Vibronic',
      tabParity: '4. Đối chiếu & Copilot',
      tabWorkspace: '5. Gói Chứng cứ SHA-256',
      quickTour: 'Chạy Demo 30 giây',
      resetFilters: 'Đặt lại',
      exportJson: 'Xuất JSON',
      exportMd: 'Xuất Markdown',
      exportBib: 'Xuất BibTeX',
    },
  };

  const AUDIENCE_NOTES = {
    newcomer: {
      en: 'Newcomer path (5 min): Filter the Atlas for "equivariant", run the uMLIP distillation demo with 8 DFT labels, then save one SHA-256 packet.',
      vi: 'Lộ trình người mới (5 phút): Lọc Atlas theo "equivariant", kéo thử ngân sách DFT = 8 ở lab uMLIP và lưu 1 gói chứng cứ SHA-256.',
    },
    compchem: {
      en: 'Comp-Chem mode: Compare ASE EMT/LJ force residuals, MSD thermal melting guards before DFT labeling, and PySCF RHF-vs-FCI correlation gaps.',
      vi: 'Chế độ Hóa tính toán: So sánh sai số lực ASE EMT/LJ, bộ lọc ổn định nhiệt MSD trước khi gọi DFT và tương quan RHF/FCI PySCF.',
    },
    quantum: {
      en: 'ML & Quantum mode: Inspect Mixed-Qudit-Boson (MQB) Fock convergence, open-system Lindblad purity decay, and single-molecule magnet crossovers.',
      vi: 'Chế độ ML & Lượng tử: Khảo sát hội tụ Fock MQB, suy giảm độ tinh khiết hệ mở Lindblad và điểm chuyển pha nam châm đơn phân tử.',
    },
    gsoc: {
      en: 'GSoC 2027 & Industry mode: Review declarative .prd.json verifier contracts, 100x-token-compact MCP server (`qas-mcp`), and Colab JSON bridges.',
      vi: 'Chế độ GSoC 2027 & Công nghiệp: Kiểm tra chuẩn đối chiếu .prd.json, MCP server tiết kiệm 100x token (`qas-mcp`) và cầu nối Colab JSON.',
    },
  };

  const state = {
    lang: 'en',
    audience: 'newcomer',
    cbMode: false,
    tab: 'atlas',
    packets: [],
  };

  try {
    const saved = JSON.parse(localStorage.getItem('qas-prefs-v1') || '{}');
    if (saved.lang === 'vi' || saved.lang === 'en') state.lang = saved.lang;
    if (AUDIENCE_NOTES[saved.audience]) state.audience = saved.audience;
    state.cbMode = Boolean(saved.cbMode);
    const pk = JSON.parse(localStorage.getItem('qas-evidence-v1') || '[]');
    if (Array.isArray(pk)) state.packets = pk;
  } catch {}

  const byId = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, digits = 3) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(digits)).toString() : String(v ?? '0'));

  function palette() {
    return state.cbMode
      ? { primary: '#0072B2', secondary: '#D55E00', tertiary: '#009E73', accent: '#CC79A7', ink: '#132825', axis: '#4b615d', grid: '#dce6e2' }
      : { primary: '#145348', secondary: '#b85627', tertiary: '#0f766e', accent: '#6d28d9', ink: '#132825', axis: '#4b615d', grid: '#dce6e2' };
  }

  function savePrefs() {
    try {
      localStorage.setItem('qas-prefs-v1', JSON.stringify({ lang: state.lang, audience: state.audience, cbMode: state.cbMode }));
    } catch {}
  }

  async function sha256Hex(text) {
    if (globalThis.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8).repeat(8);
  }

  async function capturePacket(labId, title, summary, metrics, comparisonKey) {
    const body = { schema: 'qas-evidence/1', lab: labId, title, summary, metrics, comparisonKey, timestamp: new Date().toISOString() };
    const digest = await sha256Hex(JSON.stringify(body));
    const packet = { ...body, sha256: digest };
    state.packets.unshift(packet);
    state.packets = state.packets.slice(0, 24);
    try { localStorage.setItem('qas-evidence-v1', JSON.stringify(state.packets)); } catch {}
    return packet;
  }

  function clearPackets() {
    state.packets = [];
    try { localStorage.removeItem('qas-evidence-v1'); } catch {}
  }

  function downloadBlob(filename, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function bindTooltip(root) {
    let tip = byId('qas-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'qas-tip';
      tip.className = 'tooltip';
      tip.hidden = true;
      document.body.appendChild(tip);
    }
    root.querySelectorAll('[data-tip]').forEach(node => {
      node.addEventListener('pointermove', e => {
        tip.textContent = node.getAttribute('data-tip') || '';
        tip.hidden = false;
        tip.style.left = Math.min(window.innerWidth - 290, e.clientX + 12) + 'px';
        tip.style.top = Math.max(8, e.clientY - 28) + 'px';
      });
      node.addEventListener('pointerleave', () => { tip.hidden = true; });
    });
  }

  function t(key) { return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key; }
  function audienceNote() { return (AUDIENCE_NOTES[state.audience] || AUDIENCE_NOTES.newcomer)[state.lang]; }

  return { state, byId, esc, fmt, palette, savePrefs, sha256Hex, capturePacket, clearPackets, downloadBlob, bindTooltip, t, audienceNote };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QasCore;
