import type { AnswerCard, CommandPlan, SkillContext } from '@/contract';
import { searchIndex } from '@/core/search/searchIndex';
import { getServices } from '@/services';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import { matchSkillsForInput, skillRegistry } from './skillRegistry';

export interface AskRouteResult {
  card: AnswerCard;
  pendingCommandPlan?: CommandPlan;
  route: 'command' | 'help' | 'skill' | 'skill-ambiguity' | 'search' | 'nomatch';
}

export async function routeAskInput(rawInput: string, ctx: SkillContext): Promise<AskRouteResult> {
  const input = rawInput.trim();

  // 1. Starts with > -> send to CommandService
  if (input.startsWith('>')) {
    const cmdInput = input.slice(1).trim();
    const interpreted = await getServices().command.interpret(cmdInput);
    if (!interpreted.ok) {
      return {
        route: 'command',
        card: {
          kind: 'text',
          id: `ans-cmd-err-${Date.now()}`,
          title: 'Command error',
          body: interpreted.error.message,
          badge: interpreted.error.code,
        },
      };
    }

    const plan = interpreted.value;
    return {
      route: 'command',
      pendingCommandPlan: plan,
      card: {
        kind: 'risk-confirm',
        id: `ans-cmd-${plan.id}`,
        commandText: plan.resolvedCommand,
        planId: plan.id,
        project: plan.project,
        risk: plan.risk,
        reason: plan.reason,
        requiresProjectTyping: plan.risk === 'high',
        copyText: plan.resolvedCommand,
      },
    };
  }

  // 2. Starts with ? -> list available skills
  if (input.startsWith('?')) {
    const skills = skillRegistry.getAllSkills();
    return {
      route: 'help',
      card: {
        kind: 'list',
        id: `ans-skills-${Date.now()}`,
        title: `Ask Skills (${skills.length})`,
        subtitle: 'Offline deterministic skills',
        items: skills.map((s) => ({
          id: s.id,
          label: s.title,
          meta: s.examples?.[0] ?? s.patterns[0],
        })),
      },
    };
  }

  // 3. Score deterministic skill patterns
  const skills = skillRegistry.getAllSkills();
  const matches = matchSkillsForInput(input, skills);
  if (matches.length > 0) {
    const topScore = matches[0]!.score;
    const tied = matches.filter((m) => m.score === topScore);
    if (tied.length > 1) {
      return {
        route: 'skill-ambiguity',
        card: {
          kind: 'list',
          id: `ans-ambig-${Date.now()}`,
          title: 'Multiple matching skills',
          subtitle: 'Pick a skill to run',
          items: tied.map((m) => ({
            id: m.skill.id,
            label: m.skill.title,
            meta: m.skill.examples?.[0],
          })),
        },
      };
    }

    const chosen = matches[0]!.skill;
    const res = await chosen.run(input, ctx);
    if (res.ok) {
      const pendingPlan =
        res.value.kind === 'risk-confirm'
          ? {
              id: res.value.planId,
              rawCommand: input,
              project: res.value.project,
              resolvedCommand: res.value.commandText,
              risk: res.value.risk,
              reason: res.value.reason,
              summary: res.value.commandText,
              steps: [res.value.commandText],
            }
          : undefined;
      return {
        route: 'skill',
        card: res.value,
        pendingCommandPlan: pendingPlan,
      };
    }
    return {
      route: 'skill',
      card: {
        kind: 'text',
        id: `ans-skill-err-${Date.now()}`,
        title: `${chosen.title} error`,
        body: res.error.message,
        badge: res.error.code,
      },
    };
  }

  // 4. Query global search index
  const searchRes = await searchIndex.query(input, {
    limitPerGroup: 3,
    artificialDelayMs: getMockControls().slowSearchMs,
  });
  if (searchRes.hits.length > 0) {
    return {
      route: 'search',
      card: {
        kind: 'list',
        id: `ans-search-${Date.now()}`,
        title: `Search results (${searchRes.hits.length})`,
        subtitle: `${searchRes.elapsedMs} ms across ${searchRes.totalDocs} docs`,
        items: searchRes.hits.slice(0, 5).map((hit) => ({
          id: hit.doc.id,
          label: hit.doc.title,
          meta: hit.doc.subtitle ?? hit.doc.group,
          onSelect: () => {
            void hit.doc.onOpen?.();
          },
        })),
        copyText: searchRes.hits
          .slice(0, 5)
          .map((h) => h.doc.title)
          .join('\n'),
      },
    };
  }

  // 5. NoMatch card (checks optional AiService availability)
  const ai = getServices().ai;
  return {
    route: 'nomatch',
    card: {
      kind: 'text',
      id: `ans-nomatch-${Date.now()}`,
      title: "I can't do that yet",
      body: 'Try one of these offline queries: "what\'s due", "12*8", or "> git status".',
      badge: ai ? undefined : 'Offline, deterministic mode',
      actions: ai
        ? [
            {
              id: 'ask-local-ai',
              label: 'Ask local AI',
              kind: 'primary',
              run: async () => {
                await ai.ask(input);
              },
            },
          ]
        : undefined,
    },
  };
}
