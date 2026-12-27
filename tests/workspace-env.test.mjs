import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionsAdapter } from '../src/client/sessions.js';

/**
 * DSH 0.4.0 keeps WorkspaceView.path on the wire (main directory of the
 * default environment) although the Host Workspace entity lost path. The
 * adapter must still read it, and fall back to the environment record when a
 * build stops sending the convenience field.
 */
function makeAdapter(service) {
  return createSessionsAdapter({ get: (name) => (name === 'workspaces' ? service : undefined) });
}

test('0.4.0: listWorkspaces reads WorkspaceView.path from the snapshot', () => {
  const service = {
    list: {
      getSnapshot: () => ({
        items: [{ workspaceId: 'w1', title: 'Workspace 1', path: '/tmp/ws1', sessionIds: ['s1'] }],
      }),
    },
  };
  assert.deepEqual(makeAdapter(service).listWorkspaces(), [
    { id: 'w1', title: 'Workspace 1', path: '/tmp/ws1', sessionIds: ['s1'] },
  ]);
});

test('0.4.0: listWorkspaces falls back to the default environment main directory', () => {
  const service = {
    list: {
      getSnapshot: () => ({
        items: [{ workspaceId: 'w1', title: 'Workspace 1', defaultEnvironmentId: 'e1', sessionIds: ['s1'] }],
      }),
    },
    environments: {
      getSnapshot: () => [
        { environmentId: 'e1', resources: [{ kind: 'dir', path: '/tmp/env-main' }, { kind: 'dir', path: '/tmp/env-extra' }] },
      ],
    },
  };
  assert.equal(makeAdapter(service).listWorkspaces()[0].path, '/tmp/env-main');
});

test('0.4.0: listWorkspaces tolerates a missing environment record', () => {
  const service = {
    list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', title: 'Workspace 1', defaultEnvironmentId: 'gone' }] }) },
    environments: { getSnapshot: () => [] },
  };
  assert.equal(makeAdapter(service).listWorkspaces()[0].path, '');
});
