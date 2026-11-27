// The World in One Day - 26 November 2026
// A program that draws a one-page newspaper front page summing up the
// world news of Thursday, 26 November 2026, and writes it to entry.png.
// Everything is drawn in code: a hand-built 5x7 bitmap font, a small
// rasterizer, and a PNG encoder written on the Node standard library.
// No network, no clock, no randomness: the same bytes come out of
// every run.

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const W = 1024;
const H = 1024;
const PAPER = [250, 246, 236];
const INK = [26, 26, 26];
const RED = [178, 34, 34];
const BLUE = [30, 80, 140];
const GOLD = [176, 132, 40];
const GREY = [110, 108, 100];

// ---- framebuffer -------------------------------------------------
const fb = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  fb[i * 3] = PAPER[0];
  fb[i * 3 + 1] = PAPER[1];
  fb[i * 3 + 2] = PAPER[2];
}

function setPx(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  fb[o] = c[0];
  fb[o + 1] = c[1];
  fb[o + 2] = c[2];
}

function fillRect(x, y, w, h, c) {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const o = (yy * W + xx) * 3;
      fb[o] = c[0];
      fb[o + 1] = c[1];
      fb[o + 2] = c[2];
    }
  }
}

function drawLine(x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setPx(x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

function fillCircle(cx, cy, r, c) {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) setPx(cx + x, cy + y, c);
    }
  }
}

function fillEllipse(cx, cy, rx, ry, c) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
        setPx(cx + x, cy + y, c);
      }
    }
  }
}

function drawRectOutline(x, y, w, h, c) {
  fillRect(x, y, w, 1, c);
  fillRect(x, y + h - 1, w, 1, c);
  fillRect(x, y, 1, h, c);
  fillRect(x + w - 1, y, 1, h, c);
}

// ---- PNG encoder -------------------------------------------------
const CRC_TABLE = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG() {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- 5x7 bitmap font ----------------------------------------------
// Each glyph is 7 rows of 5 cells; '#' is ink, '.' is paper.
const FONT = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
  "'": ["..#..", "..#..", ".....", ".....", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "%": ["##..#", "##.#.", "...#.", "..#..", ".#...", "#.##.", "#..##"],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "&": [".##..", "#..#.", "#..#.", ".#...", "#.#.#", "#..#.", ".##.#"],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
  "+": [".....", "..#..", "..#..", ".###.", "..#..", "..#..", "....."],
  "=": [".....", ".....", ".###.", ".....", ".###.", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "@": [".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".###."],
  "*": [".....", ".#.#.", "..#..", ".###.", "..#..", ".#.#.", "....."],
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
};

function textWidth(text, scale) {
  return text.length * 6 * scale - scale;
}

function drawText(text, x, y, scale, color) {
  const upper = text.toUpperCase();
  let cx = x;
  for (const ch of upper) {
    const glyph = FONT[ch] || FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "#") {
          fillRect(cx + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(text, cx, y, scale, color) {
  drawText(text, cx - Math.floor(textWidth(text, scale) / 2), y, scale, color);
}

// Greedy word wrap: returns lines that fit maxWidth pixels at scale.
function wrapText(text, maxWidth, scale) {
  const words = text.toUpperCase().split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line === "" ? word : line + " " + word;
    if (textWidth(trial, scale) <= maxWidth || line === "") {
      line = trial;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

function drawParagraph(text, x, y, maxWidth, scale, color, lineGap) {
  const lines = wrapText(text, maxWidth, scale);
  const step = 7 * scale + lineGap;
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * step, scale, color);
  }
  return lines.length;
}

// ---- stories -------------------------------------------------------
// Seven verified stories from Thursday, 26 November 2026.
const LEAD = {
  kicker: "WASHINGTON - TRADE",
  headline: "US UNVEILS SWEEPING TARIFFS ON 14 ECONOMIES",
  body: "Washington unveils a new tariff schedule covering fourteen economies, with China capped at 20 percent. A hearing is set for 25 January as exporters brace for higher costs and markets weigh the fallout.",
};

const STORIES = [
  {
    kicker: "CAIRO - BLAST",
    headline: "FUEL TANKER BLAST KILLS 31 IN CAIRO",
    body: "A fuel tanker explodes in Cairo, killing 31 people and injuring dozens more as firefighters battle the blaze through the night.",
    icon: "burst",
  },
  {
    kicker: "NEW YORK - PARADE",
    headline: "STORM POSTPONES MACY'S PARADE",
    body: "The Macy's Thanksgiving Day Parade is postponed for the first time in 100 years as a storm knocks out power to 900,000 homes.",
    icon: "balloon",
  },
  {
    kicker: "KYIV - WAR",
    headline: "RUSSIAN STRIKES HIT KYIV AND KHARKIV",
    body: "Russian forces launch 113 drones at Kyiv and Kharkiv overnight, killing at least three people and damaging homes and power lines.",
    icon: "bolt",
  },
  {
    kicker: "GULF - ENERGY",
    headline: "TANKER HIT BY MINE NEAR HORMUZ",
    body: "A tanker carrying two million barrels is struck by a mine near the Strait of Hormuz, sending oil prices higher and insurers on alert.",
    icon: "ship",
  },
  {
    kicker: "BOGOR - DISASTER",
    headline: "GOLD MINE FLOOD KILLS 13 IN BOGOR",
    body: "Floodwater swamps an illegal gold mine in Bogor, killing 13 miners while rescuers search for 13 more still trapped underground.",
    icon: "mine",
  },
  {
    kicker: "NFL - THANKSGIVING",
    headline: "BEARS AND EAGLES WIN THANKSGIVING THRILLERS",
    body: "The Bears edge the Lions 39-35 and the Eagles beat the Cowboys 39-38 in a pair of Thanksgiving classics decided in the final minutes.",
    icon: "ball",
  },
];

// ---- small illustrations -------------------------------------------
// Each icon draws inside a box (x, y, w, h) using ink and accent colors.

function iconBurst(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  const r = Math.min(w, h) / 2 - 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const len = i % 2 === 0 ? r : r * 0.55;
    drawLine(
      cx,
      cy,
      Math.round(cx + Math.cos(a) * len),
      Math.round(cy + Math.sin(a) * len),
      RED
    );
  }
  fillCircle(cx, cy, Math.max(4, Math.floor(r * 0.28)), GOLD);
  fillCircle(cx, cy, Math.max(2, Math.floor(r * 0.12)), INK);
}

function iconBalloon(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h * 0.38);
  fillEllipse(cx, cy, Math.floor(w * 0.30), Math.floor(h * 0.30), RED);
  fillRect(cx - 2, cy + Math.floor(h * 0.30), 4, 6, INK);
  drawLine(cx - 6, cy + Math.floor(h * 0.30) + 6, cx - 10, y + h - 4, INK);
  drawLine(cx, cy + Math.floor(h * 0.30) + 6, cx, y + h - 4, INK);
  drawLine(cx + 6, cy + Math.floor(h * 0.30) + 6, cx + 10, y + h - 4, INK);
  fillCircle(cx - 14, y + h - 6, 3, BLUE);
  fillCircle(cx, y + h - 6, 3, BLUE);
  fillCircle(cx + 14, y + h - 6, 3, BLUE);
}

function fillPolygon(pts, c) {
  let minY = pts[0][1];
  let maxY = pts[0][1];
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  for (let y = minY; y <= maxY; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        const t = (y - a[1]) / (b[1] - a[1]);
        xs.push(Math.round(a[0] + t * (b[0] - a[0])));
      }
    }
    if (xs.length >= 2) {
      xs.sort((p, q) => p - q);
      for (let x = xs[0]; x <= xs[xs.length - 1]; x++) setPx(x, y, c);
    }
  }
}

function iconBolt(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const top = y + 4;
  const bot = y + h - 16;
  const mid = y + Math.floor(h * 0.55);
  const pts = [
    [cx + 8, top],
    [cx - 8, mid],
    [cx + 1, mid],
    [cx - 8, bot],
    [cx + 10, mid - 8],
    [cx + 1, mid - 8],
  ];
  fillPolygon(pts, GOLD);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    drawLine(a[0], a[1], b[0], b[1], INK);
  }
  fillCircle(cx, y + h - 8, 3, INK);
  fillCircle(cx + 12, y + h - 8, 3, INK);
  fillCircle(cx - 12, y + h - 8, 3, INK);
}

function iconShip(x, y, w, h) {
  const hullY = y + Math.floor(h * 0.62);
  // hull: a flat-bottomed trapezoid
  for (let row = 0; row < Math.floor(h * 0.22); row++) {
    const inset = row;
    drawLine(x + 4 + inset, hullY + row, x + w - 4 - inset, hullY + row, INK);
  }
  fillRect(x + 8, hullY - 16, Math.floor(w * 0.30), 16, BLUE);
  fillRect(x + 8 + Math.floor(w * 0.30) + 4, hullY - 12, Math.floor(w * 0.22), 12, RED);
  fillRect(x + w - 18, hullY - 26, 5, 26, INK);
  drawLine(x + 2, hullY + Math.floor(h * 0.22) + 6, x + w - 2, hullY + Math.floor(h * 0.22) + 6, BLUE);
  drawLine(x + 10, hullY + Math.floor(h * 0.22) + 12, x + w - 10, hullY + Math.floor(h * 0.22) + 12, BLUE);
}

function iconMine(x, y, w, h) {
  const base = y + h - 6;
  // mountain
  drawLine(x + 4, base, x + Math.floor(w / 2), y + 6, INK);
  drawLine(x + Math.floor(w / 2), y + 6, x + w - 4, base, INK);
  drawLine(x + 4, base, x + w - 4, base, INK);
  // tunnel mouth
  fillRect(x + Math.floor(w / 2) - 8, base - 16, 16, 16, INK);
  fillRect(x + Math.floor(w / 2) - 5, base - 13, 10, 13, PAPER);
  // water line
  drawLine(x + 2, base - 24, x + Math.floor(w / 2) - 10, base - 24, BLUE);
  drawLine(x + Math.floor(w / 2) + 10, base - 24, x + w - 2, base - 24, BLUE);
  // pickaxe marks
  drawLine(x + 10, y + 12, x + 18, y + 20, GOLD);
  drawLine(x + w - 18, y + 12, x + w - 10, y + 20, GOLD);
}

function iconBall(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  fillEllipse(cx, cy, Math.floor(w * 0.34), Math.floor(h * 0.22), INK);
  drawLine(cx - 14, cy, cx + 14, cy, PAPER);
  for (let i = -2; i <= 2; i++) {
    drawLine(cx + i * 5, cy - 3, cx + i * 5, cy + 3, PAPER);
  }
  // goalpost
  drawLine(x + 4, y + 8, x + 4, y + h - 8, GOLD);
  drawLine(x + w - 4, y + 8, x + w - 4, y + h - 8, GOLD);
  drawLine(x + 4, y + 8, x + w - 4, y + 8, GOLD);
}

function iconBars(x, y, w, h) {
  const heights = [0.35, 0.55, 0.45, 0.8, 1.0];
  const bw = Math.floor(w / 7);
  for (let i = 0; i < heights.length; i++) {
    const bh = Math.floor(h * heights[i]);
    const bx = x + 6 + i * (bw + 4);
    fillRect(bx, y + h - bh, bw, bh, i === 4 ? RED : BLUE);
  }
  drawLine(x + 2, y + h - 1, x + w - 2, y + h - 1, INK);
  drawLine(x + 2, y + 2, x + 2, y + h - 1, INK);
}

const ICONS = {
  burst: iconBurst,
  balloon: iconBalloon,
  bolt: iconBolt,
  ship: iconShip,
  mine: iconMine,
  ball: iconBall,
  bars: iconBars,
};

// ---- page layout ----------------------------------------------------
const M = 36; // margin
const CW = W - 2 * M; // content width: 952

function drawMasthead() {
  drawTextCentered("THE WORLD IN ONE DAY", Math.floor(W / 2), 40, 5, INK);
  fillRect(M, 96, CW, 3, INK);
  fillRect(M, 102, CW, 1, INK);
  drawText("VOL. 1 - NO. 330", M, 114, 1, GREY);
  drawTextCentered("THURSDAY, 26 NOVEMBER 2026", Math.floor(W / 2), 112, 2, INK);
  drawText("PRICE: FREE", W - M - textWidth("PRICE: FREE", 1), 114, 1, GREY);
  fillRect(M, 140, CW, 2, INK);
}

function drawLead() {
  const y0 = 156;
  const textW = 600;
  drawText(LEAD.kicker, M, y0, 1, RED);
  const headLines = wrapText(LEAD.headline, textW, 3);
  for (let i = 0; i < headLines.length; i++) {
    drawText(headLines[i], M, y0 + 20 + i * 25, 3, INK);
  }
  const bodyY = y0 + 20 + headLines.length * 25 + 10;
  drawParagraph(LEAD.body, M, bodyY, textW, 2, INK, 4);
  const bodyLines = wrapText(LEAD.body, textW, 2).length;
  drawText(
    "BY THE WORLD IN ONE DAY DESK",
    M,
    bodyY + bodyLines * 18 + 10,
    1,
    GREY
  );
  // illustration: tariff bars on the right
  const ix = M + textW + 24;
  const iw = W - M - ix;
  drawRectOutline(ix, y0 + 4, iw, 184, INK);
  iconBars(ix + 10, y0 + 14, iw - 20, 140);
  drawTextCentered("NEW TARIFFS: CHINA CAPPED AT 20%", ix + Math.floor(iw / 2), y0 + 164, 1, INK);
  // day-in-brief strip fills the lower half of the lead block
  drawRectOutline(M, 356, CW, 68, INK);
  drawTextCentered("THE DAY IN BRIEF", Math.floor(W / 2), 366, 1, RED);
  drawTextCentered(
    "TARIFF HEARING SET FOR 25 JANUARY - MACY'S PARADE DELAYED FOR THE FIRST TIME IN 100 YEARS",
    Math.floor(W / 2),
    384,
    1,
    INK
  );
  drawTextCentered(
    "113 DRONES OVER KYIV AND KHARKIV - TANKER STRUCK NEAR HORMUZ - 900,000 HOMES WITHOUT POWER",
    Math.floor(W / 2),
    400,
    1,
    INK
  );
  fillRect(M, 440, CW, 2, INK);
}

function drawCard(story, cx, cy, w, h) {
  drawText(story.kicker, cx, cy, 1, RED);
  const iconBox = 64;
  ICONS[story.icon](cx + w - iconBox, cy + 2, iconBox, iconBox);
  const headLines = wrapText(story.headline, w - iconBox - 12, 2);
  for (let i = 0; i < headLines.length && i < 2; i++) {
    drawText(headLines[i], cx, cy + 16 + i * 17, 2, INK);
  }
  // Body starts below the icon box so text never runs under an icon.
  const bodyY = cy + 72;
  const bodyLines = wrapText(story.body, w, 1);
  for (let i = 0; i < bodyLines.length && i < 4; i++) {
    drawText(bodyLines[i], cx, bodyY + i * 10, 1, INK);
  }
  void h;
}

function drawGrid() {
  const y0 = 456;
  const rowH = 164;
  const gapY = 12;
  const colW = Math.floor((CW - 20) / 2);
  for (let i = 0; i < STORIES.length; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const cx = M + col * (colW + 20);
    const cy = y0 + row * (rowH + gapY);
    drawCard(STORIES[i], cx, cy, colW, rowH);
  }
  // column divider
  fillRect(M + colW + 10, y0, 1, 3 * rowH + 2 * gapY, GREY);
  // row dividers
  fillRect(M, y0 + rowH + 6, CW, 1, GREY);
  fillRect(M, y0 + 2 * rowH + gapY + 6, CW, 1, GREY);
}

function drawFooter() {
  fillRect(M, 984, CW, 2, INK);
  drawTextCentered(
    "DRAWN ENTIRELY IN CODE - NO PHOTOS - SEVEN STORIES, ONE PAGE",
    Math.floor(W / 2),
    996,
    1,
    GREY
  );
}

function main() {
  drawMasthead();
  drawLead();
  drawGrid();
  drawFooter();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, encodePNG());
}

main();
