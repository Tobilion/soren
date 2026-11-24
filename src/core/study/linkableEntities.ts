export type LinkableEntityType = 'course' | 'topic' | 'project' | 'note';

export interface LinkableEntityItem {
  type: LinkableEntityType;
  id: string;
  label: string;
  subtitle?: string;
}

export type LinkableEntityProvider = () => LinkableEntityItem[];

const providers = new Map<string, LinkableEntityProvider>();

export function registerLinkableProvider(
  providerId: string,
  provider: LinkableEntityProvider,
): () => void {
  providers.set(providerId, provider);
  return () => {
    providers.delete(providerId);
  };
}

export function listLinkableEntities(): LinkableEntityItem[] {
  const out: LinkableEntityItem[] = [];
  for (const provider of providers.values()) {
    try {
      out.push(...provider());
    } catch {
      // Isolate provider failures cleanly
    }
  }
  return out;
}

export function resolveLinkableEntity(
  link: { type: LinkableEntityType; id: string } | undefined,
): { label: string; deleted: boolean } | null {
  if (!link) return null;
  const match = listLinkableEntities().find((e) => e.type === link.type && e.id === link.id);
  if (match) {
    return { label: match.label, deleted: false };
  }
  return { label: '(deleted)', deleted: true };
}

export function clearLinkableProviders(): void {
  providers.clear();
}
