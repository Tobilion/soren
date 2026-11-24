import React from 'react';
import { ArrowDown, ArrowUp, Copy, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { SceneAction } from '@/contract';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { Badge, Button, Input, pushToast } from '@/ui/primitives';
import { DockEditorSection } from './DockEditorSection';
import { SceneActionEditor } from './SceneActionEditor';

export function LayoutPage(): React.ReactElement {
  const workspaces = useLayoutStore((s) => s.workspaces);
  const activeWorkspaceId = useLayoutStore((s) => s.activeWorkspaceId);
  const switchWorkspace = useLayoutStore((s) => s.switchWorkspace);
  const createWorkspace = useLayoutStore((s) => s.createWorkspace);
  const deleteWorkspace = useLayoutStore((s) => s.deleteWorkspace);
  const saveCurrentWorkspaceSnapshot = useLayoutStore((s) => s.saveCurrentWorkspaceSnapshot);
  const openApp = useLayoutStore((s) => s.openApp);

  const scenes = useSceneStore((s) => s.scenes);
  const createScene = useSceneStore((s) => s.createScene);
  const updateScene = useSceneStore((s) => s.updateScene);
  const deleteScene = useSceneStore((s) => s.deleteScene);
  const duplicateScene = useSceneStore((s) => s.duplicateScene);
  const reorderScene = useSceneStore((s) => s.reorderScene);
  const runScene = useSceneStore((s) => s.runScene);

  const [newWsName, setNewWsName] = React.useState('');
  const [newSceneName, setNewSceneName] = React.useState('');
  const [newSceneApps, setNewSceneApps] = React.useState('notes, network');
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const handleCreateWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    const ws = createWorkspace(newWsName.trim());
    setNewWsName('');
    pushToast({ title: 'Workspace created', description: ws.name, tone: 'ok' });
  };

  const handleCreateScene = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSceneName.trim();
    if (!cleanName) return;
    const appIds = newSceneApps
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const actions: SceneAction[] = appIds.map((appId) => ({ type: 'openApp', appId }));
    actions.push({
      type: 'showToast',
      title: `${cleanName} active`,
      tone: 'ok',
    });
    createScene({
      name: cleanName,
      icon: 'sparkles',
      description: `Opens ${appIds.join(', ') || 'configured steps'}`,
      actions,
    });
    setNewSceneName('');
    pushToast({ title: 'Scene created', description: cleanName, tone: 'ok' });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
          Workspaces &amp; Scenes
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Switch named window layouts or automate multi-App routines cleanly.
        </p>
      </div>

      {/* Workspaces */}
      <section className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-semibold text-[var(--text)]">Workspaces</h3>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              saveCurrentWorkspaceSnapshot();
              pushToast({ title: 'Workspace snapshot saved', tone: 'ok' });
            }}
          >
            Save current snapshot
          </Button>
        </div>

        <div className="space-y-1.5">
          {workspaces.map((ws, idx) => {
            const active = ws.id === activeWorkspaceId;
            return (
              <div
                key={ws.id}
                data-workspace-row={ws.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Badge tone={active ? 'accent' : 'neutral'}>#{idx + 1}</Badge>
                  <span className="text-sm font-medium text-[var(--text)] truncate">{ws.name}</span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {ws.windows.length} window{ws.windows.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant={active ? 'primary' : 'secondary'}
                    onClick={() => switchWorkspace(ws.id)}
                  >
                    {active ? 'Active' : 'Switch'}
                  </Button>
                  {workspaces.length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete workspace ${ws.name}`}
                      onClick={() => deleteWorkspace(ws.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleCreateWorkspace} className="flex items-end gap-2 pt-1">
          <div className="flex-1">
            <Input
              label="New workspace"
              placeholder="e.g. Exam Prep"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
            />
          </div>
          <Button type="submit" size="md" variant="secondary">
            <Plus className="w-3.5 h-3.5" />
            Create
          </Button>
        </form>
      </section>

      {/* Scenes */}
      <section className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
        <h3 className="text-sm font-semibold text-[var(--text)]">Scenes</h3>
        <div className="space-y-2">
          {scenes.map((scene, idx) => (
            <div
              key={scene.id}
              data-scene-row={scene.id}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text)]">{scene.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {scene.actions.length} step{scene.actions.length === 1 ? '' : 's'} ·{' '}
                    {scene.description ?? 'Custom workflow'}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void runScene(scene.id, openApp)}
                  >
                    <Play className="w-3.5 h-3.5" />
                    Run
                  </Button>
                  <Button
                    size="sm"
                    variant={editingId === scene.id ? 'secondary' : 'ghost'}
                    aria-label={`Edit ${scene.name}`}
                    onClick={() => setEditingId(editingId === scene.id ? null : scene.id)}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Duplicate ${scene.name}`}
                    onClick={() => duplicateScene(scene.id)}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${scene.name} up`}
                    disabled={idx === 0}
                    onClick={() => reorderScene(scene.id, 'up')}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${scene.name} down`}
                    disabled={idx === scenes.length - 1}
                    onClick={() => reorderScene(scene.id, 'down')}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${scene.name}`}
                    onClick={() => deleteScene(scene.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {editingId === scene.id && (
                <SceneActionEditor
                  scene={scene}
                  onCancel={() => setEditingId(null)}
                  onSave={(patch) => {
                    updateScene(scene.id, patch);
                    setEditingId(null);
                    pushToast({
                      title: 'Scene updated',
                      description: patch.name ?? scene.name,
                      tone: 'ok',
                    });
                  }}
                />
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={handleCreateScene}
          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end pt-1"
        >
          <Input
            label="Scene name"
            placeholder="e.g. Weekend Audit"
            value={newSceneName}
            onChange={(e) => setNewSceneName(e.target.value)}
          />
          <Input
            label="App IDs (comma separated)"
            placeholder="notes, network"
            value={newSceneApps}
            onChange={(e) => setNewSceneApps(e.target.value)}
          />
          <Button type="submit" size="md" variant="secondary">
            <Plus className="w-3.5 h-3.5" />
            Add Scene
          </Button>
        </form>
      </section>

      <DockEditorSection />
    </div>
  );
}
