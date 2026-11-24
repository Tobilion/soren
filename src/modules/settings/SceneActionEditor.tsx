import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { Scene, SceneAction } from '@/contract';
import { Button, Input } from '@/ui/primitives';

interface SceneActionEditorProps {
  scene: Scene;
  onSave: (patch: Partial<Omit<Scene, 'id'>>) => void;
  onCancel: () => void;
}

function describeAction(action: SceneAction): string {
  switch (action.type) {
    case 'openApp':
      return `Open app: ${action.appId}`;
    case 'openTool':
      return `Open tool: ${action.toolId}`;
    case 'setTheme':
      return `Set theme: ${action.themeId}${action.accentId ? ` (${action.accentId})` : ''}`;
    case 'startTimer':
      return `Start timer: ${action.label} (${action.minutes}m)`;
    case 'runCommand':
      return `Run command: ${action.commandId}`;
    case 'wait':
      return `Wait ${action.seconds}s`;
    case 'showToast':
      return `Toast: ${action.title}`;
  }
}

export function SceneActionEditor({
  scene,
  onSave,
  onCancel,
}: SceneActionEditorProps): React.ReactElement {
  const [name, setName] = React.useState(scene.name);
  const [description, setDescription] = React.useState(scene.description ?? '');
  const [actions, setActions] = React.useState<SceneAction[]>(scene.actions);
  const [newActionType, setNewActionType] = React.useState<'openApp' | 'startTimer' | 'showToast'>(
    'openApp',
  );
  const [newActionArg, setNewActionArg] = React.useState('reminders');

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= actions.length) return;
    const copy = [...actions];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(target, 0, item);
    setActions(copy);
  };

  const removeStep = (index: number) => {
    setActions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addStep = () => {
    const clean = newActionArg.trim();
    if (!clean) return;
    let next: SceneAction;
    if (newActionType === 'openApp') {
      next = { type: 'openApp', appId: clean.toLowerCase() };
    } else if (newActionType === 'startTimer') {
      const mins = Math.max(1, Number(clean) || 15);
      next = { type: 'startTimer', label: `${name.trim() || 'Focus'} timer`, minutes: mins };
    } else {
      next = { type: 'showToast', title: clean, tone: 'info' };
    }
    setActions((prev) => [...prev, next]);
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    onSave({
      name: cleanName,
      description: description.trim() || undefined,
      actions,
    });
  };

  return (
    <div data-scene-editor={scene.id} className="pt-2 border-t border-[var(--border)] space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-[var(--text-muted)]">
          Action sequence ({actions.length})
        </p>
        {actions.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] px-2 py-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border)]">
            No actions yet. Add at least one step below.
          </p>
        ) : (
          <div className="space-y-1">
            {actions.map((action, idx) => (
              <div
                key={`${action.type}-${idx}`}
                data-scene-step-index={idx}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-2)] border border-[var(--border)] text-xs"
              >
                <span className="text-[var(--text)] truncate">
                  {idx + 1}. {describeAction(action)}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Move step ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveStep(idx, -1)}
                  >
                    <ArrowUp className="w-3 h-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Move step ${idx + 1} down`}
                    disabled={idx === actions.length - 1}
                    onClick={() => moveStep(idx, 1)}
                  >
                    <ArrowDown className="w-3 h-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove step ${idx + 1}`}
                    onClick={() => removeStep(idx)}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs">
          <span className="block font-medium text-[var(--text-muted)]">Step type</span>
          <select
            aria-label="New step type"
            value={newActionType}
            onChange={(e) => {
              const val = e.target.value as 'openApp' | 'startTimer' | 'showToast';
              setNewActionType(val);
              setNewActionArg(val === 'openApp' ? 'notes' : val === 'startTimer' ? '15' : 'Done');
            }}
            className="h-9 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="openApp">Open App</option>
            <option value="startTimer">Start Timer (min)</option>
            <option value="showToast">Show Toast</option>
          </select>
        </label>
        <div className="flex-1 min-w-[140px]">
          <Input
            label={
              newActionType === 'openApp'
                ? 'App ID'
                : newActionType === 'startTimer'
                  ? 'Minutes'
                  : 'Toast title'
            }
            value={newActionArg}
            onChange={(e) => setNewActionArg(e.target.value)}
          />
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={addStep}>
          <Plus className="w-3.5 h-3.5" />
          Add step
        </Button>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" size="sm" variant="primary" onClick={handleSave}>
          Save scene
        </Button>
      </div>
    </div>
  );
}
