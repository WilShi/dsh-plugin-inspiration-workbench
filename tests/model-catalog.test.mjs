import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionsAdapter } from '../src/client/sessions.js';

const CATALOG = {
  default: { provider: 'p', model: 'm' },
  routableProviders: ['p'],
  groups: [{ id: 'p', name: 'Provider', models: [{ id: 'm', name: 'Model M' }] }],
  failures: [],
};

function makeAdapter(get) {
  return createSessionsAdapter({ get });
}

test('0.3.0: modelCatalog prefers remote.models.catalog()', async () => {
  const calls = [];
  const ctxGet = (name) => {
    if (name === 'remote.models') {
      return {
        catalog: async () => {
          calls.push('models.catalog');
          return { ok: true, value: CATALOG };
        },
      };
    }
    if (name === 'remote.session') {
      return {
        modelCatalog: async () => {
          calls.push('session.modelCatalog');
          return { ok: true, value: { groups: [] } };
        },
      };
    }
    return undefined;
  };
  const adapter = makeAdapter(ctxGet);
  assert.deepEqual(await adapter.modelCatalog(), CATALOG);
  assert.deepEqual(calls, ['models.catalog']);
});

test('0.2.2: modelCatalog falls back to remote.session.modelCatalog()', async () => {
  const calls = [];
  const adapter = makeAdapter((name) => {
    if (name === 'remote') {
      return {
        session: {
          modelCatalog: async () => {
            calls.push('session.modelCatalog');
            return { ok: true, value: CATALOG };
          },
        },
      };
    }
    return undefined;
  });
  assert.deepEqual(await adapter.modelCatalog(), CATALOG);
  assert.deepEqual(calls, ['session.modelCatalog']);
});

test('modelCatalog reads one call directly through the dotted namespace', async () => {
  const adapter = makeAdapter((name) => {
    if (name === 'remote.session') {
      return { modelCatalog: async () => ({ ok: true, value: CATALOG }) };
    }
    return undefined;
  });
  assert.deepEqual(await adapter.modelCatalog(), CATALOG);
});

test('modelCatalog degrades to an empty catalog when neither namespace exists', async () => {
  const adapter = makeAdapter(() => undefined);
  assert.deepEqual(await adapter.modelCatalog(), { groups: [] });
});

test('modelCatalog surfaces a failed Remote result and retries on the next call', async () => {
  let fail = true;
  const adapter = makeAdapter((name) => {
    if (name === 'remote.models') {
      return {
        catalog: async () => (fail ? { ok: false, error: { message: 'nope' } } : { ok: true, value: CATALOG }),
      };
    }
    return undefined;
  });
  await assert.rejects(adapter.modelCatalog(), /nope/);
  fail = false;
  assert.deepEqual(await adapter.modelCatalog(), CATALOG);
});
