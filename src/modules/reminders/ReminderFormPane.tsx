import React from 'react';
import { format } from 'date-fns';
import { nowMs } from '@/core/clock';
import { getAllApps, getAllTools } from '@/core/registry';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { MOCK_PROJECTS } from '@/services/projects/projects.mock';
import type {
  ReminderAction,
  ReminderItem,
  ReminderPriority,
  ReminderRepeatRule,
} from '@/services/reminders/reminders.types';
import { Button, Segmented, Toggle } from '@/ui/primitives';

interface ReminderFormPaneProps {
  initial?: ReminderItem | null;
  defaultDateStr?: string | null;
  onSubmit: (values: {
    title: string;
    dueAt: number;
    repeat: ReminderRepeatRule;
    priority: ReminderPriority;
    notifyBrowser: boolean;
    action: ReminderAction;
  }) => Promise<void>;
  onCancel: () => void;
}

type ActionKind = 'none' | 'openApp' | 'openTool' | 'runScene' | 'runCommand';

function toRepeatPreset(repeat: ReminderRepeatRule): string {
  if (typeof repeat === 'object' && 'everyMinutes' in repeat) {
    if (repeat.everyMinutes === 30) return 'every:30';
    if (repeat.everyMinutes === 60) return 'every:60';
    return 'custom';
  }
  return repeat;
}

function buildRepeatRule(preset: string, customMinutes: number): ReminderRepeatRule {
  if (preset === 'every:30') return { everyMinutes: 30 };
  if (preset === 'every:60') return { everyMinutes: 60 };
  if (preset === 'custom') {
    return { everyMinutes: Math.max(1, Math.round(customMinutes) || 15) };
  }
  if (preset === 'daily' || preset === 'weekdays' || preset === 'weekly' || preset === 'monthly') {
    return preset;
  }
  return 'none';
}

export function ReminderFormPane({
  initial,
  defaultDateStr,
  onSubmit,
  onCancel,
}: ReminderFormPaneProps): React.ReactElement {
  const scenes = useSceneStore((s) => s.scenes);
  const apps = React.useMemo(() => getAllApps().filter((a) => a.id !== 'settings'), []);
  const tools = getAllTools();

  const defaultDue = initial?.dueAt ?? nowMs() + 30 * 60_000;
  const [title, setTitle] = React.useState(initial?.title ?? '');
  const [dateStr, setDateStr] = React.useState(
    initial ? format(initial.dueAt, 'yyyy-MM-dd') : (defaultDateStr || format(defaultDue, 'yyyy-MM-dd')),
  );
  const [timeStr, setTimeStr] = React.useState(format(defaultDue, 'HH:mm'));
  const [repeatPreset, setRepeatPreset] = React.useState(toRepeatPreset(initial?.repeat ?? 'none'));
  const [customMinutes, setCustomMinutes] = React.useState(
    initial && typeof initial.repeat === 'object' ? initial.repeat.everyMinutes : 45,
  );
  const [priority, setPriority] = React.useState<ReminderPriority>(initial?.priority ?? 'medium');
  const [notifyBrowser, setNotifyBrowser] = React.useState(initial?.notifyBrowser ?? true);

  const initAction = initial?.action ?? { type: 'none' };
  const [actionKind, setActionKind] = React.useState<ActionKind>(initAction.type);
  const [actionAppId, setActionAppId] = React.useState(
    initAction.type === 'openApp' ? initAction.appId : (apps[0]?.id ?? 'flashcards'),
  );
  const [actionToolId, setActionToolId] = React.useState(
    initAction.type === 'openTool' ? initAction.toolId : (tools[0]?.id ?? ''),
  );
  const [actionSceneId, setActionSceneId] = React.useState(
    initAction.type === 'runScene' ? initAction.sceneId : (scenes[0]?.id ?? 'study-mode'),
  );
  const [actionProjectId, setActionProjectId] = React.useState(
    initAction.type === 'runCommand' ? (initAction.projectId ?? 'oja') : 'oja',
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const [yr, mo, dy] = dateStr.split('-').map(Number);
    const [hr, min] = timeStr.split(':').map(Number);
    const dueAt = new Date(
      yr || 2026,
      (mo || 1) - 1,
      dy || 1,
      Number.isFinite(hr) ? hr : 9,
      Number.isFinite(min) ? min : 0,
      0,
      0,
    ).getTime();

    let action: ReminderAction = { type: 'none' };
    if (actionKind === 'openApp') {
      action = { type: 'openApp', appId: actionAppId };
    } else if (actionKind === 'openTool') {
      action = { type: 'openTool', toolId: actionToolId };
    } else if (actionKind === 'runScene') {
      action = { type: 'runScene', sceneId: actionSceneId };
    } else if (actionKind === 'runCommand') {
      const proj = MOCK_PROJECTS.find((p) => p.id === actionProjectId) ?? MOCK_PROJECTS[0]!;
      action = {
        type: 'runCommand',
        label: `Open project: ${proj.name}`,
        projectId: proj.id,
        rawCommand: `dev server for ${proj.id}`,
      };
    }

    await onSubmit({
      title: title.trim() || 'Untitled reminder',
      dueAt,
      repeat: buildRepeatRule(repeatPreset, customMinutes),
      priority,
      notifyBrowser,
      action,
    });
    if (!initial) {
      const nextDue = nowMs() + 30 * 60_000;
      setTitle('');
      setDateStr(format(nextDue, 'yyyy-MM-dd'));
      setTimeStr(format(nextDue, 'HH:mm'));
      setRepeatPreset('none');
      setCustomMinutes(45);
      setPriority('medium');
      setNotifyBrowser(true);
      setActionKind('none');
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      data-testid="reminder-form"
      className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 space-y-2"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-serif-display text-[17px] leading-tight font-semibold text-[var(--heading)]">
          {initial ? 'Edit reminder' : 'New reminder'}
        </h3>
      </div>

      <input
        type="text"
        required
        aria-label="Reminder title"
        data-testid="reminder-form-title"
        placeholder="e.g., Prepare agenda for kick-off"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full h-8 px-2.5 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
      />

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5 text-[11px] text-[var(--text-muted)]">
          <span>Date</span>
          <input
            type="date"
            aria-label="Due date"
            data-testid="reminder-form-date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="w-full h-7 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          />
        </label>

        <label className="space-y-0.5 text-[11px] text-[var(--text-muted)]">
          <span>Time</span>
          <input
            type="time"
            aria-label="Due time"
            data-testid="reminder-form-time"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            className="w-full h-7 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <label className="space-y-0.5 text-[11px] text-[var(--text-muted)] block">
          <span>Repeat</span>
          <select
            aria-label="Repeat rule"
            data-testid="reminder-form-repeat"
            value={repeatPreset}
            onChange={(e) => setRepeatPreset(e.target.value)}
            className="w-full h-7 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          >
            <option value="none">Never</option>
            <option value="daily">Daily</option>
            <option value="weekdays">Weekdays</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="every:30">Every 30 minutes</option>
            <option value="every:60">Every 60 minutes</option>
            <option value="custom">Custom interval…</option>
          </select>
        </label>

        {repeatPreset === 'custom' && (
          <label className="flex items-center justify-between gap-2 text-xs text-[var(--text)]">
            <span className="text-[11px] text-[var(--text-muted)]">Every (minutes)</span>
            <input
              type="number"
              min={1}
              max={43200}
              aria-label="Custom repeat minutes"
              data-testid="reminder-form-custom-minutes"
              value={customMinutes}
              onChange={(e) => setCustomMinutes(Math.max(1, Number(e.target.value) || 1))}
              className="w-24 h-7 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] tabular-nums"
            />
          </label>
        )}
      </div>

      <div className="space-y-1">
        <span className="text-[11px] text-[var(--text-muted)] block">Priority</span>
        <Segmented<ReminderPriority>
          ariaLabel="Priority"
          value={priority}
          onValueChange={setPriority}
          options={[
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High' },
          ]}
        />
      </div>

      <div className="space-y-1.5 pt-1 border-t border-[var(--border)]">
        <label className="space-y-0.5 text-[11px] text-[var(--text-muted)] block">
          <span>Action on fire</span>
          <select
            aria-label="Action type"
            data-testid="reminder-form-action-kind"
            value={actionKind}
            onChange={(e) => setActionKind(e.target.value as ActionKind)}
            className="w-full h-7 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          >
            <option value="none">Notify only</option>
            <option value="openApp">Open App</option>
            <option value="openTool">Open Tool</option>
            <option value="runScene">Run Scene</option>
            <option value="runCommand">Open Project Command</option>
          </select>
        </label>

        {actionKind === 'openApp' && (
          <select
            aria-label="Target App"
            data-testid="reminder-form-action-app"
            value={actionAppId}
            onChange={(e) => setActionAppId(e.target.value)}
            className="w-full h-8 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          >
            {apps.map((app) => (
              <option key={app.id} value={app.id}>
                Open {app.manifest.name}
              </option>
            ))}
          </select>
        )}

        {actionKind === 'openTool' && (
          <select
            aria-label="Target Tool"
            data-testid="reminder-form-action-tool"
            value={actionToolId}
            onChange={(e) => setActionToolId(e.target.value)}
            className="w-full h-8 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          >
            {tools.length === 0 ? (
              <option value="">No tools installed</option>
            ) : (
              tools.map((t) => (
                <option key={t.id} value={t.id}>
                  Open {t.manifest.name}
                </option>
              ))
            )}
          </select>
        )}

        {actionKind === 'runScene' && (
          <select
            aria-label="Target Scene"
            data-testid="reminder-form-action-scene"
            value={actionSceneId}
            onChange={(e) => setActionSceneId(e.target.value)}
            className="w-full h-8 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          >
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                Run {sc.name}
              </option>
            ))}
          </select>
        )}

        {actionKind === 'runCommand' && (
          <select
            aria-label="Target Project"
            value={actionProjectId}
            onChange={(e) => setActionProjectId(e.target.value)}
            className="w-full h-8 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
          >
            {MOCK_PROJECTS.map((proj) => (
              <option key={proj.id} value={proj.id}>
                Open project: {proj.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-[var(--text)]">System notification</span>
        <Toggle
          ariaLabel="System notification"
          checked={notifyBrowser}
          onCheckedChange={setNotifyBrowser}
        />
      </div>

      <div className="flex justify-end gap-2 pt-1">
        {initial && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" variant="primary" data-testid="reminder-form-submit">
          {initial ? 'Save reminder' : 'Create Reminder'}
        </Button>
      </div>
    </form>
  );
}
