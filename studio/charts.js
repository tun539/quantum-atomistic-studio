'use strict';

const QasCharts = (() => {
  const { esc, fmt, palette } = QasCore;

  function seriesSvg({ title, xLabel, yLabel, x, lines, height = 250 }) {
    const pal = palette();
    const w = 580, padL = 54, padR = 16, padT = 32, padB = 38;
    const cw = w - padL - padR, ch = height - padT - padB;
    const xs = x && x.length ? x : [0, 1];
    const xMin = Math.min(...xs), xMax = Math.max(...xs) === Math.min(...xs) ? Math.min(...xs) + 1 : Math.max(...xs);
    const allY = lines.flatMap(l => l.y).filter(Number.isFinite);
    let yMin = allY.length ? Math.min(...allY) : 0;
    let yMax = allY.length ? Math.max(...allY) : 1;
    if (Math.abs(yMax - yMin) < 1e-9) { yMin -= 0.5; yMax += 0.5; }
    const padY = (yMax - yMin) * 0.08;
    yMin -= padY; yMax += padY;

    const px = v => padL + ((v - xMin) / (xMax - xMin)) * cw;
    const py = v => padT + ch - ((v - yMin) / (yMax - yMin)) * ch;

    const grid = [0, 0.5, 1].map(f => {
      const gy = padT + ch * (1 - f);
      const val = yMin + (yMax - yMin) * f;
      return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="${pal.grid}"/>` +
             `<text x="${padL - 6}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${pal.axis}">${esc(fmt(val, 2))}</text>`;
    }).join('');

    const colors = [pal.primary, pal.secondary, pal.accent, pal.tertiary];
    const paths = lines.map((ln, i) => {
      const col = ln.color || colors[i % colors.length];
      const d = ln.y.map((yv, idx) => `${idx === 0 ? 'M' : 'L'}${px(xs[idx]).toFixed(1)},${py(yv).toFixed(1)}`).join(' ');
      const dash = ln.dashed ? ' stroke-dasharray="5 4"' : '';
      const dots = ln.y.filter((_, idx) => idx % Math.max(1, Math.floor(ln.y.length / 10)) === 0)
        .map((yv, k) => {
          const idx = k * Math.max(1, Math.floor(ln.y.length / 10));
          return `<circle cx="${px(xs[idx]).toFixed(1)}" cy="${py(yv).toFixed(1)}" r="3.2" fill="${col}" data-tip="${esc(ln.label)}: ${esc(fmt(xs[idx], 2))} -> ${esc(fmt(yv, 4))}"/>`;
        }).join('');
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.2"${dash}/>${dots}`;
    }).join('');

    const legend = lines.map((ln, i) => {
      const col = ln.color || colors[i % colors.length];
      const lx = padL + i * 155;
      return `<line x1="${lx}" y1="15" x2="${lx + 16}" y2="15" stroke="${col}" stroke-width="2.5"${ln.dashed ? ' stroke-dasharray="4 3"' : ''}/>` +
             `<text x="${lx + 21}" y="19" font-size="11" font-weight="600" fill="${pal.ink}">${esc(ln.label)}</text>`;
    }).join('');

    return (
      `<svg viewBox="0 0 ${w} ${height}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)}">` +
      `<rect width="${w}" height="${height}" fill="#fbfdfb" rx="8"/>` +
      `${grid}<rect x="${padL}" y="${padT}" width="${cw}" height="${ch}" fill="none" stroke="${pal.grid}"/>` +
      `${paths}${legend}` +
      `<text x="${padL + cw / 2}" y="${height - 8}" text-anchor="middle" font-size="11" fill="${pal.axis}">${esc(xLabel)}</text>` +
      `<text x="14" y="${padT + ch / 2}" transform="rotate(-90 14 ${padT + ch / 2})" text-anchor="middle" font-size="11" fill="${pal.axis}">${esc(yLabel)}</text>` +
      `</svg>`
    );
  }

  function barsSvg({ title, items }) {
    const pal = palette();
    const w = 620, padL = 195, padR = 95, padT = 26, rowH = 32;
    const h = Math.max(120, padT + items.length * rowH + 14);
    const cw = w - padL - padR;
    const maxVal = Math.max(1e-9, ...items.map(i => Number(i.value || 0)));

    const rows = items.map((it, idx) => {
      const y = padT + idx * rowH;
      const bw = Math.max(4, Math.round((Number(it.value || 0) / maxVal) * cw));
      const col = it.warn ? pal.secondary : pal.primary;
      return (
        `<g data-tip="${esc(it.label)}: ${esc(it.text || fmt(it.value, 3))}">` +
        `<text x="${padL - 8}" y="${y + 16}" text-anchor="end" font-size="11.5" font-weight="600" fill="${pal.ink}">${esc(it.label)}</text>` +
        `<rect x="${padL}" y="${y + 4}" width="${cw}" height="16" rx="4" fill="#e7efe9"/>` +
        `<rect x="${padL}" y="${y + 4}" width="${bw}" height="16" rx="4" fill="${col}"/>` +
        `<text x="${padL + cw + 8}" y="${y + 16}" font-size="11" fill="${pal.axis}">${esc(it.text || fmt(it.value, 2))}</text>` +
        `</g>`
      );
    }).join('');

    return (
      `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)}">` +
      `<text x="${padL}" y="16" font-size="11.5" font-weight="700" fill="${pal.axis}">${esc(title)}</text>` +
      `${rows}</svg>`
    );
  }

  return { seriesSvg, barsSvg };
})();
