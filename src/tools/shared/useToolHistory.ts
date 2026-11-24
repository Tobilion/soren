import React from 'react';
import { nowMs } from '@/core/clock';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';

export interface ToolHistoryEntry {
  id: string;
  input: string;
  output: string;
  at: number;
}

const MAX_ITEMS = 20;

export async function loadToolHistoryMap(): Promise<Record<string, ToolHistoryEntry[]>> {
  const res = await getServices().storage.get<Record<string, ToolHistoryEntry[]>>(
    STORAGE_KEYS.TOOL_HISTORY,
  );
  if (res.ok && res.value && typeof res.value === 'object') {
    return res.value;
  }
  return {};
}

export async function appendToolHistory(
  toolId: string,
  input: string,
  output: string,
): Promise<ToolHistoryEntry[]> {
  const map = await loadToolHistoryMap();
  const prev = map[toolId] ?? [];
  const next: ToolHistoryEntry[] = [
    { id: `th-${nowMs()}-${Math.random().toString(36).slice(2, 6)}`, input, output, at: nowMs() },
    ...prev.filter((item) => item.input !== input || item.output !== output),
  ].slice(0, MAX_ITEMS);
  map[toolId] = next;
  await getServices().storage.set(STORAGE_KEYS.TOOL_HISTORY, map);
  return next;
}

export function useToolHistory(toolId: string) {
  const [items, setItems] = React.useState<ToolHistoryEntry[]>([]);

  React.useEffect(() => {
    let mounted = true;
    void loadToolHistoryMap().then((map) => {
      if (mounted) setItems(map[toolId] ?? []);
    });
    return () => {
      mounted = false;
    };
  }, [toolId]);

  const record = React.useCallback(
    async (input: string, output: string) => {
      const next = await appendToolHistory(toolId, input, output);
      setItems(next);
    },
    [toolId],
  );

  const clear = React.useCallback(async () => {
    const map = await loadToolHistoryMap();
    map[toolId] = [];
    await getServices().storage.set(STORAGE_KEYS.TOOL_HISTORY, map);
    setItems([]);
  }, [toolId]);

  return { items, record, clear };
}
