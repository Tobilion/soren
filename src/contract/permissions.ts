import { z } from 'zod';

export const PermissionSchema = z.enum([
  'storage',
  'notifications',
  'process.spawn',
  'fs.read',
  'fs.write',
  'network.probe',
  'clipboard',
]);

export type Permission = z.infer<typeof PermissionSchema>;
