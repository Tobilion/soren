// Renders the real Soren SVG mark into crisp PNG frames at Windows ICO sizes.
// Chromium rasterizes the SVG directly into a canvas at each target size, so the
// small frames are vector-crisp rather than downscaled from one big bitmap.
// Run with Electron: node_modules/electron/dist/electron.exe scripts/render-icon-frames.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sizes = [16, 24, 32, 48, 64, 128, 256];
const source = fs.readFileSync(path.join(root, 'src', 'shell', 'brand', 'soren-mark.svg.ts'), 'utf8');
const svg = (source.match(/`([^`]+)`/) ?? [])[1];
if (!svg) throw new Error('Could not extract SOREN_MARK_SVG from source');
const orange = svg.replace(/currentColor/g, '#E8572A');
const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(orange)}`;
const outDir = path.join(root, 'assets', 'icons');
const logFile = process.env.SOREN_ICON_LOG ?? path.join(root, 'icon-render.log');
const log = (message) => fs.appendFileSync(logFile, `${message}\n`);

setTimeout(() => {
  log('TIMEOUT');
  app.exit(2);
}, 30_000);

app.whenReady().then(async () => {
  log('ready');
  fs.mkdirSync(outDir, { recursive: true });
  const win = new BrowserWindow({
    width: 64,
    height: 64,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  await win.loadURL('about:blank');
  log('blank loaded');
  const frames = await win.webContents.executeJavaScript(`(async () => {
    const sizes = ${JSON.stringify(sizes)};
    const svgUrl = ${JSON.stringify(svgUrl)};
    const image = new Image();
    image.src = svgUrl;
    await image.decode();
    const out = {};
    for (const size of sizes) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(image, 0, 0, size, size);
      out[size] = canvas.toDataURL('image/png').split(',')[1];
    }
    return out;
  })()`);
  for (const size of sizes) {
    fs.writeFileSync(path.join(outDir, `icon-${size}.png`), Buffer.from(frames[size], 'base64'));
    log(`wrote ${size}`);
  }
  win.destroy();
  log('done');
  console.log(`Rendered ${sizes.length} icon frames into ${outDir}`);
  app.exit(0);
}).catch((error) => {
  log(`ERROR ${error.message}`);
  app.exit(1);
});
