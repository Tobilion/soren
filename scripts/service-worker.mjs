// Generic engine utility-process entry (Phase 6g). It backs the remaining
// simulated engines (console and storage placeholders) so a deliberately slow
// engine cannot block the shell. StudyFlash no longer appears here: its real
// service runs in main (Phase 9). `SOREN_SERVICE_BOOT_MS` controls the simulated
// boot time (default 300 ms).

const id = process.env.SOREN_SERVICE_ID ?? 'unknown';
const bootMs = Number(process.env.SOREN_SERVICE_BOOT_MS ?? 300);
const port = process.parentPort;

function log(line) {
  port?.postMessage({ type: 'log', line });
}

log(`${id}: utility process started (boot ${bootMs}ms)`);
setTimeout(() => {
  log(`${id}: ready`);
  port?.postMessage({ type: 'ready', detail: `booted in ${bootMs}ms` });
}, bootMs);

// Keep the utility process alive until the supervisor kills it.
setInterval(() => undefined, 60_000);
