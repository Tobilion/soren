import assert from 'node:assert/strict';
import { beforeEach, test } from 'vitest';
import type { SkillContext } from '@/contract';
import { clearAppRegistry, registerApp } from '@/core/registry';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { routeAskInput } from '@/core/skills/askRouter';
import { evaluateSafeMath } from '@/core/skills/safeCalc';
import { skillRegistry } from '@/core/skills/skillRegistry';
import { buildStarterSkills, registerStarterSkills } from '@/core/skills/starterSkills';
import { resetServices } from '@/services';
import { MockCommandService } from '@/services/command/command.mock';

function makeContext(opened: string[] = [], scenesRun: string[] = []): SkillContext {
  return {
    openApp: (id) => opened.push(id),
    runScene: async (id) => {
      scenesRun.push(id);
    },
    search: async () => [
      {
        id: 'rem-1',
        group: 'reminder',
        title: 'CSC 301 Quiz Prep due today',
        subtitle: 'Today 5:00 PM',
      },
    ],
    now: () => new Date('2026-11-18T10:15:00'),
  };
}

beforeEach(() => {
  resetServices();
  clearAppRegistry();
  skillRegistry.clear();
  skillRegistry.registerSkills(buildStarterSkills());
  registerStarterSkills();
  registerApp({
    id: 'notes',
    manifest: {
      name: 'Notes',
      icon: 'notes',
      version: '0.1.0',
      accentHue: 25,
      defaultSize: { w: 500, h: 400 },
      minSize: { w: 300, h: 200 },
      permissions: ['storage'],
      identity: { headerStyle: 'plain', surface: 'default' },
    },
    Window: () => null,
    lifecycle: {
      onActivate: () => {},
      onSuspend: () => {},
      onResume: () => {},
      onDispose: () => {},
    },
  });
});

test('safeCalc evaluates expressions deterministically without eval and rejects division by zero or invalid syntax', () => {
  const mul = evaluateSafeMath('12*8');
  assert.equal(mul.ok, true);
  if (mul.ok) assert.equal(mul.value, '96');

  const paren = evaluateSafeMath('(3+4)/2');
  assert.equal(paren.ok, true);
  if (paren.ok) assert.equal(paren.value, '3.5');

  const divZero = evaluateSafeMath('1/0');
  assert.equal(divZero.ok, false);

  const badSyntax = evaluateSafeMath('((((');
  assert.equal(badSyntax.ok, false);
});

test('all 8+ starter skills answer deterministically', async () => {
  const opened: string[] = [];
  const scenes: string[] = [];
  const ctx = makeContext(opened, scenes);

  const timeRes = await routeAskInput('what time is it', ctx);
  assert.equal(timeRes.route, 'skill');
  assert.equal(timeRes.card.kind, 'text');

  const calcRes = await routeAskInput('12*8', ctx);
  assert.equal(calcRes.route, 'skill');
  if (calcRes.card.kind === 'text') assert.equal(calcRes.card.title, '96');

  const openRes = await routeAskInput('open notes', ctx);
  assert.equal(openRes.route, 'skill');
  assert.deepEqual(opened, ['notes']);

  const studySceneId = useSceneStore.getState().scenes[0]?.id ?? 'scene-study';
  const sceneRes = await routeAskInput('start study mode', ctx);
  assert.equal(sceneRes.route, 'skill');
  assert.equal(scenes[0], studySceneId);

  const netRes = await routeAskInput("how's my network", ctx);
  assert.equal(netRes.route, 'skill');
  assert.equal(netRes.card.kind, 'table');

  const dueRes = await routeAskInput("what's due", ctx);
  assert.equal(dueRes.route, 'skill');
  assert.equal(dueRes.card.kind, 'list');

  const noteRes = await routeAskInput('new note Review Dijkstra invariants', ctx);
  assert.equal(noteRes.route, 'skill');
  assert.equal(noteRes.card.kind, 'action');

  const devRes = await routeAskInput('dev server for oja', ctx);
  assert.equal(devRes.route, 'skill');
  assert.equal(devRes.card.kind, 'risk-confirm');
});

test('routeAskInput obeys exact 5-step priority: > command, ? help, skill, search, nomatch with offline badge', async () => {
  const ctx = makeContext();

  const cmd = await routeAskInput('> git status', ctx);
  assert.equal(cmd.route, 'command');
  assert.equal(cmd.card.kind, 'risk-confirm');

  const help = await routeAskInput('?', ctx);
  assert.equal(help.route, 'help');
  assert.equal(help.card.kind, 'list');

  const noMatch = await routeAskInput('zxqvbnm-unmatched-query-9999', ctx);
  assert.equal(noMatch.route, 'nomatch');
  if (noMatch.card.kind === 'text') {
    assert.equal(noMatch.card.badge, 'Offline, deterministic mode');
  }
});

test('MockCommandService enforces blocked invariant even when execute is called directly', async () => {
  const cmdService = new MockCommandService();
  const planRes = await cmdService.interpret('rm -rf /');
  assert.equal(planRes.ok, true);
  if (planRes.ok) {
    assert.equal(planRes.value.risk, 'blocked');
    const execRes = await cmdService.execute(planRes.value);
    assert.equal(execRes.ok, false);
    if (!execRes.ok) assert.equal(execRes.error.code, 'DENIED');
  }
});
