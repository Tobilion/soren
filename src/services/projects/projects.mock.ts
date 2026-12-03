export interface MockProjectEntry {
  id: string;
  name: string;
  stack: string;
  localPathHint: string;
  /** Absolute registered path. Mock entries leave this unset and fall back to the hint. */
  path?: string;
  devCommand: string;
  aliases: string[];
  scripts: {
    dev: string;
    build: string;
    test: string;
    lint: string;
    install: string;
  };
}

export const MOCK_PROJECTS: readonly MockProjectEntry[] = [
  {
    id: 'oja',
    name: 'Oja',
    stack: 'React + Vite + Zustand',
    localPathHint: 'Projects/oja',
    devCommand: 'npm run dev',
    aliases: ['oja', 'oja-app', 'market'],
    scripts: {
      dev: 'npm run dev',
      build: 'npm run build',
      test: 'npx vitest run',
      lint: 'npm run lint',
      install: 'npm install',
    },
  },
  {
    id: 'covenant-portal',
    name: 'Covenant Portal',
    stack: 'TypeScript + Tailwind',
    localPathHint: 'Projects/covenant-portal',
    devCommand: 'npm run dev',
    aliases: ['covenant-portal', 'covenant', 'cu-portal', 'portal'],
    scripts: {
      dev: 'npm run dev',
      build: 'npm run build',
      test: 'npm test',
      lint: 'npm run lint',
      install: 'npm install',
    },
  },
  {
    id: 'netpulse',
    name: 'NetPulse',
    stack: 'Python + Flask',
    localPathHint: 'Projects/netpulse',
    devCommand: 'python main.py',
    aliases: ['netpulse', 'net-pulse', 'isp-tracker'],
    scripts: {
      dev: 'python main.py',
      build: 'python -m build',
      test: 'pytest',
      lint: 'ruff check .',
      install: 'pip install -r requirements.txt',
    },
  },
  {
    id: 'dream-kick',
    name: 'Dream Kick',
    stack: 'Three.js + WebAudio',
    localPathHint: 'Projects/dream-kick',
    devCommand: 'npm run dev',
    aliases: ['dream-kick', 'dreamkick'],
    scripts: {
      dev: 'npm run dev',
      build: 'npm run build',
      test: 'npm test',
      lint: 'npm run lint',
      install: 'npm install',
    },
  },
  {
    id: 'studyflash',
    name: 'StudyFlash',
    stack: 'React + SQLite',
    localPathHint: 'Projects/studyflash',
    devCommand: 'npm run dev',
    aliases: ['studyflash', 'study-flash'],
    scripts: {
      dev: 'npm run dev',
      build: 'npm run build',
      test: 'npm test',
      lint: 'npm run lint',
      install: 'npm install',
    },
  },
] as const;

export function findMockProject(idOrName: string): MockProjectEntry | undefined {
  const clean = idOrName.trim().toLowerCase();
  return MOCK_PROJECTS.find(
    (p) =>
      p.id.toLowerCase() === clean ||
      p.name.toLowerCase() === clean ||
      p.aliases.includes(clean),
  );
}
