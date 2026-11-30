// Packs the rendered PNG frames into a multi-resolution Windows ICO and copies
// the 256px / 32px frames to assets/icon.png and assets/tray.png.
// Frames are produced by scripts/render-icon-frames.cjs from the real SVG mark.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const assets = path.join(root, 'assets');
const framesDir = path.join(assets, 'icons');
const sizes = [16, 24, 32, 48, 64, 128, 256];

const frames = sizes.map((size) => ({
  size,
  png: fs.readFileSync(path.join(framesDir, `icon-${size}.png`)),
}));

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2); // icon
header.writeUInt16LE(frames.length, 4);

const entries = [];
let offset = header.length + 16 * frames.length;
for (const frame of frames) {
  const entry = Buffer.alloc(16);
  entry[0] = frame.size === 256 ? 0 : frame.size;
  entry[1] = frame.size === 256 ? 0 : frame.size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // 32-bit RGBA
  entry.writeUInt32LE(frame.png.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += frame.png.length;
  entries.push(entry);
}

const ico = Buffer.concat([header, ...entries, ...frames.map((frame) => frame.png)]);
fs.writeFileSync(path.join(assets, 'icon.ico'), ico);
fs.writeFileSync(path.join(assets, 'icon.png'), frames.at(-1).png);
fs.writeFileSync(path.join(assets, 'tray.png'), frames.find((frame) => frame.size === 32).png);
console.log(
  frames.map((frame) => `${frame.size}px:${frame.png.length}B`).join(' ') + ` | ICO ${ico.length}B`,
);
