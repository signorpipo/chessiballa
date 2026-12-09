// Draws the extra gallery images listed in details.images of the expanded events, as SVG.
// Three variants: "sala" (the room with lights and crowd, 1600x1000), "interno" (inside a sauna,
// bar or cruising club, 1600x1000), "retro" (back of the flyer with the line-up, 1080x1350).
// Usage: node gallery.mjs <events.json> <outDir> [<sheetDir>]
// The SVGs go to outDir (served at /sample/), the sheet gallery.html to sheetDir.
import fs from "node:fs";
import path from "node:path";

const [, , inFile, out = "flyers", sheetDir = out] = process.argv;
const { events } = JSON.parse(fs.readFileSync(inFile, "utf8"));
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(sheetDir, { recursive: true });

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
const pick = (r, list) => list[Math.floor(r() * list.length)];
const wrap = (text, max) =>
  text.split(" ").reduce((lines, w) => {
    const last = lines.at(-1);
    if (last && (last + " " + w).length <= max)
      lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
    return lines;
  }, []);
const svg = (w, h, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`;
const T = (x, y, s, a = {}) =>
  `<text x="${x}" y="${y}" font-family="${a.font ?? "Arial, sans-serif"}" font-size="${a.size ?? 40}" font-weight="${a.weight ?? 700}" fill="${a.fill ?? "#fff"}" text-anchor="${a.anchor ?? "start"}"${a.ls ? ` letter-spacing="${a.ls}"` : ""}>${esc(s)}</text>`;
const blur = (id, sd) =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;

// ---------- sala: the dance floor ----------
const SALA_PALETTES = {
  dance: [
    ["#ff2d6f", "#2de2ff", "#120016"],
    ["#ffd500", "#ff3b00", "#170800"],
    ["#00ff9c", "#ff00c8", "#00110b"],
    ["#4d7cff", "#ff8a00", "#05081a"],
  ],
  sauna: [["#7fe7d8", "#ffffff", "#062022"]],
  bar: [["#ffb347", "#ff5e3a", "#1a0a02"]],
  cruising: [["#ff1f1f", "#ff7a00", "#140000"]],
};
function sala(e, r) {
  const W = 1600,
    H = 1000;
  const [c1, c2, bg] = pick(r, SALA_PALETTES[e.kind] ?? SALA_PALETTES.dance);
  let defs =
    blur("haze", 60) +
    blur("soft", 8) +
    `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#000"/></linearGradient>`;
  let body = `<rect width="${W}" height="${H}" fill="url(#bg)"/>`;
  // light beams from the ceiling
  const beams = 4 + Math.floor(r() * 4);
  for (let i = 0; i < beams; i++) {
    const x = 100 + r() * (W - 200),
      spread = 120 + r() * 220,
      tilt = (r() - 0.5) * 700,
      col = i % 2 ? c1 : c2;
    defs += `<linearGradient id="b${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".85"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>`;
    body += `<polygon points="${x - 10},0 ${x + 10},0 ${x + tilt + spread},${H} ${x + tilt - spread},${H}" fill="url(#b${i})" opacity=".55"/>`;
  }
  // haze and light dots
  body += `<ellipse cx="${W * r()}" cy="${H * 0.55}" rx="600" ry="180" fill="${c1}" opacity=".18" filter="url(#haze)"/>`;
  body += `<ellipse cx="${W * r()}" cy="${H * 0.45}" rx="500" ry="160" fill="${c2}" opacity=".15" filter="url(#haze)"/>`;
  for (let i = 0; i < 70; i++)
    body += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * H * 0.6).toFixed(0)}" r="${(2 + r() * 5).toFixed(1)}" fill="${r() > 0.5 ? c1 : c2}" opacity="${(0.3 + r() * 0.6).toFixed(2)}" filter="url(#soft)"/>`;
  // DJ booth on dance floors
  if (e.kind === "dance")
    body += `<rect x="${W / 2 - 220}" y="${H * 0.5}" width="440" height="60" rx="6" fill="#000" stroke="${c1}" stroke-width="3"/><circle cx="${W / 2}" cy="${H * 0.5 - 30}" r="26" fill="#000"/>`;
  // crowd: three rows of silhouettes, the front row bigger and darker
  for (const [row, y0, scale, shade] of [
    [0, 0.68, 0.7, "#0b0b0b"],
    [1, 0.78, 0.9, "#050505"],
    [2, 0.9, 1.15, "#000"],
  ]) {
    for (let x = -40 + r() * 60; x < W + 60; x += (70 + r() * 50) * scale) {
      const y = H * y0 + (r() - 0.5) * 30,
        s = scale * (0.85 + r() * 0.3);
      body += `<ellipse cx="${x}" cy="${y + 95 * s}" rx="${52 * s}" ry="${70 * s}" fill="${shade}"/><circle cx="${x}" cy="${y}" r="${26 * s}" fill="${shade}"/>`;
      if (r() < 0.22 + row * 0.04) {
        const side = r() > 0.5 ? 1 : -1;
        body += `<path d="M${x + side * 30 * s} ${y + 60 * s} L${x + side * 70 * s} ${y - 90 * s}" stroke="${shade}" stroke-width="${18 * s}" stroke-linecap="round"/>`;
      }
    }
  }
  return svg(W, H, body, defs);
}

// ---------- interno: inside a place ----------
function interno(e, r) {
  const W = 1600,
    H = 1000;
  let defs = blur("steam", 40) + blur("glow", 18),
    body = "";
  if (e.kind === "sauna") {
    const woods = ["#8a5a32", "#9c6a3d", "#7b4d29", "#a87445"];
    body += `<rect width="${W}" height="${H}" fill="#5c3a1e"/>`;
    for (let x = 0; x < W; x += 64)
      body += `<rect x="${x}" y="0" width="60" height="${H * 0.62}" fill="${pick(r, woods)}"/>`;
    for (const [y, h] of [
      [H * 0.62, 70],
      [H * 0.78, 70],
    ]) {
      body += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="#b07a48"/><rect x="0" y="${y + h}" width="${W}" height="14" fill="#3b2412"/>`;
    }
    body += `<rect x="0" y="${H * 0.94}" width="${W}" height="${H * 0.06}" fill="#2a190c"/>`;
    body += `<rect x="${W * 0.8}" y="${H * 0.15}" width="120" height="160" rx="8" fill="#ffcf7a" opacity=".85" filter="url(#glow)"/>`;
    for (let i = 0; i < 9; i++)
      body += `<ellipse cx="${r() * W}" cy="${H * (0.2 + r() * 0.6)}" rx="${200 + r() * 250}" ry="${70 + r() * 70}" fill="#fff" opacity="${(0.12 + r() * 0.18).toFixed(2)}" filter="url(#steam)"/>`;
  } else if (e.kind === "bar") {
    const glass = [
      "#2ec27e",
      "#e5a50a",
      "#c01c28",
      "#3584e4",
      "#f6f5f4",
      "#9141ac",
    ];
    const wall = pick(r, ["#1b0f08", "#0d1b1e", "#2a0c1c", "#14140f"]);
    body += `<rect width="${W}" height="${H}" fill="${wall}"/>`;
    const shelves =
      r() > 0.5 ? [H * 0.18, H * 0.36, H * 0.54] : [H * 0.26, H * 0.5];
    for (const y of shelves) {
      body += `<rect x="80" y="${y + 120}" width="${W - 160}" height="12" fill="#6b4423"/>`;
      for (let x = 110; x < W - 120; x += 34 + r() * 30) {
        const h = 60 + r() * 60,
          col = pick(r, glass);
        body += `<rect x="${x}" y="${y + 120 - h}" width="24" height="${h}" rx="6" fill="${col}" opacity=".85"/><rect x="${x + 7}" y="${y + 120 - h - 22}" width="10" height="24" fill="${col}" opacity=".85"/>`;
      }
    }
    const lamp = pick(r, ["#ffb347", "#ff5ea8", "#7ad7ff"]),
      n = 2 + Math.floor(r() * 3);
    for (const x of Array.from(
      { length: n },
      (_, i) => (W * (i + 1)) / (n + 1),
    ))
      body += `<line x1="${x}" y1="0" x2="${x}" y2="90" stroke="#000" stroke-width="3"/><circle cx="${x}" cy="110" r="60" fill="${lamp}" opacity=".5" filter="url(#glow)"/><path d="M${x - 40} 110 Q${x} 60 ${x + 40} 110 Z" fill="${lamp}"/>`;
    body += `<rect x="0" y="${H * 0.74}" width="${W}" height="${H * 0.26}" fill="#3d2311"/><rect x="0" y="${H * 0.74}" width="${W}" height="18" fill="#8b5a2b"/>`;
    for (let x = 140; x < W; x += 260 + r() * 80)
      body += `<circle cx="${x}" cy="${H * 0.69}" r="34" fill="#000"/><ellipse cx="${x}" cy="${H * 0.8}" rx="60" ry="70" fill="#000"/>`;
  } else {
    // cruising: a dark corridor in perspective with red light and doors
    body += `<rect width="${W}" height="${H}" fill="#050000"/>`;
    const vx = W * (0.4 + r() * 0.2),
      vy = H * 0.45;
    body += `<polygon points="0,0 ${vx - 60},${vy - 60} ${vx - 60},${vy + 60} 0,${H}" fill="#1a0202"/><polygon points="${W},0 ${vx + 60},${vy - 60} ${vx + 60},${vy + 60} ${W},${H}" fill="#140101"/>`;
    body += `<polygon points="0,${H} ${vx - 60},${vy + 60} ${vx + 60},${vy + 60} ${W},${H}" fill="#0a0000"/>`;
    for (const t of [0.15, 0.4, 0.65]) {
      const x = t * (vx - 60),
        y1 = t * (vy - 60),
        y2 = H - t * (H - vy - 60),
        w = (1 - t) * 90;
      body += `<rect x="${x + 20}" y="${y1 + (y2 - y1) * 0.2}" width="${w}" height="${(y2 - y1) * 0.7}" fill="#2b0505" stroke="#ff1f1f" stroke-opacity=".4" stroke-width="2"/>`;
      body += `<rect x="${W - x - 20 - w}" y="${y1 + (y2 - y1) * 0.2}" width="${w}" height="${(y2 - y1) * 0.7}" fill="#260404" stroke="#ff1f1f" stroke-opacity=".4" stroke-width="2"/>`;
    }
    body += `<rect x="${vx - 60}" y="${vy - 60}" width="120" height="120" fill="#ff1f1f" opacity=".7" filter="url(#glow)"/>`;
    body += `<circle cx="${vx}" cy="${vy - 20}" r="16" fill="#000"/><ellipse cx="${vx}" cy="${vy + 25}" rx="20" ry="32" fill="#000"/>`;
  }
  return svg(W, H, body, defs);
}

// ---------- retro: back of the flyer ----------
const RETRO = [
  { bg: "#f2ede4", ink: "#111", accent: "#ff3b30" },
  { bg: "#111", ink: "#f5f5f5", accent: "#d4ff00" },
  { bg: "#ffd500", ink: "#111", accent: "#111" },
  { bg: "#0b2bff", ink: "#fff", accent: "#ff9ad5" },
  { bg: "#ff5c8a", ink: "#1a0010", accent: "#fff" },
];
const DAY = [
  "domenica",
  "lunedì",
  "martedì",
  "mercoledì",
  "giovedì",
  "venerdì",
  "sabato",
];
const dateIt = (iso) =>
  new Date(iso + "T12:00Z").toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
function when(e) {
  const d = e.startsAt.slice(0, 10),
    day = DAY[new Date(d + "T12:00Z").getUTCDay()];
  if (e._origin === "weekly") return `ogni ${day}`;
  if (e._origin === "monthly") return `un ${day} al mese`;
  if (e._origin === "seasonal") return `ogni ${day}, solo d'inverno`;
  return dateIt(d);
}
function retro(e, r) {
  const W = 1080,
    H = 1350,
    p = pick(r, RETRO),
    d = e.details;
  const name = e.name.split(":")[0];
  let y = 150,
    body = `<rect width="${W}" height="${H}" fill="${p.bg}"/>`;
  const nameLines = wrap(name.toUpperCase(), 12);
  const size = Math.min(
    120,
    Math.floor(960 / (Math.max(...nameLines.map((l) => l.length)) * 0.82)),
  );
  for (const l of nameLines) {
    body += T(60, y, l, {
      size,
      weight: 900,
      fill: p.ink,
      font: "Arial Black, Arial, sans-serif",
    });
    y += size * 1.0;
  }
  body += `<rect x="60" y="${y - 30}" width="${W - 120}" height="8" fill="${p.accent}"/>`;
  y += 50;
  const section = (label, names, big) => {
    if (!names.length) return;
    body += T(60, y, label, {
      size: 26,
      weight: 700,
      fill: p.accent,
      font: "Courier New, monospace",
      ls: 6,
    });
    y += big * 1.1;
    for (const n of names) {
      body += T(60, y, n, { size: big, weight: 800, fill: p.ink });
      y += big * 1.15;
    }
    y += 30;
  };
  section("LINE-UP", d.djs, d.djs.length > 2 ? 60 : 72);
  section("SUL PALCO", d.performers, 48);
  const time =
    e.startsAt.length > 10
      ? `dalle ${e.startsAt.slice(11, 16)}${e.endsAt ? ` alle ${e.endsAt.slice(11, 16)}` : ""}`
      : "orario da annunciare";
  const info = [
    when(e),
    time,
    [e.venue, e.address].filter(Boolean).join(", "),
    e.price,
    d.dressCode && `dress code: ${d.dressCode}`,
  ].filter(Boolean);
  y = Math.max(y, H - 110 - info.length * 46 - (d.notes ? 90 : 0));
  body += `<rect x="60" y="${y - 50}" width="${W - 120}" height="3" fill="${p.ink}" opacity=".5"/>`;
  for (const l of info) {
    body += T(60, y, l, { size: 34, weight: 600, fill: p.ink });
    y += 46;
  }
  if (d.notes)
    for (const l of wrap(d.notes, 52).slice(0, 2)) {
      body += T(60, y + 10, l, {
        size: 26,
        weight: 400,
        fill: p.ink,
        font: "Courier New, monospace",
      });
      y += 36;
    }
  return svg(W, H, body);
}

// ---------- run ----------
const DRAW = { sala, interno, retro };
const done = new Set();
for (const e of events) {
  for (const url of e.details.images) {
    const file = url
      .split("/")
      .pop()
      .replace(/\.(jpg|svg)$/, "");
    if (done.has(file)) continue;
    done.add(file);
    const variant = file.split("-").pop();
    fs.writeFileSync(
      path.join(out, `${file}.svg`),
      DRAW[variant](e, rng(file)),
    );
  }
}
const files = [...done].sort();
const sheet =
  `<!doctype html><meta charset="utf-8"><title>Galleria</title><style>body{background:#222;color:#ddd;font:14px sans-serif;margin:20px;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}img{width:100%;display:block}</style>` +
  files
    .map(
      (f) =>
        `<figure><img src="/sample/${f}.svg"><figcaption>${f}</figcaption></figure>`,
    )
    .join("");
fs.writeFileSync(path.join(sheetDir, "gallery.html"), sheet);
console.log(files.length, "gallery images");
