import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { apply } from '../src/host/index.js';

/**
 * Authorization across DSH generations:
 *   0.3.0 — WebRoute auth defaults to required and the webserver passes the
 *           admitted Peer to the handler; connection.requestRejection() is gone
 *           and connection.admit() needs connection.authentication in inject.
 *   0.4.0 — the associated service key moved to connection:authentication;
 *           the old dot spelling is still normalized to the same service.
 *   0.2.2 — no WebRoute auth field; connection.requestRejection() is the check.
 */
async function makeHandler(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'iwb-host-auth-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = dir;
  t.after(async () => {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    await rm(dir, { recursive: true, force: true });
  });

  let handler;
  let teardown;
  const injectCalls = [];
  const ctx = {
    webServer: {
      register(route) {
        handler = route.handler;
        return () => {};
      },
    },
    effect(fn) {
      teardown = fn();
      return teardown;
    },
    get(name) {
      return name === 'connection' ? options.connection : undefined;
    },
  };
  if (options.inject) {
    ctx.inject = (deps, callback) => {
      assert.equal(deps[0], 'connection');
      injectCalls.push(deps[1]);
      const active = options.injectKeys || ['connection.authentication', 'connection:authentication'];
      if (!active.includes(deps[1])) return;
      const scope = {
        connection: options.connection,
        effect(fn) {
          return fn();
        },
      };
      callback(scope);
    };
  }
  apply(ctx);
  t.after(() => teardown?.());
  handler.injectCalls = injectCalls;
  return handler;
}

function dispatch(handler, { method = 'GET', body, peer } = {}) {
  return new Promise((resolve) => {
    const req = new Readable({ read() {} });
    req.method = method;
    req.url = '/api/inspiration-workbench/layout';
    req.headers = {};
    process.nextTick(() => {
      if (body !== undefined) req.push(body);
      req.push(null);
    });
    const chunks = [];
    const res = {
      statusCode: 200,
      writeHead(status, extra = {}) {
        this.statusCode = status;
        this.headers = extra;
        return this;
      },
      write(chunk) {
        chunks.push(Buffer.from(chunk));
        return true;
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk));
        resolve({ status: this.statusCode, text: Buffer.concat(chunks).toString('utf8') });
      },
    };
    handler(req, res, peer);
  });
}

test('0.3.0: the webserver-admitted Peer authorizes the layout API', async (t) => {
  const handler = await makeHandler(t, {
    connection: {
      admit() {
        throw new Error('should not be called when the Peer is already admitted');
      },
    },
  });
  const response = await dispatch(handler, { peer: { id: 'peer-1' } });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.text).layout, null);
});

test('0.3.0: no Peer and only admit() → 401 fail-closed without an inject scope', async (t) => {
  const handler = await makeHandler(t, {
    connection: { admit: () => ({ peer: { id: 'peer-1' } }) },
  });
  assert.equal((await dispatch(handler)).status, 401);
});

test('0.3.0: relaxed auth (no Peer) falls back to scoped connection.admit()', async (t) => {
  const handler = await makeHandler(t, {
    connection: { admit: () => ({ peer: { id: 'peer-1' } }) },
    inject: true,
  });
  const response = await dispatch(handler);
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.text).layout, null);
});

test('0.3.0: scoped admit() rejection maps to 401/403', async (t) => {
  let rejection = 401;
  const handler = await makeHandler(t, {
    connection: { admit: () => ({ rejection }) },
    inject: true,
  });
  assert.equal((await dispatch(handler)).status, 401);
  rejection = 403;
  assert.equal((await dispatch(handler)).status, 403);
});

test('0.3.0: scoped admit() throwing fails closed', async (t) => {
  const handler = await makeHandler(t, {
    connection: {
      admit() {
        throw new Error('boom');
      },
    },
    inject: true,
  });
  assert.equal((await dispatch(handler)).status, 401);
});

test('0.4.0: both associated authentication key spellings are injected', async (t) => {
  const handler = await makeHandler(t, {
    connection: { admit: () => ({ peer: { id: 'peer-1' } }) },
    inject: true,
  });
  assert.deepEqual(handler.injectCalls, ['connection.authentication', 'connection:authentication']);
  assert.equal((await dispatch(handler)).status, 200);
});

test('0.4.0: the colon associated key scope admits when only it is active', async (t) => {
  const handler = await makeHandler(t, {
    connection: { admit: () => ({ peer: { id: 'peer-1' } }) },
    inject: true,
    injectKeys: ['connection:authentication'],
  });
  assert.equal((await dispatch(handler)).status, 200);
});

test('0.3.0: the dot associated key scope still admits when only it is active', async (t) => {
  const handler = await makeHandler(t, {
    connection: { admit: () => ({ peer: { id: 'peer-1' } }) },
    inject: true,
    injectKeys: ['connection.authentication'],
  });
  assert.equal((await dispatch(handler)).status, 200);
});

test('0.2.2: requestRejection() still authorizes and rejects without a Peer', async (t) => {
  let rejection;
  const handler = await makeHandler(t, {
    connection: { requestRejection: () => rejection },
  });
  assert.equal((await dispatch(handler)).status, 200);

  rejection = 401;
  const denied = await dispatch(handler);
  assert.equal(denied.status, 401);
  assert.equal(denied.text, 'Unauthorized');
});

test('0.2.2: requestRejection() is preferred when both connection shapes exist', async (t) => {
  let admitCalls = 0;
  const handler = await makeHandler(t, {
    connection: {
      requestRejection: () => undefined,
      admit() {
        admitCalls += 1;
        return { rejection: 401 };
      },
    },
    inject: true,
  });
  assert.equal((await dispatch(handler)).status, 200);
  assert.equal(admitCalls, 0);
});

test('missing connection service fails closed', async (t) => {
  const handler = await makeHandler(t, {});
  const response = await dispatch(handler);
  assert.equal(response.status, 401);
  assert.equal(response.text, 'Unauthorized');
});
