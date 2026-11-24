// Soren — production flow: launch Electron against the built renderer (dist/).
// Launch: `npm start` (after `npm run build`).
import { spawn } from 'node:child_process';

const child = spawn('npx', ['electron', '.'], { shell: true, stdio: 'inherit', env: process.env });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('exit', (code) => process.exit(code ?? 0));
