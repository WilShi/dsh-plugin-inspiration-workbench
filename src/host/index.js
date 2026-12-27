import { promises as fs } from 'node:fs';
import { writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Host half of the Inspiration Workbench.
 *
 * The board layout lives in the browser, so two windows (or two devices on the
 * same Host) would drift apart and clearing site data would lose the layout.
 * This half owns a single JSON document plus a Server-Sent-Events channel so
 * every open workbench converges on the same layout:
 *
 *   GET  /api/inspiration-workbench/layout   → { rev, updatedAt, layout, issue }
 *   PUT  /api/inspiration-workbench/layout   → store document, bump rev, broadcast
 *   GET  /api/inspiration-workbench/events   → SSE { rev, kind } on every change
 *
 * Durability: writes go through a temp file + rename, the previous good document
 * is kept as `.bak`, and a corrupt primary falls back to that backup. Write
 * failures are broadcast as `save-error` frames so clients can surface them.
 * PUTs may carry `expectedRev`; a mismatch answers 409 so the writer can merge
 * and retry instead of silently clobbering another window.
 *
 * Failure policy: every endpoint degrades to "no answer" (404/500) and the
 * client simply keeps using its localStorage copy, so a Host without a web
 * server, a missing file, or a corrupt document never breaks the workbench.
 */

const API_PREFIX = '/api/inspiration-workbench';

/** The Host exposes the web server through a Cordis service; declare it up front. */
export const inject = ['webServer'];
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const SAVE_DEBOUNCE_MS = 250;
const TASK_CAP = 500;
const FLOW_CAP = 1000;

function dataFilePath() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  return join(home, 'inspiration-workbench-layout.json');
}

export function createStore(filePath = dataFilePath()) {
  let layout = null;
  let updatedAt = 0;
  let rev = 0;
  let clientId = '';
  /** Named board snapshots: [{ id, name, savedAt, layout }] */
  let canvases = [];
  let activeCanvas = null;
  let tasks = [];
  let flowEvents = [];
  /** Deleted canvas ids kept so union merges cannot resurrect them. */
  let canvasTombstones = [];
  const listeners = new Set();
  let saveTimer = null;
  let loading = null;
  let loadIssue = null;
  let saveError = null;

  function parseDocument(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('bad document');
    return parsed;
  }

  function adopt(parsed) {
    if (parsed.layout) layout = parsed.layout;
    updatedAt = Number(parsed.updatedAt) || 0;
    rev = Number(parsed.rev) || 0;
    if (Array.isArray(parsed.canvases)) canvases = parsed.canvases;
    if (typeof parsed.activeCanvas === 'string') activeCanvas = parsed.activeCanvas;
    if (Array.isArray(parsed.tasks)) tasks = parsed.tasks.slice(-TASK_CAP);
    if (Array.isArray(parsed.flowEvents)) flowEvents = parsed.flowEvents.slice(-FLOW_CAP);
    if (Array.isArray(parsed.canvasTombstones)) canvasTombstones = parsed.canvasTombstones.slice(-50);
  }

  /** Read the document once; a corrupt primary falls back to the last good backup. */
  async function ensureLoaded() {
    if (!loading) {
      loading = (async () => {
        try {
          adopt(parseDocument(await fs.readFile(filePath, 'utf8')));
        } catch {
          try {
            adopt(parseDocument(await fs.readFile(filePath + '.bak', 'utf8')));
            loadIssue = 'recovered';
          } catch {
            /* first run, or both copies unreadable: start empty and say so */
            loadIssue = 'empty';
          }
        }
      })();
    }
    return loading;
  }

  function snapshot() {
    return { layout, updatedAt, rev, issue: loadIssue, saveError };
  }

  /**
   * Full canvases, layouts included: the client keeps them in memory so it can
   * switch boards without another round-trip, and a reload must be able to
   * restore any saved canvas, not just its name.
   */
  function canvasList() {
    return canvases;
  }

  function conflict(expectedRev) {
    return typeof expectedRev === 'number' && expectedRev !== rev;
  }

  async function putCanvases(next, active, expectedRev) {
    await ensureLoaded();
    if (conflict(expectedRev)) return { conflict: true, rev, updatedAt };
    canvases = Array.isArray(next) ? next : [];
    activeCanvas = typeof active === 'string' ? active : null;
    updatedAt = Date.now();
    rev += 1;
    scheduleSave();
    broadcast('canvases');
    return { rev, updatedAt };
  }

  function taskState() {
    return { tasks, flowEvents };
  }

  async function putTasks(nextTasks, nextFlowEvents, sourceClientId, expectedRev) {
    await ensureLoaded();
    if (conflict(expectedRev)) return { conflict: true, rev, updatedAt };
    tasks = Array.isArray(nextTasks) ? nextTasks.slice(-TASK_CAP) : [];
    flowEvents = Array.isArray(nextFlowEvents) ? nextFlowEvents.slice(-FLOW_CAP) : [];
    clientId = typeof sourceClientId === 'string' ? sourceClientId : '';
    updatedAt = Date.now();
    rev += 1;
    scheduleSave();
    broadcast('tasks');
    return { rev, updatedAt };
  }

  function documentText() {
    return JSON.stringify({ rev, updatedAt, layout, canvases, activeCanvas, tasks, flowEvents, canvasTombstones });
  }

  /** Atomic replace: temp write, rotate the previous good file to .bak, rename. */
  async function writeDocument() {
    await fs.mkdir(join(filePath, '..'), { recursive: true });
    const tmp = filePath + '.tmp';
    await fs.writeFile(tmp, documentText(), 'utf8');
    try {
      await fs.rename(filePath, filePath + '.bak');
    } catch {
      /* no previous document yet */
    }
    await fs.rename(tmp, filePath);
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(async () => {
      saveTimer = null;
      try {
        await writeDocument();
        if (saveError) {
          saveError = null;
          broadcast('save-ok');
        }
      } catch (error) {
        saveError = String(error?.message || error);
        broadcast('save-error');
      }
    }, SAVE_DEBOUNCE_MS);
    saveTimer.unref?.();
  }

  /** Teardown must not drop the last debounce window: flush synchronously. */
  function flushSync() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      mkdirSync(join(filePath, '..'), { recursive: true });
      const tmp = filePath + '.tmp';
      writeFileSync(tmp, documentText(), 'utf8');
      try {
        renameSync(filePath, filePath + '.bak');
      } catch {
        /* no previous document yet */
      }
      renameSync(tmp, filePath);
    } catch {
      /* a read-only Host keeps the invariant in memory only */
    }
  }

  function broadcast(kind = 'layout') {
    const payload = 'data: ' + JSON.stringify({ rev, updatedAt, clientId, kind, saveError }) + '\n\n';
    for (const res of [...listeners]) {
      try {
        res.write(payload);
      } catch {
        listeners.delete(res);
      }
    }
  }

  /**
   * Store a whole document section set in one revision. `next` carries the
   * working layout and, optionally, canvases/tasks so a single client save is
   * one write, one revision and one broadcast instead of three.
   */
  async function put(next, sourceClientId, expectedRev) {
    await ensureLoaded();
    if (conflict(expectedRev)) return { conflict: true, rev, updatedAt };
    // Accept both a whole document and a bare layout (legacy direct callers).
    const doc = next && typeof next === 'object' && 'layout' in next ? next : { layout: next };
    layout = doc.layout !== undefined ? doc.layout : layout;
    if (Array.isArray(doc.canvases)) canvases = doc.canvases;
    if (doc.activeCanvas !== undefined) activeCanvas = typeof doc.activeCanvas === 'string' ? doc.activeCanvas : null;
    if (Array.isArray(doc.tasks)) tasks = doc.tasks.slice(-TASK_CAP);
    if (Array.isArray(doc.flowEvents)) flowEvents = doc.flowEvents.slice(-FLOW_CAP);
    if (Array.isArray(doc.canvasTombstones)) canvasTombstones = doc.canvasTombstones.slice(-50);
    clientId = typeof sourceClientId === 'string' ? sourceClientId : '';
    updatedAt = Date.now();
    rev += 1;
    scheduleSave();
    broadcast('layout');
    return { rev, updatedAt };
  }

  return {
    ensureLoaded,
    snapshot,
    canvases: () => canvasList(),
    active: () => activeCanvas,
    tombstones: () => canvasTombstones,
    put,
    putCanvases,
    taskState,
    putTasks,
    subscribe(res) {
      listeners.add(res);
      return () => listeners.delete(res);
    },
    dispose() {
      flushSync();
      for (const res of listeners) {
        try {
          res.end();
        } catch {
          /* ignore */
        }
      }
      listeners.clear();
    },
  };
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const error = new Error('payload too large');
        error.code = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function reject(res, status) {
  const code = status === 403 || status === 503 ? status : 401;
  const body = code === 401 ? 'Unauthorized' : code === 403 ? 'Forbidden' : 'Service Unavailable';
  res.writeHead(code, { 'content-type': 'text/plain' }).end(body);
  return false;
}

/**
 * The workbench panel is only reachable from an authenticated page; fail closed.
 *
 * DSH 0.3.0's WebRoute auth defaults to required, and its webserver hands the
 * admitted Peer to the route handler as the third argument: a request that
 * reaches us with a Peer has already been authenticated and source-checked.
 *
 * DSH 0.2.2 has no WebRoute auth field, so its handler receives no Peer and we
 * authorize ourselves with connection.requestRejection(). 0.3.0 removed that
 * method; when the route auth was relaxed to anonymous (no Peer), fall back to
 * connection.admit() through an inject scope that supplies the sub-service
 * admit() reads (0.2.2 has no connection.authentication, so that scope never
 * activates there and requestRejection stays the active path).
 */
function authorize(ctx, req, res, peer, admitRequest) {
  if (peer !== undefined) return true;

  let connection;
  try {
    connection = ctx.get?.('connection');
  } catch {
    connection = undefined;
  }

  if (typeof connection?.requestRejection === 'function') {
    let rejection;
    try {
      rejection = connection.requestRejection(req);
    } catch {
      rejection = 401;
    }
    if (rejection === undefined) return true;
    return reject(res, rejection);
  }

  if (typeof admitRequest === 'function') {
    let admission;
    try {
      admission = admitRequest(req);
    } catch {
      admission = undefined;
    }
    if (admission && admission.peer !== undefined) return true;
    return reject(res, admission?.rejection);
  }
  return reject(res, 401);
}

function sendJson(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

export function apply(ctx) {
  const server = ctx.webServer;
  if (!server?.register) return;

  const store = createStore();
  const disposers = [];

  /**
   * 0.3.0 exposes connection.admit() but calling it from this plugin's context
   * reads connection:authentication, which needs to be declared in the
   * caller's inject. 0.4.0-rc.1 renamed that associated key from a dot to a
   * colon and keeps a silent normalization for the old spelling. Declare both
   * scopes so 0.2.2/0.3.0 (dot only) and 0.4 (both normalize to the same
   * service) get the admission path; a scope whose key is not provided simply
   * stays dormant and never blocks the plugin.
   */
  let admitRequest;
  let admitScopes = 0;
  const bindAdmission = (scope) => {
    admitScopes += 1;
    admitRequest = (request) => scope.connection.admit(request);
    scope.effect?.(() => () => {
      admitScopes -= 1;
      if (admitScopes <= 0) admitRequest = undefined;
    }, 'inspiration-workbench: connection admission');
  };
  ctx.inject?.(['connection', 'connection.authentication'], bindAdmission);
  ctx.inject?.(['connection', 'connection:authentication'], bindAdmission);

  disposers.push(
    server.register({
      kind: 'prefix',
      path: API_PREFIX,
      handler: (req, res, peer) => {
        if (!authorize(ctx, req, res, peer, admitRequest)) return;
        const url = new URL(req.url || '/', 'http://inspiration-workbench.invalid');
        const route = url.pathname.slice(API_PREFIX.length) || '/';

        if (route === '/layout' || route === '/layout/') {
          if (req.method === 'GET') {
            store
              .ensureLoaded()
              .then(() => {
                const current = store.snapshot();
                sendJson(res, 200, {
                  rev: current.rev,
                  updatedAt: current.updatedAt,
                  layout: current.layout,
                  issue: current.issue,
                  saveError: current.saveError,
                });
              })
              .catch(() => res.writeHead(500).end());
            return;
          }
          if (req.method === 'PUT' || req.method === 'POST') {
            readBody(req, MAX_BODY_BYTES)
              .then(async (text) => {
                const parsed = JSON.parse(text);
                if (!parsed || typeof parsed !== 'object' || !parsed.layout) {
                  res.writeHead(400).end('bad layout');
                  return;
                }
                const result = await store.put(parsed, parsed.clientId, parsed.expectedRev);
                sendJson(res, result.conflict ? 409 : 200, result);
              })
              .catch((error) => res.writeHead(error?.code === 413 ? 413 : 400).end(error?.code === 413 ? 'payload too large' : 'bad request'));
            return;
          }
          res.writeHead(405, { allow: 'GET, PUT' }).end();
          return;
        }

        if (route === '/canvases' || route === '/canvases/') {
          if (req.method === 'GET') {
            store
              .ensureLoaded()
              .then(() => {
                sendJson(res, 200, {
                  canvases: store.canvases(),
                  activeCanvas: store.active(),
                  tombstones: store.tombstones(),
                });
              })
              .catch(() => res.writeHead(500).end());
            return;
          }
          if (req.method === 'PUT' || req.method === 'POST') {
            readBody(req, MAX_BODY_BYTES)
              .then(async (text) => {
                const parsed = JSON.parse(text);
                if (!parsed || !Array.isArray(parsed.canvases)) {
                  res.writeHead(400).end('bad canvases');
                  return;
                }
                const result = await store.putCanvases(parsed.canvases, parsed.activeCanvas, parsed.expectedRev);
                sendJson(res, result.conflict ? 409 : 200, result);
              })
              .catch((error) => res.writeHead(error?.code === 413 ? 413 : 400).end('bad request'));
            return;
          }
          res.writeHead(405, { allow: 'GET, PUT' }).end();
          return;
        }

        if (route === '/tasks' || route === '/tasks/') {
          if (req.method === 'GET') {
            store
              .ensureLoaded()
              .then(() => {
                const current = store.snapshot();
                const state = store.taskState();
                sendJson(res, 200, {
                  rev: current.rev,
                  updatedAt: current.updatedAt,
                  tasks: state.tasks,
                  flowEvents: state.flowEvents,
                });
              })
              .catch(() => res.writeHead(500).end());
            return;
          }
          if (req.method === 'PUT' || req.method === 'POST') {
            readBody(req, MAX_BODY_BYTES)
              .then(async (text) => {
                const parsed = JSON.parse(text);
                if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.flowEvents)) {
                  res.writeHead(400).end('bad tasks');
                  return;
                }
                const result = await store.putTasks(parsed.tasks, parsed.flowEvents, parsed.clientId, parsed.expectedRev);
                sendJson(res, result.conflict ? 409 : 200, result);
              })
              .catch((error) => res.writeHead(error?.code === 413 ? 413 : 400).end('bad request'));
            return;
          }
          res.writeHead(405, { allow: 'GET, PUT' }).end();
          return;
        }

        if (route === '/events' || route === '/events/') {
          if (req.method !== 'GET') {
            res.writeHead(405, { allow: 'GET' }).end();
            return;
          }
          res.writeHead(200, {
            'content-type': 'text/event-stream',
            'cache-control': 'no-store',
            connection: 'keep-alive',
          });
          res.write('retry: 3000\n\n');
          store.ensureLoaded().then(() => {
            res.write('data: ' + JSON.stringify({ rev: store.snapshot().rev, clientId: '', kind: 'hello' }) + '\n\n');
          });
          const unsubscribe = store.subscribe(res);
          const ping = setInterval(() => {
            try {
              res.write(': ping\n\n');
            } catch {
              clearInterval(ping);
            }
          }, 25000);
          ping.unref?.();
          req.on('close', () => {
            clearInterval(ping);
            unsubscribe();
          });
          return;
        }

        res.writeHead(404).end();
      },
    })
  );

  ctx.effect(
    () => () => {
      store.dispose();
      for (const dispose of disposers) {
        try {
          dispose?.();
        } catch {
          /* ignore */
        }
      }
    },
    'inspiration-workbench: host layout store'
  );
}
