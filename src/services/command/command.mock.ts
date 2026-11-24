import {
  err,
  ok,
  type CommandExecutionOutput,
  type CommandOutputLine,
  type CommandPlan,
  type CommandService,
  type Result,
} from '@/contract';
import { interpretConsoleInput } from '@/core/commandMatcher';
import { classifyCommandRisk } from '@/core/safety';
import { getMockControls } from '@/services/mockControls/mockControls.store';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockCommandService implements CommandService {
  async interpret(input: string): Promise<Result<CommandPlan>> {
    const controls = getMockControls();
    if (controls.commandFaultMode === 'slow') {
      await sleep(750);
    } else if (controls.commandFaultMode === 'timeout') {
      await sleep(500);
      return err({
        code: 'TIMEOUT',
        message: 'Command interpreter timed out.',
        retryable: true,
      });
    } else if (controls.commandFaultMode === 'denied') {
      return err({
        code: 'DENIED',
        message: 'Process execution permission denied by mock policy.',
        retryable: false,
      });
    }

    const clean = input.replace(/^>\s*/, '').trim();
    if (!clean) {
      return err({
        code: 'INVALID',
        message: 'Enter a command after > to run.',
        retryable: false,
      });
    }

    const res = interpretConsoleInput(clean);
    if (res.status === 'matched') {
      return ok(res.plan);
    }
    if (res.status === 'ambiguous') {
      const candidateNames = res.candidates.map((c) => c.id).join(', ');
      return err({
        code: 'INVALID',
        message: `${res.question} (${candidateNames})`,
        retryable: false,
      });
    }

    // Preserve explicit safe fallback if a non-pattern shell command was typed after '>'
    const safety = classifyCommandRisk(clean);
    return ok({
      id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rawCommand: clean,
      project: 'oja',
      resolvedCommand: clean,
      risk: safety.level,
      reason: safety.reason,
      summary: `Run ${clean}`,
      steps: [`Execute: ${clean}`],
    });
  }

  async execute(
    plan: CommandPlan,
    onLine?: (line: CommandOutputLine) => void,
  ): Promise<Result<CommandExecutionOutput>> {
    // Hard invariant: blocked commands MUST NEVER execute even if called directly or forged.
    const rawDecision = classifyCommandRisk(plan.rawCommand);
    const resolvedDecision = classifyCommandRisk(plan.resolvedCommand);
    if (
      plan.risk === 'blocked' ||
      rawDecision.level === 'blocked' ||
      resolvedDecision.level === 'blocked'
    ) {
      return err({
        code: 'DENIED',
        message: `Blocked command refused: ${plan.reason}`,
        retryable: false,
      });
    }

    const controls = getMockControls();
    if (controls.commandFaultMode === 'timeout') {
      return err({
        code: 'TIMEOUT',
        message: 'Mock command stream timed out.',
        retryable: true,
      });
    }
    if (controls.commandFaultMode === 'denied') {
      return err({
        code: 'DENIED',
        message: 'Command execution denied by mock controls.',
        retryable: false,
      });
    }

    const lines: CommandOutputLine[] = [
      { stream: 'info', text: `[soren] project=${plan.project} risk=${plan.risk}` },
      { stream: 'stdout', text: `$ ${plan.resolvedCommand}` },
    ];

    if (plan.risk === 'high') {
      lines.push({
        stream: 'info',
        text: `[checkpoint] created local stash/backup before ${plan.resolvedCommand}`,
      });
    }

    if (plan.resolvedCommand.includes('dev')) {
      lines.push({
        stream: 'stdout',
        text: `VITE v8 ready in 248 ms -> http://localhost:5173 (${plan.project})`,
      });
    } else if (plan.resolvedCommand.toLowerCase().includes('git status')) {
      lines.push({
        stream: 'stdout',
        text: `On branch main — 2 modified files in ${plan.project}`,
      });
    } else {
      lines.push({
        stream: 'stdout',
        text: `Completed "${plan.resolvedCommand}" cleanly (exit 0).`,
      });
    }

    for (const line of lines) {
      onLine?.(line);
      await sleep(controls.commandFaultMode === 'slow' ? 180 : 45);
    }

    return ok({ planId: plan.id, lines, exitCode: 0 });
  }
}
