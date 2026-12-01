'use strict';

const QasMol3D = (() => {
  function attach(canvas) {
    if (!canvas) return { setMode() {}, setPhase() {} };
    const ctx = canvas.getContext('2d');
    const reduced = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const state = { yaw: 0.55, pitch: 0.35, dragging: false, lx: 0, ly: 0, mode: 'pyrazine', amp: 0.14, t: 0 };

    function sceneGeometry() {
      const s = 1 + state.amp * Math.sin(state.t * 2.6);
      if (state.mode === 'copper') {
        const pts = [];
        for (let ix = -1; ix <= 1; ix++) {
          for (let iy = -1; iy <= 1; iy++) {
            const z = (ix + iy) % 2 === 0 ? 0.45 : -0.45;
            pts.push({ x: ix * 0.85, y: iy * 0.85, z: z * s, r: 14, col: '#d97742', label: 'Cu' });
          }
        }
        const bonds = [];
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const d2 = (pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2 + (pts[i].z - pts[j].z) ** 2;
            if (d2 < 2.2) bonds.push([i, j]);
          }
        }
        return { pts, bonds, caption: 'FCC Cu Lattice · uMLIP Thermal Sampling' };
      }
      if (state.mode === 'dimer') {
        const d = 0.85 * s;
        return {
          pts: [
            { x: -d, y: 0, z: 0, r: 20, col: '#2dd4bf', label: 'M1(↑)' },
            { x: d, y: 0, z: 0, r: 20, col: '#f97316', label: 'M2(↓)' },
            { x: 0, y: 0.95, z: 0.3, r: 11, col: '#94a3b8', label: 'μ-O' },
            { x: 0, y: -0.95, z: -0.3, r: 11, col: '#94a3b8', label: 'μ-O' },
          ],
          bonds: [[0, 2], [2, 1], [0, 3], [3, 1]],
          caption: 'Single-Molecule Magnet Dimer · Spin Crossover',
        };
      }
      // Pyrazine ring (C4H4N2) breathing vibronic mode
      const rad = 1.05 * s;
      const pts = [];
      const ring = ['N', 'C', 'C', 'N', 'C', 'C'];
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const isN = ring[i] === 'N';
        pts.push({
          x: Math.cos(ang) * rad,
          y: Math.sin(ang) * rad,
          z: 0.08 * Math.sin(ang * 2 + state.t),
          r: isN ? 15 : 13,
          col: isN ? '#38bdf8' : '#cbd5e1',
          label: ring[i],
        });
      }
      const bonds = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]];
      return { pts, bonds, caption: 'Pyrazine Ring Breathing · Non-Adiabatic MQB Mode' };
    }

    function draw() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
      const cw = Math.max(240, Math.round((rect.width || 460) * dpr));
      const ch = Math.max(180, Math.round((rect.height || 290) * dpr));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      const g = ctx.createRadialGradient(cw * 0.32, ch * 0.25, 10, cw * 0.5, ch * 0.5, cw * 0.7);
      g.addColorStop(0, '#19453e');
      g.addColorStop(1, '#0b1917');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);

      const { pts, bonds, caption } = sceneGeometry();
      const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
      const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
      const scale = Math.min(cw, ch) * 0.28;

      const proj = pts.map((p, idx) => {
        const x1 = p.x * cy - p.z * sy;
        const z1 = p.x * sy + p.z * cy;
        const y2 = p.y * cp - z1 * sp;
        const z2 = p.y * sp + z1 * cp;
        const f = 3.6 / (3.6 - z2);
        return { idx, sx: cw * 0.5 + x1 * scale * f, sy: ch * 0.5 + y2 * scale * f, z: z2, r: p.r * f * dpr * 0.85, col: p.col, label: p.label };
      });

      ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
      ctx.lineWidth = 2.4 * dpr;
      for (const [i, j] of bonds) {
        ctx.beginPath();
        ctx.moveTo(proj[i].sx, proj[i].sy);
        ctx.lineTo(proj[j].sx, proj[j].sy);
        ctx.stroke();
      }

      proj.sort((a, b) => a.z - b.z).forEach(p => {
        const sg = ctx.createRadialGradient(p.sx - p.r * 0.3, p.sy - p.r * 0.3, p.r * 0.15, p.sx, p.sy, p.r);
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.35, p.col);
        sg.addColorStop(1, '#0f172a');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = `600 ${Math.round(10 * dpr)}px Inter,system-ui,sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(p.label, p.sx, p.sy + p.r + 11 * dpr);
      });

      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = `600 ${Math.round(11 * dpr)}px Inter,system-ui,sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(caption, 12 * dpr, 20 * dpr);
    }

    canvas.addEventListener('pointerdown', e => { state.dragging = true; state.lx = e.clientX; state.ly = e.clientY; });
    window.addEventListener('pointermove', e => {
      if (!state.dragging) return;
      state.yaw += (e.clientX - state.lx) * 0.01;
      state.pitch += (e.clientY - state.ly) * 0.01;
      state.lx = e.clientX; state.ly = e.clientY;
      draw();
    });
    const endDrag = () => { state.dragging = false; };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!state.dragging && !reduced) {
        state.yaw += dt * 0.45;
        state.t += dt;
        draw();
      }
      requestAnimationFrame(tick);
    }
    draw();
    requestAnimationFrame(tick);

    return {
      setMode(mode, amp = 0.14) { state.mode = mode; state.amp = amp; draw(); },
      redraw() { draw(); },
    };
  }
  return { attach };
})();
