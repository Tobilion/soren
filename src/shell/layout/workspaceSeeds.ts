import type { WorkspaceSnapshot } from '@/contract';
import { clampWindowToCanvas, createDefaultLayout, type CanvasMetrics } from './layoutMath';

export function createSeedWorkspaces(canvas: CanvasMetrics): WorkspaceSnapshot[] {
  const mainLayout = createDefaultLayout(canvas);

  const studyNotes = clampWindowToCanvas(
    {
      id: 'win-study-notes',
      appId: 'notes',
      x: 56,
      y: canvas.topInset + 28,
      w: 580,
      h: 460,
      z: 1,
      mode: 'normal',
      minimized: false,
      workspaceId: 'study',
    },
    canvas,
  );
  const studyFlashcards = clampWindowToCanvas(
    {
      id: 'win-study-flashcards',
      appId: 'flashcards',
      x: Math.max(420, canvas.width - 700),
      y: canvas.topInset + 28,
      w: 620,
      h: 460,
      z: 2,
      mode: 'normal',
      minimized: false,
      workspaceId: 'study',
    },
    canvas,
  );

  const devConsole = clampWindowToCanvas(
    {
      id: 'win-dev-console',
      appId: 'console',
      x: 56,
      y: canvas.topInset + 28,
      w: 620,
      h: 440,
      z: 1,
      mode: 'normal',
      minimized: false,
      workspaceId: 'dev',
    },
    canvas,
  );
  const devNetwork = clampWindowToCanvas(
    {
      id: 'win-dev-network',
      appId: 'network',
      x: Math.max(420, canvas.width - 680),
      y: canvas.topInset + 28,
      w: 620,
      h: 440,
      z: 2,
      mode: 'normal',
      minimized: false,
      workspaceId: 'dev',
    },
    canvas,
  );

  return [
    {
      id: 'main',
      name: 'Main',
      windows: mainLayout.windows,
      focusedWindowId: mainLayout.focusedWindowId,
    },
    {
      id: 'study',
      name: 'Study',
      windows: [studyNotes, studyFlashcards],
      focusedWindowId: studyFlashcards.id,
    },
    {
      id: 'dev',
      name: 'Dev',
      windows: [devConsole, devNetwork],
      focusedWindowId: devConsole.id,
    },
  ];
}
