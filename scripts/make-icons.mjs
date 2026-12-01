// Generates the app icons (blue background, white printer) without any dependencies.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BLUE = [37, 99, 235];
const WHITE = [255, 255, 255];
// [x0, y0, x1, y1, colour] in 0..1 units; later shapes paint over earlier ones.
const SHAPES = [
  [0.32, 0.2, 0.68, 0.37, WHITE], // paper going in
  [0.22, 0.4, 0.78, 0.66, WHITE], // printer body
  [0.28, 0.56, 0.72, 0.6, BLUE], // output slot
  [0.32, 0.6, 0.68, 0.8, WHITE], // printed sheet
  [0.37, 0.66, 0.63, 0.68, BLUE], // text line
  [0.37, 0.71, 0.58, 0.73, BLUE], // text line
];

function colourAt(u, v) {
  let colour = BLUE;
  for (const [x0, y0, x1, y1, c] of SHAPES) {
    if (u >= x0 && u < x1 && v >= y0 && v < y1) colour = c;
  }
  return colour;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function renderPng(size) {
  const SS = 4; // 4×4 supersampling for smooth edges
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = colourAt((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          sum[0] += c[0];
          sum[1] += c[1];
          sum[2] += c[2];
        }
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = Math.round(sum[0] / (SS * SS));
      raw[o + 1] = Math.round(sum[1] / (SS * SS));
      raw[o + 2] = Math.round(sum[2] / (SS * SS));
      raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(`public/icons/${name}`, renderPng(size));
  console.log(`public/icons/${name} (${size}×${size})`);
}
