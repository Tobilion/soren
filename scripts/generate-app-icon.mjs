// Generates the Windows app icon set from the Soren brand mark geometry.
// Pure Node PNG/ICO encoding — no image dependency. Run: node scripts/generate-app-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const size = 256;
const assets = path.join(import.meta.dirname, '..', 'assets');

const pixels = new Uint8Array(size * size * 4);
const background = [17, 24, 39, 255]; // deep navy
const mark = [245, 247, 252, 255]; // off-white

function roundedRect(x0, y0, x1, y1, radius) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const cx = Math.min(Math.max(x, x0 + radius), x1 - radius);
      const cy = Math.min(Math.max(y, y0 + radius), y1 - radius);
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) {
        const i = (y * size + x) * 4;
        pixels.set(mark, i);
      }
    }
  }
}

for (let y = 0; y < size; y += 1) {
  for (let x = 0; x < size; x += 1) {
    const i = (y * size + x) * 4;
    pixels.set(background, i);
    // Rounded square tile.
    const cx = Math.min(Math.max(x, 28), size - 29);
    const cy = Math.min(Math.max(y, 28), size - 29);
    if ((x - cx) ** 2 + (y - cy) ** 2 > 28 ** 2) pixels[i + 3] = 0;
  }
}

// Geometric "S" from src/shell/brand/soren-mark.svg.ts, scaled to the tile.
roundedRect(52, 44, 204, 92, 20); // top bar
roundedRect(88, 92, 204, 140, 12); // middle bar
roundedRect(52, 140, 204, 188, 20); // bottom bar
roundedRect(88, 116, 120, 164, 12); // left join to bottom bar
roundedRect(176, 68, 208, 116, 12); // right join to middle bar

function chunk(type, buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(buffer.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), buffer]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc(size * (1 + size * 4));
for (let y = 0; y < size; y += 1) {
  const rowStart = y * (1 + size * 4);
  raw[rowStart] = 0; // filter: none
  Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(raw, rowStart + 1);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2); // icon
header.writeUInt16LE(1, 4); // one image
const entry = Buffer.alloc(16);
entry[0] = 0; // 256 px
entry[1] = 0; // 256 px
entry[2] = 0; // palette
entry[3] = 0; // reserved
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bits per pixel
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(header.length + entry.length, 12);
const ico = Buffer.concat([header, entry, png]);

fs.mkdirSync(assets, { recursive: true });
fs.writeFileSync(path.join(assets, 'icon.png'), png);
fs.writeFileSync(path.join(assets, 'icon.ico'), ico);
console.log(`Wrote assets/icon.png (${png.length} bytes) and assets/icon.ico (${ico.length} bytes)`);
