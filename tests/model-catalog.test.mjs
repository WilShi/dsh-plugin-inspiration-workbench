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

test('0.4.0: modelCatalog reads the colon remote:models service first', async () => {
  const calls = [];
  const adapter = makeAdapter((name) => {
    if (name === 'remote:models') {
      return {
        catalog: async () => {
          calls.push('remote:models.catalog');
          return { ok: true, value: CATALOG };
        },
      };
    }
    if (name === 'remote.models') throw new Error('dot key must not win over the colon key');
    return undefined;
  });
  assert.deepEqual(await adapter.modelCatalog(), CATALOG);
  assert.deepEqual(calls, ['remote:models.catalog']);
});

test('0.4.0: remoteSession reads the colon remote:session service (model picker)', () => {
  const adapter = makeAdapter((name) => {
    if (name === 'remote:session') return { selectModel: async () => ({ ok: true }) };
    return undefined;
  });
  assert.equal(adapter.hasModelPicker(), true);
});

test('0.4.0: answerQuestion reads the colon remote:userQuestions service', async () => {
  const seen = [];
  const adapter = makeAdapter((name) => {
    if (name === 'remote:userQuestions') {
      return {
        answer: async (sessionId, callId, payload) => {
          seen.push([sessionId, callId, payload]);
          return { ok: true, value: { answered: true } };
        },
      };
    }
    return undefined;
  });
  assert.deepEqual(await adapter.answerQuestion('s1', 'c1', ['A']), { answered: true });
  assert.deepEqual(seen, [['s1', 'c1', { answers: ['A'] }]]);
});
