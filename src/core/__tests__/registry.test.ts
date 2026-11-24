import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { AppDefinition } from '@/contract';
import { clearAppRegistry, getAllApps, getApp, registerApp } from '../registry';

function createDummyApp(id: string): AppDefinition {
  return {
    id,
    manifest: {
      name: `App ${id}`,
      icon: 'notes',
      version: '0.1.0',
      accentHue: 25,
      minSize: { w: 300, h: 200 },
      defaultSize: { w: 500, h: 400 },
      permissions: ['storage'],
      identity: { headerStyle: 'plain', surface: 'default' },
    },
    Window: () => null,
    lifecycle: {
      onActivate: () => {},
      onSuspend: () => {},
      onResume: () => {},
      onDispose: () => {},
    },
  };
}

test('registerApp validates manifest, rejects duplicates, and exposes registered apps', () => {
  clearAppRegistry();
  registerApp(createDummyApp('alpha'));
  assert.equal(getApp('alpha')?.manifest.name, 'App alpha');
  assert.equal(getAllApps().length, 1);

  assert.throws(() => registerApp(createDummyApp('alpha')), /Duplicate App registration/);
  assert.throws(() => registerApp(createDummyApp('Invalid Id!')), /Invalid App id/);
  clearAppRegistry();
});
