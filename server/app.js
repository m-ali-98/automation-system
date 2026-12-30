'use strict';

/**
 * API dispatcher used by the Next.js catch-all route (app/api/[...path]/route.js).
 * Maps URL prefixes to the domain routers and returns a standard Response.
 */

const { initDb } = require('./db');
const { Router } = require('./http/router');
const { ResponseBuilder } = require('./http/response');
const { buildRequest, HttpError } = require('./http/request');

const MOUNTS = [
  ['/api/auth', require('./routes/auth')],
  ['/api/users', require('./routes/users')],
  ['/api/letters', require('./routes/letters')],
  ['/api/workflows', require('./routes/workflow')],
  ['/api/templates', require('./routes/templates')],
  ['/api/numbering', require('./routes/numbering')],
  ['/api/dashboard', require('./routes/dashboard')],
  ['/api/search', require('./routes/search')],
  ['/api/notifications', require('./routes/notifications')],
  ['/api/inbox', require('./routes/inbox')],
  ['/api/tasks', require('./routes/tasks')],
  ['/api/audit', require('./routes/audit')],
  ['/api/archive', require('./routes/archive')],
  ['/api/reports', require('./routes/reports')],
  // Documents router owns /api/letters/:id/attachments, /api/signatures/... and similar.
  // It is mounted last and matches paths under /api itself.
  ['/api', require('./routes/documents')],
];

const health = new Router();
health.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});
MOUNTS.unshift(['/api', health]);

// Schema, seed data and default number sequences are created once per process,
// on the first request. Nothing touches the database at import time, so
// `next build` can load these modules without a writable data directory.
function ensureReady() {
  if (globalThis.__acsInitialized) return;
  initDb();
  require('./repo/numberRepo').initDefaultSequences();
  globalThis.__acsInitialized = true;
}

function jsonError(status, body) {
  return new ResponseBuilder().status(status).json(body).toResponse();
}

function matchesPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

async function routeRequest(req, pathname) {
  for (const [prefix, router] of MOUNTS) {
    if (!matchesPrefix(pathname, prefix)) continue;
    const sub = pathname.slice(prefix.length) || '/';
    const res = new ResponseBuilder();
    const response = await router.handle(req, res, sub);
    if (response) return response;
  }
  return jsonError(404, { error: 'NOT_FOUND', message: 'مسیر یافت نشد.', code: 'NOT_FOUND' });
}

/** Entry point for every HTTP method on /api/*. */
async function dispatch(request) {
  const started = Date.now();
  const pathname = new URL(request.url).pathname;
  let response;
  try {
    ensureReady();
    const req = await buildRequest(request, pathname);
    response = await routeRequest(req, pathname);
  } catch (err) {
    if (err instanceof HttpError) {
      response = jsonError(err.status, err.body);
    } else {
      console.error('Unhandled error:', err);
      response = jsonError(500, {
        error: 'INTERNAL_ERROR',
        message: 'خطای سرور. لطفاً بعداً تلاش کنید.',
        code: 'INTERNAL_ERROR',
      });
    }
  }
  if (response.status >= 400) {
    console.log(`[${new Date().toISOString()}] ${response.status} ${request.method} ${pathname} (${Date.now() - started}ms)`);
  }
  return response;
}

module.exports = { dispatch };
