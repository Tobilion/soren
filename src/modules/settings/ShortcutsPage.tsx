import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { ShortcutId } from '@/core/shortcutDefaults';
import { eventToCombo } from '@/core/shortcuts';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { Badge, Button, Kbd, pushToast } from '@/ui/primitives';

export function ShortcutsPage(): React.ReactElement {
  const bindings = useShortcutStore((s) => s.bindings);
  const rebind = useShortcutStore((s) => s.rebind);
  const resetShortcut = useShortcutStore((s) => s.resetShortcut);
  const resetAll = useShortcutStore((s) => s.resetAll);

  const [capturingId, setCapturingId] = React.useState<ShortcutId | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tone: 'ok' | 'danger';
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (!capturingId) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setCapturingId(null);
        return;
      }

      const combo = eventToCombo(e);
      if (!combo) return;

      const result = rebind(capturingId, combo);
      setCapturingId(null);
      if (!result.ok) {
        setFeedback({ tone: 'danger', message: result.message ?? 'Cannot assign shortcut.' });
        pushToast({
          title: 'Shortcut blocked',
          description: result.message,
          tone: 'warn',
        });
      } else {
        setFeedback({ tone: 'ok', message: `Bound to ${combo}.` });
      }
    };

    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [capturingId, rebind]);

  const categories: Array<'Navigation' | 'Windows' | 'Workspaces'> = [
    'Navigation',
    'Windows',
    'Workspaces',
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
            Keyboard Shortcuts
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Click a keybinding to record a new shortcut. Conflicts and browser-reserved keys are
            blocked.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            resetAll();
            setFeedback({ tone: 'ok', message: 'All shortcuts restored to defaults.' });
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset all
        </Button>
      </div>

      {feedback && (
        <div role="status" className="text-xs">
          <Badge tone={feedback.tone === 'ok' ? 'ok' : 'danger'}>{feedback.message}</Badge>
        </div>
      )}

      {categories.map((cat) => (
        <section key={cat} className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {cat}
          </h3>
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/50 divide-y divide-[var(--border)]">
            {bindings
              .filter((b) => b.category === cat)
              .map((b) => {
                const isCapturing = capturingId === b.id;
                const modified = b.combo !== b.defaultCombo;
                return (
                  <div key={b.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="text-sm text-[var(--text)]">{b.label}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant={isCapturing ? 'primary' : 'secondary'}
                        data-shortcut-rebind={b.id}
                        onClick={() => {
                          setFeedback(null);
                          setCapturingId(isCapturing ? null : b.id);
                        }}
                      >
                        {isCapturing ? 'Press keys… (Esc cancel)' : <Kbd>{b.combo}</Kbd>}
                      </Button>
                      {modified && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Reset ${b.label}`}
                          onClick={() => resetShortcut(b.id)}
                        >
                          Reset
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
