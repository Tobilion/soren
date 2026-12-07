import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const MODULE_IDS = [
  'notes',
  'reminders',
  'network',
  'console',
  'flashcards',
  'toolbox',
  'focus',
  'settings',
  'secrets',
  'ports',
  'logs',
  'launcher',
];
const COMING_PHASE_ALLOWLIST = new Set([
  'src/modules/settings/StubPage.tsx',
]);

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'vendor' || entry.name === 'node_modules') continue;
      files.push(...walk(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
const violations = [];

for (const file of walk(SRC_DIR)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');

  // Check stale "Coming in Phase" placeholders (F2)
  if (content.includes('Coming in Phase') && !COMING_PHASE_ALLOWLIST.has(rel)) {
    violations.push(`${rel}: unexpected "Coming in Phase" string outside allow-list`);
  }

  // Enforce StubPage phase >= 5 in SettingsWindow
  if (rel === 'src/modules/settings/Window.tsx') {
    const stubMatch = [...content.matchAll(/<StubPage[\s\S]*?phase=\{(\d+)\}/g)];
    for (const m of stubMatch) {
      if (Number(m[1]) < 5) {
        violations.push(`${rel}: stale StubPage phase={${m[1]}} (must be >= 5 or replaced)`);
      }
    }
  }

  let match;
  while ((match = IMPORT_RE.exec(content)) !== null) {
    const target = match[1];

    // Check modules/* isolation & shell/chrome boundary
    const modMatch = rel.match(/^src\/modules\/([^/]+)\//);
    if (modMatch) {
      const ownMod = modMatch[1];
      for (const other of MODULE_IDS) {
        if (other === ownMod) continue;
        if (
          target.startsWith(`@/modules/${other}`) ||
          target.includes(`/modules/${other}`) ||
          target.startsWith(`../${other}`)
        ) {
          violations.push(`${rel}: forbidden cross-module import "${target}" (${ownMod} -> ${other})`);
        }
      }
      if (
        ownMod !== 'settings' &&
        (target.startsWith('@/shell/chrome') || target.includes('/shell/chrome'))
      ) {
        violations.push(`${rel}: forbidden app -> shell/chrome import "${target}"`);
      }
    }

    // Check tools/* cannot import modules/* or shell/chrome
    if (rel.startsWith('src/tools/')) {
      if (target.startsWith('@/modules/') || target.includes('/modules/')) {
        violations.push(`${rel}: forbidden tool -> module import "${target}"`);
      }
      if (target.startsWith('@/shell/chrome') || target.includes('/shell/chrome')) {
        violations.push(`${rel}: forbidden tool -> shell/chrome import "${target}"`);
      }
    }

    // Check ui/* cannot import shell/modules/tools
    if (rel.startsWith('src/ui/')) {
      if (
        target.startsWith('@/modules/') ||
        target.startsWith('@/tools/') ||
        target.startsWith('@/shell/')
      ) {
        violations.push(`${rel}: forbidden ui -> shell/module/tool import "${target}"`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error('Boundary & convention violations found:\n' + violations.join('\n'));
  process.exit(1);
}

console.log('Import boundary & conventions check passed.');
