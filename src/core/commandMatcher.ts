import { classifyCommandRisk, normalizeCommandForRisk } from '@/core/safety';
import { MOCK_PROJECTS, type MockProjectEntry } from '@/services/projects/projects.mock';
import {
  buildConsolePlan,
  detectProjectInCommand,
  levenshtein,
  resolveProjectSlot,
  type ConsoleCommandPlan,
  type ConsoleIntent,
  type MatchedProjectCandidate,
  type ProjectResolution,
} from './projectSlotResolver';

export {
  buildConsolePlan,
  levenshtein,
  resolveProjectSlot,
  type ConsoleCommandPlan,
  type ConsoleIntent,
  type MatchedProjectCandidate,
  type ProjectResolution,
};

export type ConsoleInterpretation =
  | {
      status: 'matched';
      plan: ConsoleCommandPlan;
    }
  | {
      status: 'ambiguous';
      intent: ConsoleIntent;
      rawInput: string;
      question: string;
      candidates: MatchedProjectCandidate[];
      buildWithProject: (projectId: string) => ConsoleCommandPlan;
    }
  | {
      status: 'no-match';
      rawInput: string;
      message: string;
      suggestions: string[];
      aiHelperStatus: 'not-configured';
    };

function resolveIntentCommand(
  intent: ConsoleIntent,
  project: MockProjectEntry,
  rawInput: string,
  fuzzyFrom?: string,
): ConsoleCommandPlan {
  const cmdMap: Record<Exclude<ConsoleIntent, 'raw_command'>, string> = {
    dev_server: project.scripts.dev,
    run_tests: project.scripts.test,
    git_status: 'git status',
    install_deps: project.scripts.install,
    build_project: project.scripts.build,
    lint_project: project.scripts.lint,
  };
  const labelMap: Record<Exclude<ConsoleIntent, 'raw_command'>, string> = {
    dev_server: `Start dev server for ${project.name}`,
    run_tests: `Run test suite in ${project.name}`,
    git_status: `Check git status in ${project.name}`,
    install_deps: `Install dependencies for ${project.name}`,
    build_project: `Build ${project.name}`,
    lint_project: `Run linter on ${project.name}`,
  };
  const key = intent === 'raw_command' ? 'dev_server' : intent;
  const script = cmdMap[key];
  return buildConsolePlan({
    rawCommand: rawInput,
    resolvedCommand: script,
    cwd: projectCwd(project),
    project: project.id,
    intent: key,
    summary: labelMap[key],
    explanation: `Matched intent "${key}" against project "${project.id}" (${project.stack}).`,
    longRunning: key === 'dev_server',
    fuzzyCorrectedFrom: fuzzyFrom,
    fromKnownProjectScript: key !== 'install_deps',
  });
}

function projectCwd(project: MockProjectEntry): string {
  return project.path && project.path.trim().length > 0 ? project.path : project.localPathHint;
}

function trimPoliteness(value: string): string {
  return value.replace(/(?:^|\s+)please\s*$/i, '').trim();
}

function extractIntentAndSlot(clean: string): {
  intent: ConsoleIntent | null;
  slot: string;
  needsProject: boolean;
} {
  const low = clean.toLowerCase();

  const devMatch = clean.match(
    /^(?:please\s+)?(?:(?:start|stat|launch|run|boot|open)\s+)?(?:(?:the|this|its)\s+)?(?:dev(?:elopment)?\s*serv(?:er)?|devserver|serve|site|server|app|project)\b\s*(?:for|in|on|of)?\s*(.*)$/i,
  );
  if (devMatch) {
    return { intent: 'dev_server', slot: trimPoliteness(devMatch[1]), needsProject: true };
  }

  const testMatch = clean.match(
    /^(?:please\s+)?(?:run|execute|start)?\s*(?:the\s+)?(?:unit\s+)?(?:test\s+suite|tests?|vitest|pytest)\s*(?:for|in|on|of)?\s*(.*)$/i,
  );
  if (testMatch) {
    return { intent: 'run_tests', slot: trimPoliteness(testMatch[1]), needsProject: true };
  }

  const gitStatusMatch = clean.match(
    /^(?:please\s+)?(?:check|show|run)?\s*(?:git\s+status|repo\s+status|status)\s*(?:for|in|on|of)?\s*(.*)$/i,
  );
  if (gitStatusMatch) {
    return { intent: 'git_status', slot: trimPoliteness(gitStatusMatch[1]), needsProject: false };
  }

  const installMatch = clean.match(
    /^(?:please\s+)?(?:install|reinstall|instll)\s*(?:the\s+)?(?:deps|dependencies|packages|modules|requirements)?\s*(?:for|in|on|of)?\s*(.*)$/i,
  );
  if (
    installMatch &&
    (low.includes('dep') ||
      low.includes('pack') ||
      low.includes('req') ||
      installMatch[1].trim().length > 0 ||
      low.startsWith('install'))
  ) {
    return { intent: 'install_deps', slot: trimPoliteness(installMatch[1]), needsProject: true };
  }

  const buildMatch = clean.match(
    /^(?:please\s+)?(?:build|compile|bundle|bild)\s*(?:the\s+)?(?:project|app)?\s*(?:for|in|on|of)?\s*(.*)$/i,
  );
  if (buildMatch) {
    return { intent: 'build_project', slot: trimPoliteness(buildMatch[1]), needsProject: true };
  }

  const lintMatch = clean.match(
    /^(?:please\s+)?(?:run|check)?\s*(?:lint|linter|eslint|typecheck)\s*(?:for|in|on|of)?\s*(.*)$/i,
  );
  if (lintMatch) {
    return { intent: 'lint_project', slot: trimPoliteness(lintMatch[1]), needsProject: true };
  }

  return { intent: null, slot: '', needsProject: false };
}

const RAW_SHELL_PREFIXES = [
  'git ',
  'npm ',
  'npx ',
  'pnpm ',
  'yarn ',
  'python ',
  'node ',
  'docker ',
  'rm ',
  'rmdir ',
  'del ',
  'format ',
  'curl ',
  'wget ',
  'sudo ',
  'ls',
  'pwd',
  'cat ',
  'echo ',
  'cd ',
  'mkfs',
  'dd ',
  'shutdown',
  'reboot',
];

function looksLikeDirectShellCommand(rawClean: string): boolean {
  const normalized = normalizeCommandForRisk(rawClean).toLowerCase();
  if (classifyCommandRisk(rawClean).level === 'blocked') return true;
  if (classifyCommandRisk(rawClean).level === 'high') return true;
  return RAW_SHELL_PREFIXES.some(
    (prefix) => normalized === prefix.trim() || normalized.startsWith(prefix),
  );
}

function buildAmbiguous(
  intent: ConsoleIntent,
  rawInput: string,
  question: string,
  candidatesList: readonly MockProjectEntry[],
): ConsoleInterpretation {
  return {
    status: 'ambiguous',
    intent,
    rawInput,
    question,
    candidates: candidatesList.map((p, idx) => ({
      id: p.id,
      name: p.name,
      score: candidatesList.length - idx,
    })),
    buildWithProject: (projectId: string) => {
      const found = candidatesList.find((p) => p.id === projectId) ?? candidatesList[0];
      return resolveIntentCommand(intent, found, rawInput);
    },
  };
}

export function interpretConsoleInput(
  rawInput: string,
  projects: readonly MockProjectEntry[] = MOCK_PROJECTS,
): ConsoleInterpretation {
  const clean = rawInput.replace(/^>\s*/, '').trim();
  if (!clean) {
    return {
      status: 'no-match',
      rawInput,
      message: 'Type a natural command or shell instruction.',
      suggestions: [
        'start the dev server for oja',
        'run tests in netpulse',
        'git status',
        'build covenant-portal',
      ],
      aiHelperStatus: 'not-configured',
    };
  }

  if (projects.length === 0) {
    return {
      status: 'no-match',
      rawInput: clean,
      message: 'No projects are registered. Add a project folder before running commands.',
      suggestions: [],
      aiHelperStatus: 'not-configured',
    };
  }

  if (looksLikeDirectShellCommand(clean)) {
    const matchedProj = detectProjectInCommand(clean, projects);
    const cleanLow = clean.toLowerCase().replace(/\s+/g, ' ');
    const hasShellMeta = /[;&|<>`]/.test(clean);
    const knownSafeScriptOwner = !hasShellMeta
      ? (matchedProj &&
        [
          matchedProj.scripts.dev.toLowerCase(),
          matchedProj.scripts.build.toLowerCase(),
          matchedProj.scripts.test.toLowerCase(),
          matchedProj.scripts.lint.toLowerCase(),
          'git status',
        ].includes(cleanLow)
          ? matchedProj
          : !matchedProj &&
              ['npm run dev', 'npm run build', 'npm test', 'npm run lint', 'git status'].includes(cleanLow)
            ? projects.find((p) =>
                [
                  p.scripts.dev.toLowerCase(),
                  p.scripts.build.toLowerCase(),
                  p.scripts.test.toLowerCase(),
                  p.scripts.lint.toLowerCase(),
                ].includes(cleanLow),
              ) ?? projects[0]
            : null)
      : null;

    const projectEntry = matchedProj ?? knownSafeScriptOwner ?? projects[0]!;
    const project = projectEntry.id;
    const fromKnownProjectScript = knownSafeScriptOwner !== null;
    const safety = classifyCommandRisk(clean, { fromKnownProjectScript });
    const intent: ConsoleIntent = /^git\s+status\b/i.test(clean)
      ? 'git_status'
      : /\bnpm\s+run\s+dev\b/i.test(clean)
        ? 'dev_server'
        : /\bnpm\s+run\s+build\b/i.test(clean)
          ? 'build_project'
          : /\b(npm\s+test|pytest|vitest)\b/i.test(clean)
            ? 'run_tests'
            : /\bnpm\s+install\b/i.test(clean)
              ? 'install_deps'
              : 'raw_command';

    return {
      status: 'matched',
      plan: buildConsolePlan({
        rawCommand: clean,
        resolvedCommand: clean,
        cwd: projectCwd(projectEntry),
        project,
        intent,
        fromKnownProjectScript,
        summary:
          safety.level === 'blocked'
            ? 'Blocked command'
            : safety.level === 'high'
              ? `High-risk command in ${project}`
              : `Run ${clean}`,
        explanation: `Parsed as direct shell command (${safety.matchedRule}).`,
      }),
    };
  }

  const { intent, slot, needsProject } = extractIntentAndSlot(clean);
  if (intent) {
    if (!slot) {
      if (projects.length === 1) {
        return {
          status: 'matched',
          plan: resolveIntentCommand(intent, projects[0]!, clean),
        };
      }
      if (!needsProject && intent === 'git_status') {
        const defaultProject = projects.find((p) => p.id === 'oja') ?? projects[0]!;
        return {
          status: 'matched',
          plan: buildConsolePlan({
            rawCommand: clean,
            resolvedCommand: 'git status',
            cwd: projectCwd(defaultProject),
            project: defaultProject.id,
            intent: 'git_status',
            fromKnownProjectScript: true,
            summary: `Check git status in ${defaultProject.id}`,
            explanation: `Matched git_status intent defaulting to ${defaultProject.id}.`,
          }),
        };
      }
      return buildAmbiguous(intent, clean, 'Which project should I run this in?', projects);
    }

    const res = resolveProjectSlot(slot, projects);
    if (res.project) {
      return {
        status: 'matched',
        plan: resolveIntentCommand(intent, res.project, clean, res.fuzzyFrom),
      };
    }

    if (res.ambiguous.length > 1) {
      return buildAmbiguous(
        intent,
        clean,
        `Multiple projects match "${slot}". Which project did you mean?`,
        res.ambiguous,
      );
    }

    return buildAmbiguous(
      intent,
      clean,
      `Project "${slot}" was not recognized. Pick a project:`,
      projects,
    );
  }

  return {
    status: 'no-match',
    rawInput: clean,
    message: `No deterministic rule matched "${clean}".`,
    suggestions: [
      'start the dev server for oja',
      'run tests in covenant-portal',
      'install deps in netpulse',
      'build oja',
      'git status',
    ],
    aiHelperStatus: 'not-configured',
  };
}
