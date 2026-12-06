// Phase 10 — read the existing Console project registry for the power tools.
// The native picker remains the only way to add a project.

import { ok, type Result } from '@/contract';
import { CONSOLE_PROJECTS_LIST, type ConsoleProject } from '@/contract/consoleEngine';
import { powerInvoke } from './client';

export async function listRegisteredProjects(): Promise<Result<ConsoleProject[]>> {
  const result = await powerInvoke<{ projects: ConsoleProject[] }>(CONSOLE_PROJECTS_LIST, {});
  if (!result.ok) return result;
  return ok(result.value.projects);
}
