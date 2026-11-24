import {
  AppManifestSchema,
  ToolManifestSchema,
  type AppDefinition,
  type ToolDefinition,
} from '@/contract';

const registry = new Map<string, AppDefinition>();
const registrationOrder: string[] = [];

const toolRegistry = new Map<string, ToolDefinition>();
const toolRegistrationOrder: string[] = [];

export function registerApp(def: AppDefinition): AppDefinition {
  if (!def.id || !/^[a-z0-9-]+$/.test(def.id)) {
    throw new Error(`Invalid App id "${def.id}". Must be lowercase alphanumeric/hyphen.`);
  }
  if (registry.has(def.id)) {
    throw new Error(`Duplicate App registration rejected: "${def.id}" is already registered.`);
  }
  const parsed = AppManifestSchema.safeParse(def.manifest);
  if (!parsed.success) {
    throw new Error(`Invalid manifest for App "${def.id}": ${parsed.error.message}`);
  }
  registry.set(def.id, def);
  registrationOrder.push(def.id);
  return def;
}

export function getApp(id: string): AppDefinition | undefined {
  return registry.get(id);
}

export function getAllApps(): AppDefinition[] {
  return registrationOrder
    .map((id) => registry.get(id))
    .filter((app): app is AppDefinition => Boolean(app));
}

export function clearAppRegistry(): void {
  registry.clear();
  registrationOrder.length = 0;
}

export function registerTool(def: ToolDefinition): ToolDefinition {
  if (!def.id || !/^[a-z0-9-]+$/.test(def.id)) {
    throw new Error(`Invalid Tool id "${def.id}". Must be lowercase alphanumeric/hyphen.`);
  }
  if (toolRegistry.has(def.id)) {
    throw new Error(`Duplicate Tool registration rejected: "${def.id}" is already registered.`);
  }
  const parsed = ToolManifestSchema.safeParse(def.manifest);
  if (!parsed.success) {
    throw new Error(`Invalid manifest for Tool "${def.id}": ${parsed.error.message}`);
  }
  toolRegistry.set(def.id, def);
  toolRegistrationOrder.push(def.id);
  return def;
}

export function getTool(id: string): ToolDefinition | undefined {
  return toolRegistry.get(id);
}

export function getAllTools(): ToolDefinition[] {
  return toolRegistrationOrder
    .map((id) => toolRegistry.get(id))
    .filter((tool): tool is ToolDefinition => Boolean(tool));
}

export function clearToolRegistry(): void {
  toolRegistry.clear();
  toolRegistrationOrder.length = 0;
}
