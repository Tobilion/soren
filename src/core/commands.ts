import type { Command } from '@/contract';
import { getAllApps } from '@/core/registry';

class CommandRegistry {
  private shellCommands = new Map<string, Command>();

  registerShellCommand(cmd: Command): void {
    this.shellCommands.set(cmd.id, cmd);
  }

  registerShellCommands(cmds: Command[]): void {
    for (const cmd of cmds) {
      this.shellCommands.set(cmd.id, cmd);
    }
  }

  clearShellCommands(): void {
    this.shellCommands.clear();
  }

  getAllCommands(): Command[] {
    const appCommands = getAllApps().flatMap((app) => app.commands ?? []);
    return [...Array.from(this.shellCommands.values()), ...appCommands];
  }

  getCommand(id: string): Command | undefined {
    const shell = this.shellCommands.get(id);
    if (shell) return shell;
    for (const app of getAllApps()) {
      const found = app.commands?.find((c) => c.id === id);
      if (found) return found;
    }
    return undefined;
  }

  async execute(id: string): Promise<boolean> {
    const cmd = this.getCommand(id);
    if (!cmd) return false;
    await cmd.run();
    return true;
  }
}

export const commandRegistry = new CommandRegistry();

export interface ConsoleCommandHandoff {
  rawCommand: string;
  outputLines: string[];
}

let lastConsoleHandoff: ConsoleCommandHandoff | null = null;

export function setLastConsoleHandoff(handoff: ConsoleCommandHandoff): void {
  lastConsoleHandoff = handoff;
}

export function getLastConsoleHandoff(): ConsoleCommandHandoff | null {
  return lastConsoleHandoff;
}

/** Consumes the handoff so reopening Console does not import the same output twice. */
export function clearLastConsoleHandoff(): void {
  lastConsoleHandoff = null;
}
