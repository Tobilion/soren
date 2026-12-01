// Phase 8c — native folder-picker contract. The renderer never touches dialogs.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const CONSOLE_PICK_FOLDER = 'console:pickFolder';

declareChannel(CONSOLE_PICK_FOLDER, z.object({}), {
  response: z.object({ canceled: z.boolean(), path: z.string().nullable() }),
  permissions: ['fs.read'],
  purpose: 'Pick a project folder through Electron main (no renderer OS access).',
});
