// Phase 10a — declared permissions for the power tools.
//
// Each power tool has one declaration shared by its App manifest (renderer) and
// its IPC registration (main). Main refuses to register a channel that needs a
// permission the tool did not declare, so an undeclared action has no handler.

import { z } from 'zod';
import type { Permission } from './permissions';

export const POWER_TOOL_IDS = ['logs', 'launcher', 'ports', 'secrets'] as const;
export type PowerToolId = (typeof POWER_TOOL_IDS)[number];

export const PowerToolIdSchema = z.enum(POWER_TOOL_IDS);

/**
 * Least-privilege declaration per tool.
 * - logs: reads files the user picks.
 * - launcher: reads project metadata and starts the project's dev script.
 * - ports: enumerates processes and terminates one after confirmation.
 * - secrets: reads a project tree and writes the accepted-findings baseline.
 */
export const POWER_TOOL_PERMISSIONS: Record<PowerToolId, readonly Permission[]> = {
  logs: ['fs.read'],
  launcher: ['fs.read', 'process.spawn'],
  ports: ['process.spawn'],
  secrets: ['fs.read', 'fs.write', 'clipboard'],
};

export function declaredPowerToolPermissions(tool: PowerToolId): readonly Permission[] {
  return POWER_TOOL_PERMISSIONS[tool];
}
