// Phase 8h — the plan card must show the real cwd and a real command.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { interpretConsoleInput } from '@/core/commandMatcher';
import type { MockProjectEntry } from '@/services/projects/projects.mock';
import { RiskPlanCard } from '../RiskPlanCard';

const PROJECT: MockProjectEntry = {
  id: 'oja',
  name: 'Oja',
  stack: 'React + Vite',
  localPathHint: 'Projects/oja',
  path: 'C:/Projects/oja',
  devCommand: 'npm run dev',
  aliases: ['oja'],
  scripts: {
    dev: 'npm run dev',
    build: 'npm run build',
    test: 'npm test',
    lint: 'npm run lint',
    install: 'npm install',
  },
};

function render(plan: Parameters<typeof RiskPlanCard>[0]['plan']): string {
  return renderToStaticMarkup(
    createElement(RiskPlanCard, {
      plan,
      running: false,
      onRun: () => {},
      onCancel: () => {},
    }),
  );
}

describe('Console plan card cwd (Phase 8h)', () => {
  it('shows the registered absolute cwd and the real command', () => {
    const interpreted = interpretConsoleInput('run the site', [PROJECT]);
    expect(interpreted.status).toBe('matched');
    if (interpreted.status !== 'matched') return;

    const html = render(interpreted.plan);
    expect(html).toContain('C:/Projects/oja');
    expect(html).toContain('npm run dev');
    expect(html).not.toContain('cd ~/');
    expect(html).toContain('console-plan-cwd');
  });

  it('shows the cwd on a blocked plan and keeps Run disabled', () => {
    const interpreted = interpretConsoleInput('rm -rf /', [PROJECT]);
    expect(interpreted.status).toBe('matched');
    if (interpreted.status !== 'matched') return;

    const html = render(interpreted.plan);
    expect(html).toContain('C:/Projects/oja');
    expect(html).toContain('Risk: Blocked');
    expect(html).not.toContain('console-low-run-btn');
  });
});
