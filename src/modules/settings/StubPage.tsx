import React from 'react';
import { Layers } from 'lucide-react';
import { EmptyState } from '@/ui/primitives';

export function StubPage({
  title,
  phase,
  summary,
}: {
  title: string;
  phase: number;
  summary: string;
}): React.ReactElement {
  return (
    <EmptyState
      title={title}
      description={`Coming in Phase ${phase}: ${summary}`}
      illustration={<Layers className="w-10 h-10 stroke-[1.5]" />}
    />
  );
}
