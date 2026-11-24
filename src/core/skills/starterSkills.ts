import { format } from 'date-fns';
import { err, ok, type AnswerCard, type AskSkill } from '@/contract';
import { getAllApps } from '@/core/registry';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { getServices } from '@/services';
import { looksLikeMathExpression, evaluateSafeMath } from './safeCalc';
import { skillRegistry } from './skillRegistry';

export function buildStarterSkills(): AskSkill[] {
  const timeSkill: AskSkill = {
    id: 'skill.time',
    title: 'Current time & date',
    description: 'Shows the current local clock and date.',
    patterns: ['time', 'what time is it', 'date', "what's the date", 'today'],
    examples: ['what time is it', 'today date'],
    async run(_input, ctx) {
      const now = ctx.now();
      return ok({
        kind: 'text',
        id: `ans-time-${Date.now()}`,
        title: format(now, 'h:mm a'),
        body: format(now, 'EEEE, MMMM d, yyyy'),
        badge: 'Clock',
        copyText: format(now, 'PPpp'),
      });
    },
  };

  const calcSkill: AskSkill = {
    id: 'skill.calc',
    title: 'Safe Calculator',
    description: 'Evaluates arithmetic without eval (supports +, -, *, /, %, ^, parentheses).',
    patterns: ['calc {expr}', 'regex:^[0-9+\\-*/^%().\\s]+$'],
    examples: ['12*8', '(3+4)/2'],
    async run(input) {
      const expr = input
        .trim()
        .replace(/^calc\s+/i, '')
        .trim();
      if (!looksLikeMathExpression(input) && !/^calc\s+/i.test(input)) {
        return err({ code: 'INVALID', message: 'Not a math expression.', retryable: false });
      }
      const res = evaluateSafeMath(expr);
      if (!res.ok) {
        return ok({
          kind: 'text',
          id: `ans-calc-err-${Date.now()}`,
          title: 'Could not calculate expression',
          body: res.error.message,
          badge: 'Math error',
        });
      }
      return ok({
        kind: 'text',
        id: `ans-calc-${Date.now()}`,
        title: res.value,
        body: `${expr} = ${res.value}`,
        badge: 'Calculator',
        copyText: res.value,
      });
    },
  };

  const openAppSkill: AskSkill = {
    id: 'skill.open-app',
    title: 'Open App',
    description: 'Opens a registered Soren App by name.',
    patterns: ['open {app}', 'launch {app}'],
    examples: ['open notes', 'open network'],
    async run(input, ctx) {
      const target = input
        .trim()
        .replace(/^(open|launch)\s+/i, '')
        .trim()
        .toLowerCase();
      const apps = getAllApps();
      const match = apps.find(
        (a) => a.id.toLowerCase() === target || a.manifest.name.toLowerCase() === target,
      );
      if (!match) {
        return ok({
          kind: 'text',
          id: `ans-open-missing-${Date.now()}`,
          title: `App "${target}" not found`,
          body: `Available Apps: ${apps.map((a) => a.manifest.name).join(', ')}.`,
          badge: 'Not found',
        });
      }
      ctx.openApp(match.id);
      return ok({
        kind: 'action',
        id: `ans-open-${Date.now()}`,
        title: `Opened ${match.manifest.name}`,
        description: `${match.manifest.name} window is now focused.`,
        actionLabel: `Focus ${match.manifest.name}`,
        onAction: () => ctx.openApp(match.id),
      });
    },
  };

  const runSceneSkill: AskSkill = {
    id: 'skill.run-scene',
    title: 'Run Scene',
    description: 'Runs a saved Scene such as Study mode or Dev mode.',
    patterns: ['start {scene}', 'run scene {scene}', 'study mode', 'dev mode'],
    examples: ['start study mode', 'dev mode'],
    async run(input, ctx) {
      const target = input
        .trim()
        .replace(/^(start|run scene|run)\s+/i, '')
        .trim()
        .toLowerCase();
      const scenes = useSceneStore.getState().scenes;
      const match = scenes.find(
        (s) => s.id.toLowerCase() === target || s.name.toLowerCase().includes(target),
      );
      if (!match) {
        return ok({
          kind: 'text',
          id: `ans-scene-miss-${Date.now()}`,
          title: 'Scene not found',
          body: `Available scenes: ${scenes.map((s) => s.name).join(', ')}.`,
        });
      }
      await ctx.runScene(match.id);
      return ok({
        kind: 'text',
        id: `ans-scene-${Date.now()}`,
        title: `Started ${match.name}`,
        body: match.description ?? `Ran ${match.actions.length} scene actions.`,
        badge: 'Scene',
      });
    },
  };

  const networkSkill: AskSkill = {
    id: 'skill.network',
    title: 'Network pulse check',
    description: 'Reads live speed, latency, and outage status from NetworkService.',
    patterns: [
      "how's my network",
      'hows my network',
      'network status',
      'run a speed test',
      'speed test',
    ],
    examples: ["how's my network", 'run a speed test'],
    async run(input, ctx) {
      const net = getServices().network;
      const wantsSpeedTest = /speed\s*test/i.test(input);

      if (wantsSpeedTest) {
        const testRes = await net.runSpeedTest();
        if (!testRes.ok) {
          return ok({
            kind: 'action',
            id: `ans-net-err-${Date.now()}`,
            title: `Speed test error: ${testRes.error.code}`,
            description: testRes.error.message,
            actionLabel: 'Open Network',
            onAction: () => ctx.openApp('network'),
          });
        }
        const sr = testRes.value;
        if (sr.status === 'failed') {
          return ok({
            kind: 'action',
            id: `ans-net-fail-${Date.now()}`,
            title: 'Speed test failed',
            description: sr.errorMessage ?? 'Could not complete measurement.',
            actionLabel: 'Open Network',
            onAction: () => ctx.openApp('network'),
          });
        }
        return ok({
          kind: 'table',
          id: `ans-net-spd-${Date.now()}`,
          title: sr.status === 'partial' ? 'Partial speed test (upload failed)' : 'Speed test complete',
          columns: ['Metric', 'Value'],
          rows: [
            ['Download', sr.downMbps !== null ? `${sr.downMbps} Mbps` : 'Failed'],
            ['Upload', sr.upMbps !== null ? `${sr.upMbps} Mbps` : 'Failed'],
            ['Latency', sr.latencyMs !== null ? `${sr.latencyMs} ms` : '—'],
            ['Loss', sr.lossPct !== null ? `${sr.lossPct}%` : '—'],
          ],
          copyText: `Download ${sr.downMbps ?? '--'} Mbps · Upload ${sr.upMbps ?? 'failed'} · ${sr.latencyMs ?? '--'} ms`,
          actions: [
            {
              id: 'open-net',
              label: 'Open Network',
              kind: 'primary',
              run: () => ctx.openApp('network'),
            },
          ],
        });
      }

      const res = await net.getLatest();
      if (!res.ok) {
        return ok({
          kind: 'action',
          id: `ans-net-err-${Date.now()}`,
          title: `Network check: ${res.error.code}`,
          description: res.error.message,
          actionLabel: 'Open Network',
          onAction: () => ctx.openApp('network'),
        });
      }
      return ok({
        kind: 'table',
        id: `ans-net-${Date.now()}`,
        title: `Network (${res.value.status})`,
        columns: ['Metric', 'Value'],
        rows: [
          ['Download', `${res.value.downMbps} Mbps`],
          ['Latency', `${res.value.latencyMs} ms`],
          ['Status', res.value.status],
        ],
        copyText: `${res.value.downMbps} Mbps · ${res.value.latencyMs} ms (${res.value.status})`,
        actions: [
          {
            id: 'open-net',
            label: 'Open Network',
            kind: 'primary',
            run: () => ctx.openApp('network'),
          },
        ],
      });
    },
  };

  const dueSkill: AskSkill = {
    id: 'skill.due',
    title: 'Due reminders',
    description: 'Queries the search index for upcoming due items.',
    patterns: ["what's due", 'whats due', 'due today', 'reminders due'],
    examples: ["what's due"],
    async run(_input, ctx) {
      const docs = await ctx.search('due');
      const dueItems = docs.filter((d) => d.group === 'reminder' || d.group === 'card').slice(0, 5);
      if (dueItems.length === 0) {
        return ok({
          kind: 'text',
          id: `ans-due-empty-${Date.now()}`,
          title: 'Nothing due right now',
          body: 'You are caught up on reminders and review decks.',
          badge: 'Clear',
        });
      }
      return ok({
        kind: 'list',
        id: `ans-due-${Date.now()}`,
        title: `Due & scheduled (${dueItems.length})`,
        items: dueItems.map((d) => ({
          id: d.id,
          label: d.title,
          meta: d.subtitle,
          onSelect: () => {
            void d.onOpen?.();
          },
        })),
        copyText: dueItems.map((d) => `- ${d.title}`).join('\n'),
        actions: [
          {
            id: 'open-rem',
            label: 'Open Reminders',
            kind: 'primary',
            run: () => ctx.openApp('reminders'),
          },
        ],
      });
    },
  };

  const newNoteSkill: AskSkill = {
    id: 'skill.new-note',
    title: 'Create quick note',
    description: 'Creates a quick note via NotesQuickService.',
    patterns: ['new note {text}', 'note {text}'],
    examples: ['new note Review CSC 301 graphs'],
    async run(input, ctx) {
      const text = input
        .trim()
        .replace(/^(new note|note)\s+/i, '')
        .trim();
      const res = await getServices().notesQuick.createQuickNote(text);
      if (!res.ok) {
        return ok({
          kind: 'text',
          id: `ans-note-err-${Date.now()}`,
          title: 'Could not save quick note',
          body: res.error.message,
          badge: 'Error',
        });
      }
      return ok({
        kind: 'action',
        id: `ans-note-${Date.now()}`,
        title: 'Quick note saved',
        description: res.value.title,
        actionLabel: 'Open Notes',
        copyText: res.value.title,
        onAction: () => ctx.openApp('notes'),
      });
    },
  };

  const devServerSkill: AskSkill = {
    id: 'skill.dev-server',
    title: 'Start dev server',
    description: 'Interprets a project dev-server request via CommandService.',
    patterns: ['dev server for {project}', 'start dev server {project}'],
    examples: ['dev server for oja', 'dev server for covenant-portal'],
    async run(input) {
      const res = await getServices().command.interpret(input);
      if (!res.ok) {
        return err(res.error);
      }
      const plan = res.value;
      const card: AnswerCard = {
        kind: 'risk-confirm',
        id: `ans-cmd-${plan.id}`,
        commandText: plan.resolvedCommand,
        planId: plan.id,
        project: plan.project,
        risk: plan.risk,
        reason: plan.reason,
        requiresProjectTyping: plan.risk === 'high',
        copyText: plan.resolvedCommand,
      };
      return ok(card);
    },
  };

  const helpSkill: AskSkill = {
    id: 'skill.help',
    title: 'List Ask skills',
    description: 'Shows deterministic capabilities supported offline.',
    patterns: ['help', 'what can you do', 'skills'],
    examples: ['help'],
    async run() {
      const all = skillRegistry.getAllSkills();
      return ok({
        kind: 'list',
        id: `ans-help-${Date.now()}`,
        title: `Available skills (${all.length})`,
        items: all.map((s) => ({
          id: s.id,
          label: s.title,
          meta: s.examples?.[0] ?? s.patterns[0],
        })),
      });
    },
  };

  return [
    timeSkill,
    calcSkill,
    openAppSkill,
    runSceneSkill,
    networkSkill,
    dueSkill,
    newNoteSkill,
    devServerSkill,
    helpSkill,
  ];
}

let registered = false;

export function registerStarterSkills(): void {
  if (registered) return;
  registered = true;
  skillRegistry.registerSkills(buildStarterSkills());
}
