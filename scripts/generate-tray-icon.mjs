// Generates a small 16x16 PNG tray icon (dot + first letter of the brand) into
// `assets/tray.png`. Run once when adding a tray icon to the app.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const size = 16;
const out = path.join(import.meta.dirname, '..', 'assets', 'tray.png');

// Simple 16x16 RGBA bitmap: light gray background with a dark dot.
const data = new Uint8Array(size * size * 4);
for (let y = 0; y < size; y += 1) {
  for (let x = 0; x < size; x += 1) {
    const i = (y * size + x) * 4;
    const cx = 8, cy = 8;
    const d2 = (x - cx) ** 2 + (y - cy) ** 2;
    if (d2 <= 36) {
      // dark dot, slightly opaque
      data.set([40, 40, 40, 220], i);
    } else {
      data.set([200, 200, 200, 255], i);
    }
  }
}

function chunk(type, dataBuffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(dataBuffer.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, dataBuffer]);
  const crc = zlib.crc32(body);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0);
  return Buffer.concat([len, body, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const raw = Buffer.alloc(size * (1 + size * 4));
for (let y = 0; y < size; y += 1) {
  raw[y * (1 + size * 4)] = 0; // filter: none
  for (let x = 0; x < size * 4; x += 1) raw[y * (1 + size * 4) + 1 + x] = data[y * size * 4 + x];
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log(`Wrote ${out} (${png.length} bytes)`);
