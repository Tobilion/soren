// Soren — development flow: Vite on :3000 + Electron pointing at it.
// Launch: `npm run electron`.
import { spawn } from 'node:child_process';

const children = [];

function forward(signal) {
  for (const child of children) child.kill(signal);
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    forward(signal);
    process.exit(0);
  });
}

const vite = spawn('npm', ['run', 'dev'], { shell: true, stdio: 'inherit', env: process.env });
children.push(vite);

// Electron loads the Vite dev URL via SOREN_DEV_URL (see src/main/window/createWindow.ts).
const electron = spawn('npx', ['electron', '.'], {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, SOREN_DEV_URL: 'http://localhost:3000' },
});
children.push(electron);
