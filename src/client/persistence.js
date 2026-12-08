/**
 * Client half of the Host-backed board layout.
 *
 * The Host exposes `/api/inspiration-workbench/{layout,canvases,tasks,events}`;
 * this module is a thin, failure-tolerant wrapper. Every call resolves to
 * "nothing" when the Host half is absent (older build, plain static server,
 * offline), so callers can keep treating localStorage as the working copy.
 * Pushes report `conflict` (409) and `tooLarge` (413) so callers can merge and
 * retry or surface the failure instead of assuming success.
 */

const BASE = '/api/inspiration-workbench';

async function request(path, init) {
  const response = await fetch(BASE + path, { credentials: 'same-origin', ...init });
  if (!response.ok) {
    const error = new Error('layout ' + response.status);
    error.status = response.status;
    error.body = await response.json().catch(() => null);
    throw error;
  }
  return response;
}

function pushResult(body) {
  return {
    rev: Number(body?.rev) || 0,
    updatedAt: Number(body?.updatedAt) || 0,
    ...(body?.conflict ? { conflict: true } : {}),
  };
}

async function put(path, payload) {
  try {
    const response = await request(path, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return pushResult(await response.json().catch(() => ({})));
  } catch (error) {
    if (error?.status === 409) {
      const body = error.body;
      return { conflict: true, rev: Number(body?.rev) || 0, updatedAt: Number(body?.updatedAt) || 0 };
    }
    if (error?.status === 413) return { tooLarge: true };
    return null;
  }
}

export async function fetchRemoteLayout() {
  try {
    const response = await request('/layout', { method: 'GET' });
    const body = await response.json();
    if (!body || typeof body !== 'object' || !body.layout) return null;
    return {
      rev: Number(body.rev) || 0,
      updatedAt: Number(body.updatedAt) || 0,
      layout: body.layout,
      issue: typeof body.issue === 'string' ? body.issue : null,
      saveError: typeof body.saveError === 'string' ? body.saveError : null,
      legacy: !('issue' in (body || {})),
    };
  } catch {
    return null;
  }
}

/** One revision for the whole document: layout plus canvases/tasks ride along. */
export async function pushRemoteDocument(document, clientId, expectedRev) {
  return put('/layout', { ...document, clientId, expectedRev });
}

export async function pushRemoteLayout(layout, clientId, expectedRev) {
  return put('/layout', { layout, clientId, expectedRev });
}

/**
 * Subscribe to document revisions from other windows.
 * @param listener - called with (rev, clientId, kind); kind is layout/canvases/
 *   tasks/save-error/save-ok/hello. A permanently closed stream (auth loss) is
 *   reopened with backoff so sync never dies silently.
 * @returns unsubscribe function; a no-op when EventSource is unavailable.
 */
export function subscribeRemoteLayout(listener) {
  if (typeof EventSource === 'undefined') return () => {};
  let source = null;
  let closed = false;
  let retryMs = 3000;
  let retryTimer = 0;

  const onMessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload && typeof payload.rev === 'number') {
        retryMs = 3000;
        listener(
          payload.rev,
          typeof payload.clientId === 'string' ? payload.clientId : '',
          typeof payload.kind === 'string' ? payload.kind : 'layout',
          payload
        );
      }
    } catch {
      /* ignore malformed frames */
    }
  };
  const onError = () => {
    if (closed || !source) return;
    if (source.readyState === EventSource.CLOSED) {
      source.close();
      source = null;
      retryTimer = setTimeout(open, retryMs);
      retryMs = Math.min(retryMs * 2, 30000);
    }
  };
  function open() {
    if (closed) return;
    try {
      source = new EventSource(BASE + '/events', { withCredentials: true });
    } catch {
      source = null;
      return;
    }
    source.addEventListener('message', onMessage);
    source.addEventListener('error', onError);
  }
  open();
  return () => {
    closed = true;
    clearTimeout(retryTimer);
    if (source) {
      source.removeEventListener('message', onMessage);
      source.removeEventListener('error', onError);
      source.close();
    }
  };
}

/** Named board snapshots, stored on the Host next to the working layout. */
export async function fetchCanvases() {
  try {
    const response = await request('/canvases', { method: 'GET' });
    const body = await response.json();
    return {
      canvases: Array.isArray(body?.canvases) ? body.canvases : [],
      activeCanvas: typeof body?.activeCanvas === 'string' ? body.activeCanvas : null,
      tombstones: Array.isArray(body?.tombstones) ? body.tombstones : [],
      legacy: !('tombstones' in (body || {})),
    };
  } catch {
    return null;
  }
}

export async function pushCanvases(canvases, activeCanvas, expectedRev) {
  return put('/canvases', { canvases, activeCanvas, expectedRev });
}

/** Task state and transition history, bounded by the Host on every write. */
export async function fetchTaskState() {
  try {
    const response = await request('/tasks', { method: 'GET' });
    const body = await response.json();
    if (!body || !Array.isArray(body.tasks) || !Array.isArray(body.flowEvents)) return null;
    return {
      rev: Number(body.rev) || 0,
      updatedAt: Number(body.updatedAt) || 0,
      tasks: body.tasks,
      flowEvents: body.flowEvents,
    };
  } catch {
    return null;
  }
}

export async function pushTaskState(tasks, flowEvents, clientId, expectedRev) {
  return put('/tasks', { tasks, flowEvents, clientId, expectedRev });
}
