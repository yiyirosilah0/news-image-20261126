// "The World in One Day — 26 November 2026"
// A newspaper front page drawn entirely in code.
// Node standard library only. No network, no clock, no randomness:
// the same input always produces the same PNG bytes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

// ---------------------------------------------------------------------------
// Page geometry and palette
// ---------------------------------------------------------------------------
const W = 1024;
const H = 1024;
const M = 36; // margin
const PAPER = [247, 240, 220];
const INK = [22, 19, 16];
const RED = [168, 32, 36];
const NAVY = [31, 60, 96];
const GREEN = [46, 112, 80];
const GOLD = [178, 140, 48];
const GREY = [112, 106, 94];
const WHITE = [255, 255, 255];

// ---------------------------------------------------------------------------
// Raster canvas: one RGB buffer plus small drawing helpers.
// ---------------------------------------------------------------------------
const px = new Uint8Array(W * H * 3);

function paint(c) {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function dot(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x, y, w, h, c) {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) dot(i, j, c);
  }
}

function hrule(x, y, w, c, t = 1) {
  rect(x, y, w, t, c);
}

function vrule(x, y, h, c, t = 1) {
  rect(x, y, t, h, c);
}

function frame(x, y, w, h, c, t = 2) {
  hrule(x, y, w, c, t);
  hrule(x, y + h - t, w, c, t);
  vrule(x, y, h, c, t);
  vrule(x + w - t, y, h, c, t);
}

// Bresenham line.
function seg(x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    dot(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function ring(cx, cy, r, c) {
  for (let a = 0; a < 360; a += 2) {
    const t = (a * Math.PI) / 180;
    dot(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}

function disc(cx, cy, r, c) {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j <= r * r) dot(cx + i, cy + j, c);
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font, drawn row by row from strings.
// ---------------------------------------------------------------------------
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '+': ['00000', '00100', '00100', '01110', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '*': ['00000', '00100', '10101', '01110', '10101', '00100', '00000'],
};

const CW = 6; // 5 pixels of glyph + 1 of spacing

function glyphOf(ch) {
  return FONT[ch] || FONT[' '];
}

function textW(text, s) {
  return text.length * CW * s;
}

function putText(text, x, y, s, c) {
  const upper = text.toUpperCase();
  let cx = x;
  for (const ch of upper) {
    const g = glyphOf(ch);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row][col] === '1') rect(cx + col * s, y + row * s, s, s, c);
      }
    }
    cx += CW * s;
  }
}

function putCentred(text, cx, y, s, c) {
  putText(text, cx - Math.floor(textW(text, s) / 2), y, s, c);
}

// Greedy word wrap to a maximum pixel width.
function wrap(text, maxW, s) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const trial = cur === '' ? w : cur + ' ' + w;
    if (textW(trial, s) <= maxW) {
      cur = trial;
    } else {
      if (cur !== '') lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// Little illustrations, one per story. Each draws inside a small box.
// ---------------------------------------------------------------------------

// Rising tariff bars with a percent sign above them.
function drawTariff(x, y, w, h) {
  const base = y + h - 8;
  const bw = 16;
  const gap = 10;
  const heights = [18, 30, 44, 58];
  const cols = [NAVY, GREY, GOLD, RED];
  for (let i = 0; i < 4; i++) {
    rect(x + 6 + i * (bw + gap), base - heights[i], bw, heights[i], cols[i]);
  }
  hrule(x + 2, base, w - 4, INK, 2);
  // Percent sign sitting just above the tallest bar.
  putText('%', x + 78, y + 86, 3, RED);
}

// A fuel tanker truck, side view.
function drawTanker(x, y, w, h) {
  // Tank body
  rect(x + 8, y + 14, 62, 26, NAVY);
  rect(x + 8, y + 14, 62, 6, GOLD);
  // Cab
  rect(x + 72, y + 20, 20, 20, INK);
  rect(x + 76, y + 24, 10, 8, PAPER);
  // Chassis + wheels
  hrule(x + 4, y + 42, w - 8, INK, 3);
  disc(x + 20, y + 50, 7, INK);
  disc(x + 20, y + 50, 3, GREY);
  disc(x + 56, y + 50, 7, INK);
  disc(x + 56, y + 50, 3, GREY);
  disc(x + 82, y + 50, 7, INK);
  disc(x + 82, y + 50, 3, GREY);
  // Flame licks above the tank
  rect(x + 26, y + 2, 5, 10, GOLD);
  rect(x + 40, y + 5, 5, 7, RED);
}

// A parade balloon on a string.
function drawBalloon(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  disc(cx, y + 22, 20, RED);
  disc(cx - 6, y + 16, 6, WHITE);
  ring(cx, y + 22, 20, INK);
  // Knot + string
  rect(cx - 2, y + 42, 4, 4, INK);
  seg(cx, y + 46, cx - 8, y + h - 6, INK);
  seg(cx, y + 46, cx + 8, y + h - 6, INK);
  // Small crowd dots below
  disc(x + 12, y + h - 8, 3, NAVY);
  disc(x + w - 12, y + h - 8, 3, GREEN);
}

// A starburst: an explosion of straight rays.
function drawBurst(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  for (let a = 0; a < 360; a += 30) {
    const t = (a * Math.PI) / 180;
    const r1 = 8;
    const r2 = 26 + (a % 60 === 0 ? 8 : 0);
    seg(
      Math.round(cx + r1 * Math.cos(t)), Math.round(cy + r1 * Math.sin(t)),
      Math.round(cx + r2 * Math.cos(t)), Math.round(cy + r2 * Math.sin(t)),
      RED,
    );
  }
  disc(cx, cy, 6, GOLD);
  disc(cx, cy, 3, RED);
}

// An oil tanker ship on waves.
function drawShip(x, y, w, h) {
  // Hull
  rect(x + 6, y + 34, w - 12, 12, INK);
  rect(x + 6, y + 34, w - 12, 3, RED);
  // Deck containers
  rect(x + 14, y + 22, 18, 12, NAVY);
  rect(x + 36, y + 22, 18, 12, GOLD);
  rect(x + 58, y + 22, 18, 12, GREY);
  // Funnel
  rect(x + w - 20, y + 16, 10, 18, RED);
  // Waves
  for (let i = 0; i < w - 8; i++) {
    const yy = y + h - 8 + Math.round(3 * Math.sin((i / (w - 8)) * Math.PI * 2));
    dot(x + 4 + i, yy, NAVY);
    dot(x + 4 + i, yy + 1, NAVY);
  }
}

// A miner's helmet with its lamp.
function drawHelmet(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  // Dome: narrow at the top, widest at the brim.
  for (let row = 0; row < 22; row++) {
    const d = (23 - row) / 24;
    const half = Math.round(24 * Math.sqrt(1 - d * d));
    rect(cx - half, y + 8 + row, half * 2, 1, GOLD);
  }
  // Brim
  rect(cx - 30, y + 30, 60, 5, INK);
  // Lamp
  disc(cx, y + 18, 5, WHITE);
  ring(cx, y + 18, 5, INK);
  // Light rays
  dot(cx - 12, y + 10, GOLD);
  dot(cx + 12, y + 10, GOLD);
  dot(cx - 16, y + 20, GOLD);
  dot(cx + 16, y + 20, GOLD);
}

// An American football with laces.
function drawFootball(x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  // Ellipse body, row by row
  const rx = 42;
  const ry = 24;
  for (let j = -ry; j <= ry; j++) {
    const half = Math.round(rx * Math.sqrt(1 - (j / ry) * (j / ry)));
    rect(cx - half, cy + j, half * 2, 1, RED);
  }
  // White stripe bands near each end
  for (let j = -ry; j <= ry; j++) {
    const half = Math.round(rx * Math.sqrt(1 - (j / ry) * (j / ry)));
    if (Math.abs(cx - half - (cx - 30)) < 2) rect(cx - half, cy + j, 4, 1, WHITE);
    if (Math.abs(cx + half - (cx + 30)) < 2) rect(cx + half - 4, cy + j, 4, 1, WHITE);
  }
  // Laces
  hrule(cx - 8, cy - 1, 16, WHITE, 2);
  for (let i = -6; i <= 6; i += 4) vrule(cx + i, cy - 5, 9, WHITE, 2);
}

// ---------------------------------------------------------------------------
// Stories: seven verified stories from Thursday, 26 November 2026.
// ---------------------------------------------------------------------------
const LEAD = {
  kicker: 'TRADE - WASHINGTON',
  kickerColor: RED,
  headline: 'US UNVEILS TARIFFS ON 14 ECONOMIES',
  standfirst:
    'WASHINGTON PROPOSES NEW TARIFFS ON 14 TRADING PARTNERS, CHINA CAPPED AT 20%, ' +
    'WITH A PUBLIC HEARING SET FOR 25 JANUARY.',
};

const STORIES = [
  {
    num: '2',
    kicker: 'EGYPT',
    color: RED,
    headline: 'CAIRO TANKER BLAST KILLS 31',
    standfirst:
      "A FUEL TANKER OVERTURNS AND EXPLODES ON CAIRO'S RING ROAD, " +
      'KILLING 31 AND CHARRING 27 VEHICLES.',
    art: drawTanker,
  },
  {
    num: '3',
    kicker: 'THANKSGIVING',
    color: GOLD,
    headline: "MACY'S PARADE POSTPONED BY STORM",
    standfirst:
      "THE MACY'S THANKSGIVING DAY PARADE IS POSTPONED FOR THE FIRST TIME " +
      'IN 100 YEARS AS A STORM CUTS POWER TO 900,000.',
    art: drawBalloon,
  },
  {
    num: '4',
    kicker: 'UKRAINE',
    color: NAVY,
    headline: 'RUSSIAN STRIKES HIT KYIV AND KHARKIV',
    standfirst:
      'RUSSIAN MISSILES AND 113 DRONES HIT UKRAINIAN CITIES, KILLING AT ' +
      'LEAST 3 AND WOUNDING 7 IN KYIV.',
    art: drawBurst,
  },
  {
    num: '5',
    kicker: 'ENERGY',
    color: NAVY,
    headline: 'TANKER HIT BY MINE NEAR HORMUZ',
    standfirst:
      'A SUPERTANKER CARRYING 2M BARRELS IS HIT BY A MINE NEAR THE STRAIT ' +
      'OF HORMUZ AS TENSIONS RISE.',
    art: drawShip,
  },
  {
    num: '6',
    kicker: 'INDONESIA',
    color: GREEN,
    headline: 'BOGOR MINE FLOOD KILLS 13',
    standfirst:
      'HEAVY RAIN FLOODS AN ILLEGAL GOLD MINE IN BOGOR, KILLING 13 WITH ' +
      '13 MORE TRAPPED UNDERGROUND.',
    art: drawHelmet,
  },
  {
    num: '7',
    kicker: 'SPORT',
    color: GREEN,
    headline: 'BEARS AND EAGLES WIN THANKSGIVING THRILLERS',
    standfirst:
      'CHICAGO BEATS DETROIT 39-35 AND PHILADELPHIA RALLIES PAST DALLAS ' +
      '39-38 ON THANKSGIVING DAY.',
    art: drawFootball,
  },
];

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
function drawPage() {
  paint(PAPER);

  // Top rule
  hrule(M, 26, W - 2 * M, RED, 5);

  // Masthead
  putCentred('THE WORLD IN ONE DAY', W / 2, 46, 6, INK);
  putCentred('THURSDAY, 26 NOVEMBER 2026', W / 2, 102, 3, RED);

  // Double rule under the dateline
  hrule(M, 134, W - 2 * M, INK, 3);
  hrule(M, 140, W - 2 * M, INK, 1);

  // ---- Lead story ---------------------------------------------------------
  rect(M, 154, 26, 26, RED);
  putCentred('1', M + 13, 160, 2, WHITE);
  putText(LEAD.kicker, M + 34, 160, 2, LEAD.kickerColor);
  const leadHead = wrap(LEAD.headline, 720, 4);
  let y = 186;
  for (const ln of leadHead) {
    putText(ln, M, y, 4, INK);
    y += 34;
  }
  y += 8;
  const leadBody = wrap(LEAD.standfirst, 720, 2);
  for (const ln of leadBody) {
    putText(ln, M, y, 2, INK);
    y += 17;
  }

  // Tariff bars on the right of the lead story
  drawTariff(792, 168, 192, 180);
  putCentred('TARIFFS - 14 NATIONS', 792 + 96, 356, 2, GREY);

  // Divider under the lead
  hrule(M, 402, W - 2 * M, INK, 2);

  // ---- Grid of six stories -------------------------------------------------
  const colW = 464;
  const colX = [M, M + colW + 24];
  const rowY = [422, 602, 782];
  const rowH = 172;

  // Column divider and row separators
  vrule(M + colW + 12, rowY[0], rowY[2] + rowH - rowY[0], GREY, 1);
  hrule(M, rowY[1] - 6, W - 2 * M, GREY, 1);
  hrule(M, rowY[2] - 6, W - 2 * M, GREY, 1);

  STORIES.forEach((s, i) => {
    const x = colX[i % 2];
    const ry = rowY[Math.floor(i / 2)];

    // Number badge + kicker
    rect(x, ry, 26, 26, s.color);
    putCentred(s.num, x + 13, ry + 6, 2, WHITE);
    putText(s.kicker, x + 34, ry + 6, 2, s.color);

    // Headline, wrapped to the full column width
    const head = wrap(s.headline, colW, 3);
    let ty = ry + 36;
    for (const ln of head) {
      putText(ln, x, ty, 3, INK);
      ty += 25;
    }

    // Standfirst, wrapped to leave room for the illustration
    ty += 6;
    const body = wrap(s.standfirst, colW - 118, 2);
    for (const ln of body) {
      putText(ln, x, ty, 2, INK);
      ty += 14;
    }

    // Illustration at bottom right of the cell
    s.art(x + colW - 104, ry + 88, 104, 76);
  });

  // ---- Footer ---------------------------------------------------------------
  hrule(M, 968, W - 2 * M, INK, 2);
  putCentred('THE WORLD IN ONE DAY - 26 NOVEMBER 2026 - 7 STORIES', W / 2, 982, 2, GREY);
}

// ---------------------------------------------------------------------------
// PNG encoder: CRC32 table built at runtime, then IHDR / IDAT / IEND chunks.
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = W * 3;
  const raw = Buffer.alloc((stride + 1) * H);
  for (let row = 0; row < H; row++) {
    raw[row * (stride + 1)] = 0; // filter: none
    Buffer.from(px.buffer, row * stride, stride).copy(raw, row * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || here;
const outPath = path.join(outDir, 'entry.png');

drawPage();
const png = encodePng();
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, png);
console.log('wrote ' + outPath + ' (' + png.length + ' bytes)');
