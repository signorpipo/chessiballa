// Generates the 22 invented flyers as SVG (1080x1350, the 4:5 Instagram flyer size) plus a
// contact sheet. Pure code, no image model: every flyer is type + shapes in one of 8 styles.
// Usage: node flyers.mjs <outDir> [<sheetDir>]
// The SVGs go to outDir (served at /sample/), the sheet flyers.html to sheetDir.
import fs from "node:fs";
import path from "node:path";

const [, , out = "flyers", sheetDir = out] = process.argv;
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(sheetDir, { recursive: true });
const W = 1080,
  H = 1350;

// ---------- helpers ----------
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function rng(seedText) {
  let a =
    [...seedText].reduce(
      (h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619),
      2166136261,
    ) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function wrap(text, max) {
  const lines = [];
  for (const w of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length <= max)
      lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  return lines;
}
// Font size so the longest line fits `width` (rough per-font character width ratio).
const fit = (lines, width, ratio, cap) =>
  Math.min(
    cap,
    Math.floor(width / (Math.max(...lines.map((l) => l.length)) * ratio)),
  );
const T = (x, y, s, a = {}) =>
  `<text x="${x}" y="${y}" font-family="${a.font ?? "Arial, sans-serif"}" font-size="${a.size ?? 40}" font-weight="${a.weight ?? 700}"` +
  ` fill="${a.fill ?? "#fff"}" text-anchor="${a.anchor ?? "middle"}"${a.ls ? ` letter-spacing="${a.ls}"` : ""}` +
  `${a.style ? ` font-style="${a.style}"` : ""}${a.stroke ? ` stroke="${a.stroke}" stroke-width="${a.sw ?? 6}" paint-order="stroke"` : ""}` +
  `${a.rotate ? ` transform="rotate(${a.rotate} ${x} ${y})"` : ""}${a.opacity ? ` opacity="${a.opacity}"` : ""}>${esc(s)}</text>`;
const svg = (body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${body}</svg>`;
const grain = (id, opacity = 0.25, freq = 0.9) =>
  `<filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${opacity} 0"/></filter>`;
const star = (cx, cy, r, fill, rot = 0) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = ((i * 36 + rot) * Math.PI) / 180;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(
      `${(cx + rr * Math.sin(a)).toFixed(1)},${(cy - rr * Math.cos(a)).toFixed(1)}`,
    );
  }
  return `<polygon points="${pts.join(" ")}" fill="${fill}"/>`;
};
const IMPACT = "Impact, 'Arial Narrow Bold', sans-serif";
const BLACK = "'Arial Black', 'Arial Bold', sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const MONO = "'Courier New', Consolas, monospace";
const ROUND = "'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";

// ---------- styles ----------
// pop: loud gradient, tilted fat type with a hard shadow, stars and a sticker
function pop(d, r) {
  const [c1, c2, ink, accent] = d.colors;
  const lines = wrap(d.title.toUpperCase(), 10);
  const size = fit(lines, 940, 0.72, 230);
  let body = `<rect width="${W}" height="${H}" fill="url(#g)"/>`;
  for (let i = 0; i < 14; i++)
    body += star(
      r() * W,
      r() * H,
      20 + r() * 60,
      i % 2 ? accent : "#fff",
      r() * 72,
    );
  const top = 520 - ((lines.length - 1) * size) / 2;
  lines.forEach((l, i) => {
    body += T(548, top + i * size * 0.95 + 14, l, {
      size,
      font: BLACK,
      fill: ink,
      rotate: -6,
    });
    body += T(540, top + i * size * 0.95, l, {
      size,
      font: BLACK,
      fill: "#fff",
      stroke: ink,
      sw: 10,
      rotate: -6,
    });
  });
  body += `<g transform="rotate(4 540 1040)"><rect x="200" y="975" width="680" height="120" rx="14" fill="${accent}" stroke="${ink}" stroke-width="6"/>${T(540, 1055, d.when, { size: 54, font: BLACK, fill: ink })}</g>`;
  body += T(540, 1250, d.where.toUpperCase(), {
    size: 44,
    font: BLACK,
    fill: ink,
    ls: 4,
  });
  return svg(
    body,
    `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`,
  );
}

// rock: black, grain, condensed huge type, a red slash, torn bottom edge
function rock(d, r) {
  const [bg, ink, accent] = d.colors;
  const lines = wrap(d.title.toUpperCase(), 7);
  const size = fit(lines, 1000, 0.5, 330);
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  body += `<polygon points="0,${380 + r() * 80} ${W},${300 + r() * 80} ${W},${470 + r() * 60} 0,${560 + r() * 60}" fill="${accent}"/>`;
  const top = 560 - ((lines.length - 1) * size * 0.9) / 2 + size * 0.35;
  lines.forEach(
    (l, i) =>
      (body += T(540, top + i * size * 0.9, l, {
        size,
        font: IMPACT,
        fill: ink,
        weight: 400,
      })),
  );
  let edge = `0,${H - 230}`;
  for (let x = 0; x <= W; x += 40)
    edge += ` ${x},${H - 230 + (r() - 0.5) * 50}`;
  body += `<polygon points="${edge} ${W},${H} 0,${H}" fill="${ink}"/>`;
  body += T(540, H - 135, d.when.toUpperCase(), {
    size: 60,
    font: IMPACT,
    fill: bg,
    weight: 400,
    ls: 3,
  });
  body += T(540, H - 60, d.where.toUpperCase(), {
    size: 40,
    font: IMPACT,
    fill: accent,
    weight: 400,
    ls: 6,
  });
  body += `<rect width="${W}" height="${H}" filter="url(#n)"/>`;
  return svg(body, grain("n", 0.16));
}

// chill: pastel sky, a big soft sun, serif italic, lots of air
function chill(d) {
  const [top, bottom, sun, ink] = d.colors;
  const lines = wrap(d.title, 12);
  const size = fit(lines, 900, 0.5, 150);
  let body = `<rect width="${W}" height="${H}" fill="url(#g)"/><circle cx="540" cy="520" r="260" fill="${sun}" opacity="0.9"/>`;
  for (let i = 0; i < 5; i++)
    body += `<rect x="0" y="${560 + i * 34}" width="${W}" height="${12 - i * 2}" fill="url(#g)"/>`;
  const y0 = 930 - ((lines.length - 1) * size) / 2;
  lines.forEach(
    (l, i) =>
      (body += T(540, y0 + i * size * 1.05, l, {
        size,
        font: SERIF,
        fill: ink,
        weight: 400,
        style: "italic",
      })),
  );
  body += `<line x1="440" y1="1120" x2="640" y2="1120" stroke="${ink}" stroke-width="2"/>`;
  body += T(540, 1185, d.when.toLowerCase(), {
    size: 42,
    font: SERIF,
    fill: ink,
    weight: 400,
    ls: 2,
  });
  body += T(540, 1245, d.where.toLowerCase(), {
    size: 34,
    font: SERIF,
    fill: ink,
    weight: 400,
    opacity: 0.7,
  });
  return svg(
    body,
    `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`,
  );
}

// techno: black grid, spaced monospace, one acid colour, a barcode
function techno(d, r) {
  const [bg, ink, accent] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let x = 60; x < W; x += 60)
    body += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${ink}" stroke-opacity="0.08"/>`;
  for (let y = 60; y < H; y += 60)
    body += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${ink}" stroke-opacity="0.08"/>`;
  const word = d.title.toUpperCase();
  const size = Math.min(150, Math.floor(980 / (word.length * 0.95)));
  for (let i = 0; i < 6; i++)
    body += T(540, 380 + i * size * 0.9, word, {
      size,
      font: MONO,
      fill: i === 2 ? accent : ink,
      ls: 8,
      opacity: i === 2 ? 1 : 0.15 + i * 0.05,
    });
  let x = 120;
  while (x < 960) {
    const w = 2 + Math.floor(r() * 10);
    body += `<rect x="${x}" y="1020" width="${w}" height="90" fill="${ink}"/>`;
    x += w + 4 + Math.floor(r() * 10);
  }
  body += T(120, 1190, `> ${d.when.toUpperCase()}`, {
    size: 40,
    font: MONO,
    fill: accent,
    anchor: "start",
  });
  body += T(120, 1250, `> ${d.where.toUpperCase()}`, {
    size: 32,
    font: MONO,
    fill: ink,
    anchor: "start",
  });
  return svg(body);
}

// glam: art deco, black and gold sunburst, spaced serif capitals
function glam(d) {
  const [bg, gold, ink] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let a = -80; a <= 80; a += 8)
    body += `<line x1="540" y1="1350" x2="${540 + Math.tan((a * Math.PI) / 180) * 1350}" y2="0" stroke="${gold}" stroke-opacity="0.25" stroke-width="3"/>`;
  for (let i = 1; i <= 4; i++)
    body += `<circle cx="540" cy="560" r="${120 + i * 60}" fill="none" stroke="${gold}" stroke-width="${i === 4 ? 6 : 2}"/>`;
  body += `<rect x="70" y="70" width="${W - 140}" height="${H - 140}" fill="none" stroke="${gold}" stroke-width="4"/><rect x="90" y="90" width="${W - 180}" height="${H - 180}" fill="none" stroke="${gold}" stroke-width="1.5"/>`;
  const lines = wrap(d.title.toUpperCase(), 11);
  const size = fit(lines, 820, 0.78, 120);
  const y0 = 600 - ((lines.length - 1) * size) / 2;
  lines.forEach(
    (l, i) =>
      (body += T(540, y0 + i * size * 1.1, l, {
        size,
        font: SERIF,
        fill: ink,
        weight: 700,
        ls: 10,
      })),
  );
  body += T(540, 1080, d.when.toUpperCase(), {
    size: 46,
    font: SERIF,
    fill: gold,
    ls: 8,
  });
  body += T(540, 1150, d.where.toUpperCase(), {
    size: 32,
    font: SERIF,
    fill: gold,
    ls: 12,
    weight: 400,
  });
  return svg(body);
}

// retro: 70s rainbow stripes and rounded fat type on cream
function retro(d) {
  const [bg, ink, ...bands] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  bands.forEach(
    (c, i) =>
      (body += `<path d="M -40 ${300 + i * 70} Q 540 ${80 + i * 70} 1120 ${300 + i * 70}" fill="none" stroke="${c}" stroke-width="70"/>`),
  );
  const lines = wrap(d.title, 9);
  const size = fit(lines, 940, 0.62, 190);
  const y0 = 800 - ((lines.length - 1) * size) / 2;
  lines.forEach(
    (l, i) =>
      (body += T(540, y0 + i * size, l, {
        size,
        font: ROUND,
        fill: ink,
        stroke: bg,
        sw: 14,
      })),
  );
  body += `<rect x="190" y="1080" width="700" height="96" rx="48" fill="${ink}"/>`;
  body += T(540, 1144, d.when, { size: 46, font: ROUND, fill: bg });
  body += T(540, 1250, d.where, { size: 40, font: ROUND, fill: ink });
  return svg(body);
}

// calm: duotone with slow waves, thin wide type (saunas and places)
function calm(d) {
  const [bg, wave, ink] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let i = 0; i < 9; i++) {
    const y = 200 + i * 110;
    body += `<path d="M 0 ${y} C 270 ${y - 60}, 540 ${y + 60}, 810 ${y} S 1080 ${y - 40}, 1180 ${y}" fill="none" stroke="${wave}" stroke-width="${2 + i}" stroke-opacity="${0.15 + i * 0.07}"/>`;
  }
  const lines = wrap(d.title.toUpperCase(), 12);
  const size = fit(lines, 900, 0.8, 110);
  const y0 = 640 - ((lines.length - 1) * size) / 2;
  lines.forEach(
    (l, i) =>
      (body += T(540, y0 + i * size * 1.15, l, {
        size,
        font: "'Segoe UI Light', 'Segoe UI', Arial, sans-serif",
        fill: ink,
        weight: 300,
        ls: 14,
      })),
  );
  body += T(540, 1150, d.when, {
    size: 40,
    font: "'Segoe UI', Arial, sans-serif",
    fill: ink,
    weight: 400,
    ls: 4,
  });
  body += T(540, 1210, d.where, {
    size: 30,
    font: "'Segoe UI', Arial, sans-serif",
    fill: ink,
    weight: 400,
    opacity: 0.7,
    ls: 4,
  });
  return svg(body);
}

// kitsch: comic burst, microphone, tilted labels
function kitsch(d, r) {
  const [bg, burst, ink, accent] = d.colors;
  let pts = "";
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const rr = i % 2 ? 300 : 470;
    pts += `${540 + rr * Math.cos(a)},${560 + rr * Math.sin(a)} `;
  }
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let i = 0; i < 40; i++)
    body += `<circle cx="${r() * W}" cy="${r() * H}" r="${6 + r() * 16}" fill="${accent}" opacity="0.5"/>`;
  body += `<polygon points="${pts}" fill="${burst}" stroke="${ink}" stroke-width="8"/>`;
  const lines = wrap(d.title.toUpperCase(), 8);
  const size = fit(lines, 600, 0.74, 140);
  const y0 = 560 - ((lines.length - 1) * size) / 2 + size * 0.3;
  lines.forEach(
    (l, i) =>
      (body += T(540, y0 + i * size, l, {
        size,
        font: BLACK,
        fill: ink,
        rotate: -4,
      })),
  );
  body += `<g transform="translate(860 1010) rotate(20)"><circle r="55" fill="${ink}"/><rect x="-16" y="50" width="32" height="150" rx="10" fill="${ink}"/></g>`;
  body += T(470, 1110, d.when.toUpperCase(), {
    size: 52,
    font: BLACK,
    fill: ink,
    rotate: -3,
  });
  body += T(470, 1200, d.where.toUpperCase(), {
    size: 38,
    font: BLACK,
    fill: accent,
    stroke: ink,
    sw: 4,
    rotate: -3,
  });
  return svg(body);
}

// chrome: Y2K metallic gradient type with sparkles and a bubble outline
function chrome(d, r) {
  const [bg1, bg2, ink] = d.colors;
  const lines = wrap(d.title.toUpperCase(), 10);
  const size = fit(lines, 820, 0.8, 170);
  let body = `<rect width="${W}" height="${H}" fill="url(#bg)"/>`;
  body += `<ellipse cx="540" cy="600" rx="500" ry="330" fill="none" stroke="#fff" stroke-width="3" opacity="0.6"/>`;
  for (let i = 0; i < 18; i++) {
    const x = r() * W,
      y = r() * H,
      s = 10 + r() * 30;
    body += `<path d="M ${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z" fill="#fff"/>`;
  }
  const y0 = 620 - ((lines.length - 1) * size) / 2;
  lines.forEach(
    (l, i) =>
      (body += T(540, y0 + i * size, l, {
        size,
        font: BLACK,
        fill: "url(#chr)",
        stroke: ink,
        sw: 12,
        style: "italic",
      })),
  );
  body += T(540, 1100, d.when, {
    size: 56,
    font: "Verdana, sans-serif",
    fill: "#fff",
    stroke: ink,
    sw: 3,
  });
  body += T(540, 1180, d.where.toUpperCase(), {
    size: 36,
    font: "Verdana, sans-serif",
    fill: ink,
    ls: 8,
  });
  return svg(
    body,
    `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>` +
      `<linearGradient id="chr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#9aa3b5"/><stop offset="0.5" stop-color="#3a4256"/><stop offset="0.7" stop-color="#cfd6e6"/><stop offset="1" stop-color="#ffffff"/></linearGradient>`,
  );
}

// neon: dark brick wall, glowing tube lettering
function neon(d) {
  const [bg, tube, glow2] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let y = 0; y < H; y += 60)
    for (let x = (y / 60) % 2 ? -60 : 0; x < W; x += 120)
      body += `<rect x="${x + 3}" y="${y + 3}" width="114" height="54" fill="#fff" opacity="0.03"/>`;
  const lines = wrap(d.title, 8);
  const size = fit(lines, 900, 0.6, 260);
  const y0 = 600 - ((lines.length - 1) * size) / 2;
  lines.forEach(
    (l, i) =>
      (body += `<g filter="url(#glow)">${T(540, y0 + i * size, l, { size, font: "'Brush Script MT', 'Segoe Script', cursive", fill: "none", stroke: tube, sw: 7, weight: 400 })}</g>`),
  );
  body += `<g filter="url(#glow)"><rect x="240" y="1010" width="600" height="110" rx="55" fill="none" stroke="${glow2}" stroke-width="6"/></g>`;
  body += T(540, 1082, d.when, {
    size: 46,
    font: "'Segoe UI', Arial, sans-serif",
    fill: glow2,
    weight: 600,
  });
  body += T(540, 1230, d.where.toUpperCase(), {
    size: 34,
    font: "'Segoe UI', Arial, sans-serif",
    fill: "#fff",
    opacity: 0.8,
    ls: 10,
    weight: 400,
  });
  return svg(
    body,
    `<filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
  );
}

// receipt: a paper till receipt on a table
function receipt(d, r) {
  const [table, paper, ink] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${table}"/>`;
  let zig = `190,1260`;
  for (let x = 190; x <= 890; x += 25)
    zig += ` ${x},${1260 + ((x / 25) % 2) * 18}`;
  body += `<g transform="rotate(-3 540 675)"><polygon points="190,90 890,90 890,1260 ${zig.split(" ").reverse().join(" ")}" fill="${paper}"/>`;
  const L = (y, a, b = "", o = {}) =>
    T(240, y, a, {
      size: 34,
      font: MONO,
      fill: ink,
      anchor: "start",
      weight: 700,
      ...o,
    }) +
    (b
      ? T(840, y, b, {
          size: 34,
          font: MONO,
          fill: ink,
          anchor: "end",
          weight: 700,
        })
      : "");
  body += T(540, 180, "*** LA SERRA ***", { size: 40, font: MONO, fill: ink });
  wrap(d.title.toUpperCase(), 16).forEach(
    (l, i) =>
      (body += T(540, 300 + i * 70, l, {
        size: 60,
        font: MONO,
        fill: ink,
        weight: 700,
      })),
  );
  body += `<line x1="230" y1="430" x2="850" y2="430" stroke="${ink}" stroke-width="3" stroke-dasharray="12 8"/>`;
  const items = [
    ["UOVA STRAPAZZATE", "1x"],
    ["MIMOSA", "3x"],
    ["CAFFÈ DOPPIO", "2x"],
    ["DJ SET LENTO", "∞"],
    ["DIGNITÀ", "0"],
  ];
  items.forEach(([a, b], i) => (body += L(510 + i * 60, a, b)));
  body += `<line x1="230" y1="830" x2="850" y2="830" stroke="${ink}" stroke-width="3" stroke-dasharray="12 8"/>`;
  body += L(900, "TOTALE", "25,00 €", { size: 44 });
  body += T(540, 1000, d.when.toUpperCase(), {
    size: 36,
    font: MONO,
    fill: ink,
  });
  let bx = 300;
  while (bx < 780) {
    const w = 2 + Math.floor(r() * 8);
    body += `<rect x="${bx}" y="1060" width="${w}" height="110" fill="${ink}"/>`;
    bx += w + 3 + Math.floor(r() * 8);
  }
  body += `</g>`;
  return svg(body);
}

// zine: photocopied collage, ransom-note letters, tape
function zine(d, r) {
  const [paper, ink, ...tints] = d.colors;
  const dark = new Set([ink]);
  let body = `<rect width="${W}" height="${H}" fill="${paper}"/>`;
  for (let i = 0; i < 6; i++)
    body += `<rect x="${r() * 800}" y="${r() * 1200}" width="${200 + r() * 300}" height="${100 + r() * 200}" fill="${ink}" opacity="0.07" transform="rotate(${(r() - 0.5) * 30} 540 675)"/>`;
  const words = d.title.toUpperCase().split(" ");
  let y = 380;
  for (const w of words) {
    const size = Math.min(150, Math.floor(900 / (w.length * 0.9)));
    let x = 540 - (w.length * size * 0.82) / 2;
    for (const ch of w) {
      const bgc = tints[Math.floor(r() * tints.length)],
        rot = (r() - 0.5) * 16,
        fnt = [BLACK, SERIF, IMPACT, MONO][Math.floor(r() * 4)];
      body +=
        `<g transform="rotate(${rot} ${x + size * 0.4} ${y - size * 0.35})"><rect x="${x}" y="${y - size * 0.85}" width="${size * 0.8}" height="${size}" fill="${bgc}"/>` +
        T(x + size * 0.4, y - size * 0.08, ch, {
          size: size * 0.8,
          font: fnt,
          fill: dark.has(bgc) ? paper : ink,
        }) +
        `</g>`;
      x += size * 0.82;
    }
    y += Math.min(150, Math.floor(900 / (w.length * 0.9))) + 40;
  }
  body += `<rect x="330" y="${y + 20}" width="420" height="50" fill="#f5e6a8" opacity="0.8" transform="rotate(-4 540 ${y + 45})"/>`;
  body += T(540, y + 160, d.when.toUpperCase(), {
    size: 50,
    font: "'Courier New', monospace",
    fill: ink,
    rotate: 2,
  });
  body += T(540, y + 240, `→ ${d.where} ←`, {
    size: 40,
    font: "'Courier New', monospace",
    fill: ink,
    weight: 400,
    rotate: 2,
  });
  return svg(body);
}

// halftone: risograph dots in two inks, slightly misregistered
function halftone(d) {
  const [paper, ink1, ink2] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${paper}"/>`;
  for (let y = 30; y < 900; y += 30)
    for (let x = 30; x < W; x += 30) {
      const dist = Math.hypot(x - 540, y - 470) / 470;
      const rr = Math.max(0, 13 * (1 - dist));
      if (rr > 0.8)
        body += `<circle cx="${x}" cy="${y}" r="${rr}" fill="${ink1}" opacity="0.9"/><circle cx="${x + 6}" cy="${y + 5}" r="${rr * 0.6}" fill="${ink2}" opacity="0.8"/>`;
    }
  const size = Math.min(300, Math.floor(980 / (d.title.length * 0.62)));
  body += T(552, 1050, d.title.toUpperCase(), {
    size,
    font: BLACK,
    fill: ink2,
    opacity: 0.85,
  });
  body += T(540, 1040, d.title.toUpperCase(), {
    size,
    font: BLACK,
    fill: ink1,
    opacity: 0.85,
  });
  body += T(80, 1180, d.when.toUpperCase(), {
    size: 40,
    font: BLACK,
    fill: ink1,
    anchor: "start",
  });
  body += T(1000, 1260, d.where.toUpperCase(), {
    size: 36,
    font: BLACK,
    fill: ink2,
    anchor: "end",
  });
  return svg(body);
}

// checker: rave checkerboard in perspective, slanted title band
function checker(d) {
  const [a, b, ink, band] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${a}"/>`;
  const rows = 12;
  for (let j = 0; j < rows; j++) {
    const y1 = 700 + Math.pow(j / rows, 1.8) * 650,
      y2 = 700 + Math.pow((j + 1) / rows, 1.8) * 650;
    for (let i = -10; i < 10; i++) {
      if ((i + j) % 2) continue;
      const k1 = 0.1 + ((y1 - 700) / 650) * 1.8,
        k2 = 0.1 + ((y2 - 700) / 650) * 1.8;
      body += `<polygon points="${540 + i * 60 * k1},${y1} ${540 + (i + 1) * 60 * k1},${y1} ${540 + (i + 1) * 60 * k2},${y2} ${540 + i * 60 * k2},${y2}" fill="${b}"/>`;
    }
  }
  body += `<g transform="rotate(-8 540 420)"><rect x="-100" y="280" width="1300" height="300" fill="${band}"/>${T(540, 500, d.title.toUpperCase(), { size: 230, font: IMPACT, fill: ink, weight: 400, ls: 6 })}</g>`;
  body += `<rect x="140" y="${640}" width="800" height="70" fill="${ink}"/>`;
  body += T(540, 690, `${d.when}  /  ${d.where}`.toUpperCase(), {
    size: 34,
    font: IMPACT,
    fill: band,
    weight: 400,
    ls: 3,
  });
  return svg(body);
}

// swiss: off-white grid, red block, flush-left huge type, small columns
function swiss(d) {
  const [paper, ink, red] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${paper}"/><rect x="0" y="0" width="${W}" height="520" fill="${red}"/>`;
  body += `<circle cx="820" cy="260" r="170" fill="none" stroke="${paper}" stroke-width="40"/>`;
  const lines = d.title.toUpperCase().split(" ");
  lines.forEach(
    (l, i) =>
      (body += T(60, 690 + i * 170, l, {
        size: 190,
        font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
        fill: ink,
        anchor: "start",
        weight: 800,
        ls: -6,
      })),
  );
  body += `<line x1="60" y1="1080" x2="1020" y2="1080" stroke="${ink}" stroke-width="4"/>`;
  body += T(60, 1150, d.when, {
    size: 38,
    font: "Helvetica, Arial, sans-serif",
    fill: ink,
    anchor: "start",
    weight: 700,
  });
  body += T(60, 1205, d.where, {
    size: 30,
    font: "Helvetica, Arial, sans-serif",
    fill: ink,
    anchor: "start",
    weight: 400,
  });
  body += T(1020, 1205, "ARCO", {
    size: 30,
    font: "Helvetica, Arial, sans-serif",
    fill: red,
    anchor: "end",
    weight: 800,
  });
  return svg(body);
}

// giant: one enormous number cropped by the edges, tiny info
function giant(d) {
  const [bg, ink, accent] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  body += T(560, 1180, "10", {
    size: 1150,
    font: IMPACT,
    fill: accent,
    weight: 400,
    ls: -40,
  });
  body += T(60, 120, d.title.split(" ")[0], {
    size: 110,
    font: IMPACT,
    fill: ink,
    anchor: "start",
    weight: 400,
    ls: 20,
  });
  body += T(60, 175, "ANNI DI CIRCUIT PARTY", {
    size: 32,
    font: "Arial, sans-serif",
    fill: ink,
    anchor: "start",
    ls: 12,
  });
  body += `<rect x="0" y="1210" width="${W}" height="140" fill="${ink}"/>`;
  body += T(60, 1295, d.when.toUpperCase(), {
    size: 44,
    font: IMPACT,
    fill: bg,
    anchor: "start",
    weight: 400,
    ls: 4,
  });
  body += T(1020, 1295, "35-45 €", {
    size: 44,
    font: IMPACT,
    fill: accent,
    anchor: "end",
    weight: 400,
  });
  return svg(body);
}

// opart: icy diagonal stripes bending around the title, sliding type
function opart(d) {
  const [bg, stripe, ink] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let i = -30; i < 60; i++)
    body += `<path d="M ${i * 40} 0 Q ${i * 40 + 300} 675 ${i * 40 - 200} ${H}" fill="none" stroke="${stripe}" stroke-width="14"/>`;
  body += `<rect x="100" y="470" width="880" height="330" fill="${bg}" transform="skewX(-12) translate(140 0)"/>`;
  body += T(540, 690, d.title.toUpperCase(), {
    size: 145,
    font: BLACK,
    fill: ink,
    style: "italic",
    ls: -4,
  });
  body += T(560, 770, "~ si scivola ~", {
    size: 40,
    font: SERIF,
    fill: stripe,
    style: "italic",
    weight: 400,
  });
  body += `<rect x="160" y="1110" width="760" height="150" fill="${ink}"/>`;
  body += T(540, 1175, d.when, { size: 46, font: BLACK, fill: bg });
  body += T(540, 1232, d.where.toUpperCase(), {
    size: 30,
    font: BLACK,
    fill: stripe,
    ls: 6,
  });
  return svg(body);
}

// lava: soft blurry blobs like steam or a lava lamp, title in a pill
function lava(d, r) {
  const [bg, ...blobs] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/><g filter="url(#blur)">`;
  for (let i = 0; i < 9; i++)
    body += `<ellipse cx="${100 + r() * 880}" cy="${100 + r() * 1150}" rx="${120 + r() * 200}" ry="${150 + r() * 220}" fill="${blobs[i % blobs.length]}" opacity="0.85"/>`;
  body += `</g><rect x="140" y="520" width="800" height="240" rx="120" fill="#fff" opacity="0.92"/>`;
  body += T(540, 685, d.title.toLowerCase(), {
    size: 150,
    font: "'Trebuchet MS', sans-serif",
    fill: bg,
    weight: 700,
    ls: 4,
  });
  body += T(540, 1160, d.when, {
    size: 40,
    font: "'Trebuchet MS', sans-serif",
    fill: "#fff",
    weight: 400,
  });
  body += T(540, 1220, d.where, {
    size: 32,
    font: "'Trebuchet MS', sans-serif",
    fill: "#fff",
    weight: 400,
    opacity: 0.8,
  });
  return svg(
    body,
    `<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="60"/></filter>`,
  );
}

// vertical: title running up the left side, landscape bands on the right
function vertical(d) {
  const [bg, ink, ...bands] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  bands.forEach(
    (c, i) =>
      (body += `<rect x="300" y="${120 + i * 180}" width="700" height="150" rx="75" fill="${c}"/>`),
  );
  body += `<circle cx="850" cy="195" r="40" fill="${bg}"/>`;
  body += T(230, 1250, d.title.toUpperCase(), {
    size: 210,
    font: IMPACT,
    fill: ink,
    anchor: "start",
    weight: 400,
    rotate: -90,
    ls: 4,
  });
  body += T(1000, 1170, d.when, {
    size: 40,
    font: "'Segoe UI', Arial, sans-serif",
    fill: ink,
    anchor: "end",
    weight: 600,
  });
  body += T(1000, 1230, d.where, {
    size: 32,
    font: "'Segoe UI', Arial, sans-serif",
    fill: ink,
    anchor: "end",
    weight: 400,
  });
  return svg(body);
}

// ticket: an admission ticket with a perforated stub
function ticket(d) {
  const [bg, paper, ink, accent] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  for (let i = 0; i < 40; i++)
    body += `<circle cx="${(i * 137) % W}" cy="${(i * 263) % H}" r="${4 + (i % 4) * 3}" fill="#fff" opacity="0.6"/>`;
  body += `<g transform="rotate(-6 540 675)"><rect x="140" y="300" width="800" height="760" rx="30" fill="${paper}"/>`;
  body += `<circle cx="140" cy="840" r="40" fill="${bg}"/><circle cx="940" cy="840" r="40" fill="${bg}"/><line x1="190" y1="840" x2="890" y2="840" stroke="${ink}" stroke-width="5" stroke-dasharray="4 14" stroke-linecap="round"/>`;
  body += T(540, 400, "ADMIT ONE · INGRESSO", {
    size: 32,
    font: MONO,
    fill: accent,
    ls: 4,
  });
  wrap(d.title.toUpperCase(), 10).forEach(
    (l, i) =>
      (body += T(540, 540 + i * 120, l, {
        size: 120,
        font: SERIF,
        fill: ink,
        weight: 700,
      })),
  );
  body += T(540, 790, d.when, {
    size: 44,
    font: SERIF,
    fill: accent,
    style: "italic",
  });
  body += T(540, 960, d.where.toUpperCase(), {
    size: 46,
    font: MONO,
    fill: ink,
    ls: 6,
  });
  body += T(540, 1020, "N° 002312", {
    size: 30,
    font: MONO,
    fill: ink,
    opacity: 0.6,
  });
  body += `</g>`;
  return svg(body);
}

// polaroid: an instant photo of a warm room, handwritten caption
function polaroid(d) {
  const [wall, glow, ink, frame] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${wall}"/>`;
  body += `<g transform="rotate(4 540 640)"><rect x="150" y="120" width="780" height="960" fill="${frame}"/>`;
  body += `<rect x="190" y="160" width="700" height="700" fill="url(#room)"/>`;
  body += `<line x1="540" y1="160" x2="540" y2="380" stroke="#000" stroke-width="4"/><path d="M 470 380 L 610 380 L 590 500 L 490 500 Z" fill="${glow}"/><circle cx="540" cy="460" r="200" fill="${glow}" opacity="0.18"/>`;
  body += `<rect x="190" y="760" width="700" height="100" fill="#000" opacity="0.35"/>`;
  body += T(540, 990, d.title, {
    size: 110,
    font: "'Segoe Script', 'Brush Script MT', cursive",
    fill: ink,
    weight: 400,
  });
  body += `</g><rect x="440" y="90" width="200" height="60" fill="#f2e8c9" opacity="0.85" transform="rotate(-8 540 120)"/>`;
  body += T(540, 1210, d.when, {
    size: 40,
    font: "'Segoe UI', Arial, sans-serif",
    fill: frame,
    weight: 600,
    ls: 3,
  });
  body += T(540, 1265, d.where.toUpperCase(), {
    size: 30,
    font: "'Segoe UI', Arial, sans-serif",
    fill: glow,
    weight: 400,
    ls: 10,
  });
  return svg(
    body,
    `<radialGradient id="room" cx="0.5" cy="0.45" r="0.7"><stop offset="0" stop-color="${glow}"/><stop offset="0.5" stop-color="#7a3b10"/><stop offset="1" stop-color="#1a0c04"/></radialGradient>`,
  );
}

// outline: giant outlined letters stacked, one filled
function outline(d) {
  const [bg, ink, fillc] = d.colors;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
  const word = d.title.toUpperCase();
  for (let i = 0; i < 5; i++)
    body += T(540, 260 + i * 210, word, {
      size: 260,
      font: BLACK,
      fill: i === 2 ? fillc : "none",
      stroke: ink,
      sw: 4,
      ls: -4,
    });
  body += `<rect x="120" y="1160" width="840" height="120" fill="${ink}"/>`;
  body += T(540, 1218, d.when.toUpperCase(), {
    size: 40,
    font: BLACK,
    fill: bg,
  });
  body += T(540, 1262, d.where.toUpperCase(), {
    size: 26,
    font: BLACK,
    fill: fillc,
    ls: 4,
  });
  return svg(body);
}

const STYLES = {
  pop,
  rock,
  chill,
  techno,
  glam,
  retro,
  calm,
  kitsch,
  chrome,
  neon,
  receipt,
  zine,
  halftone,
  checker,
  swiss,
  giant,
  opart,
  lava,
  vertical,
  ticket,
  polaroid,
  outline,
};

// ---------- the 22 flyers ----------
const flyers = [
  {
    key: "flyer-venerdi-sbagliato",
    style: "pop",
    title: "Venerdì Sbagliato",
    when: "Ogni venerdì · 23:30",
    where: "La Fossa",
    colors: ["#ff2e88", "#ffd23f", "#1a1a1a", "#00e0c6"],
  },
  {
    key: "flyer-capodanno-sbagliato",
    style: "chrome",
    title: "Capodanno Sbagliato",
    when: "31.12 · 23:30",
    where: "La Fossa",
    colors: ["#ff7ac6", "#7fd8ff", "#1b1038"],
  },
  {
    key: "flyer-lacca",
    style: "neon",
    title: "Lacca",
    when: "Ogni sabato · 23:45",
    where: "Officina Nove",
    colors: ["#140a0a", "#ff3b6b", "#ffe156"],
  },
  {
    key: "flyer-capodanno-lacca",
    style: "glam",
    title: "Capodanno LACCA",
    when: "31.12 · open bar",
    where: "Officina Nove",
    colors: ["#0b0b0b", "#d4af37", "#f6e7b0"],
  },
  {
    key: "flyer-befana",
    style: "kitsch",
    title: "La Befana Vien di Notte",
    when: "6 gennaio · 22:00",
    where: "Officina Nove",
    colors: ["#0d1b3e", "#ffcf3f", "#0d1b3e", "#ff5d73"],
  },
  {
    key: "flyer-cornetto",
    style: "chill",
    title: "Cornetto",
    when: "Sabato 23:55 → 09:00",
    where: "Circolo Luppolo",
    colors: ["#ffd9c2", "#ffefe0", "#ff9a5a", "#4a2a1a"],
  },
  {
    key: "flyer-brunch",
    style: "receipt",
    title: "Brunch dei Sopravvissuti",
    when: "1 gennaio · dalle 13",
    where: "La Serra",
    colors: ["#7a9e7e", "#fbf8ef", "#222"],
  },
  {
    key: "flyer-domenica-disperata",
    style: "zine",
    title: "Domenica Disperata",
    when: "Ogni domenica 19:30",
    where: "La Serra",
    colors: [
      "#efece4",
      "#111",
      "#ff5c8a",
      "#ffe066",
      "#4cc9f0",
      "#ffffff",
      "#111",
    ],
  },
  {
    key: "flyer-merenda",
    style: "retro",
    title: "Merenda Disco",
    when: "Domenica 13.12 · 16-22",
    where: "La Serra",
    colors: ["#fff3dc", "#5a2d0c", "#e85d04", "#f48c06", "#faa307", "#9d0208"],
  },
  {
    key: "flyer-miele",
    style: "halftone",
    title: "Miele",
    when: "Primo sabato · 22:30",
    where: "Mammut",
    colors: ["#fff4d6", "#e08e0b", "#7a3e00"],
  },
  {
    key: "flyer-pelo",
    style: "rock",
    title: "PELO",
    when: "Sabato 5.12 · 23:00",
    where: "Capannone 7 · Corsico",
    colors: ["#0e0e0e", "#f2f2f2", "#d62828"],
  },
  {
    key: "flyer-suola",
    style: "checker",
    title: "Suola",
    when: "Terzo venerdì 22:30",
    where: "Ferro Club",
    colors: ["#f2f2f2", "#111", "#111", "#b6ff00"],
  },
  {
    key: "cruising-ferro",
    style: "swiss",
    title: "Ferro Club",
    when: "Martedì-domenica 21-04",
    where: "Leather, fetish, cruising",
    colors: ["#f1ede4", "#111", "#c1121f"],
  },
  {
    key: "flyer-frastuono",
    style: "techno",
    title: "Frastuono",
    when: "Techno queer · 23 → 06",
    where: "Capannone 7 · Corsico",
    colors: ["#050505", "#f0f0f0", "#39ff14"],
  },
  {
    key: "flyer-colosso",
    style: "giant",
    title: "COLOSSO 10",
    when: "30.01 · location segreta",
    where: "",
    colors: ["#0a0a0a", "#ffffff", "#ff2a2a"],
  },
  {
    key: "flyer-ghiaccio",
    style: "opart",
    title: "Scivolone",
    when: "Venerdì · 20:00-23:30",
    where: "Ghiacciaia Isola",
    colors: ["#f2fbff", "#7cc6ea", "#0b3954"],
  },
  {
    key: "flyer-notte-finlandese",
    style: "calm",
    title: "Notte Finlandese",
    when: "Primo venerdì · 21 → 04",
    where: "Vapore Sauna",
    colors: ["#0b2545", "#8da9c4", "#eef4ed"],
  },
  {
    key: "sauna-vapore",
    style: "lava",
    title: "Vapore",
    when: "Sauna · tutti i giorni 13-01",
    where: "Via dei Vapori, Milano",
    colors: ["#1d3557", "#457b9d", "#a8dadc", "#e9f5f9", "#2a9d8f"],
  },
  {
    key: "sauna-bagni-nord",
    style: "vertical",
    title: "Bagni Nord",
    when: "Sauna · piscina · giardino",
    where: "Cinisello Balsamo",
    colors: [
      "#f3fbf6",
      "#1f4a3a",
      "#7fc8a9",
      "#3a8f6f",
      "#bfe3d0",
      "#2f6b52",
      "#9ed8bd",
      "#5aa985",
    ],
  },
  {
    key: "flyer-xmas-tana",
    style: "ticket",
    title: "Christmas Party",
    when: "23 dicembre · 21:00",
    where: "La Tana",
    colors: ["#0f3d2e", "#fdf6e3", "#0f3d2e", "#c1121f"],
  },
  {
    key: "bar-lanterna",
    style: "polaroid",
    title: "Lanterna",
    when: "Bar · martedì-domenica 18-02",
    where: "Porta Venezia",
    colors: ["#2a1b0f", "#ffb703", "#2a1b0f", "#fbf7ee"],
  },
  {
    key: "bar-mammut",
    style: "outline",
    title: "Mammut",
    when: "Bear bar · gio-sab 21-03",
    where: "Viale dei Mammut",
    colors: ["#f4ecd8", "#3b2a1a", "#c68642"],
  },
];

const rngFor = (k) => rng(k);
for (const f of flyers)
  fs.writeFileSync(
    path.join(out, `${f.key}.svg`),
    STYLES[f.style](f, rngFor(f.key)),
  );
const sheet =
  `<!doctype html><meta charset="utf-8"><title>Flyers</title><style>body{background:#222;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;padding:16px}figure{margin:0}img{width:100%;display:block;border-radius:6px}</style>` +
  flyers
    .map(
      (f) =>
        `<figure><img src="/sample/${f.key}.svg" alt=""><figcaption>${f.key} · ${f.style}</figcaption></figure>`,
    )
    .join("");
fs.writeFileSync(path.join(sheetDir, "flyers.html"), sheet);
console.log(flyers.length, "flyers in", out);
