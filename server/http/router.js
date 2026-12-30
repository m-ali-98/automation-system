'use strict';

/**
 * Minimal router for Next.js route handlers.
 *
 * Handlers use the (req, res, next) shape so the domain route modules stay
 * readable. Each route is a list of handlers that run in order:
 *   - a handler that sends a response (res.json / res.send / res.sendFile) stops the chain;
 *   - next() continues to the next handler in the same route;
 *   - next('route') skips to the next route in the table.
 */

const SKIP_ROUTE = Symbol('skip-route');

function compilePath(pattern) {
  const keys = [];
  if (pattern === '/' || pattern === '') {
    return { regex: /^\/?$/, keys };
  }
  const source = pattern
    .replace(/\/+$/, '')
    .split('/')
    .map(seg => {
      if (seg.startsWith(':')) {
        keys.push(seg.slice(1));
        return '([^/]+)';
      }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp(`^${source}/?$`), keys };
}

class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handlers) {
    const { regex, keys } = compilePath(pattern);
    this.routes.push({ method, pattern, regex, keys, handlers });
    return this;
  }

  get(pattern, ...handlers) { return this.add('GET', pattern, handlers); }
  post(pattern, ...handlers) { return this.add('POST', pattern, handlers); }
  put(pattern, ...handlers) { return this.add('PUT', pattern, handlers); }
  patch(pattern, ...handlers) { return this.add('PATCH', pattern, handlers); }
  delete(pattern, ...handlers) { return this.add('DELETE', pattern, handlers); }

  /**
   * Try to handle a request whose path has already been reduced to the router's
   * own prefix. Returns a Response, or null when no route matched.
   */
  async handle(req, res, subPath) {
    for (const route of this.routes) {
      if (route.method !== req.method) continue;
      const m = route.regex.exec(subPath);
      if (!m) continue;
      req.params = {};
      route.keys.forEach((k, i) => { req.params[k] = decodeURIComponent(m[i + 1]); });

      const outcome = await runHandlers(route.handlers, req, res);
      if (outcome === SKIP_ROUTE) continue;
      return res.toResponse();
    }
    return null;
  }
}

async function runHandlers(handlers, req, res) {
  for (const handler of handlers) {
    let action = 'next';
    const next = (arg) => { action = arg === 'route' ? 'route' : 'next'; };
    await handler(req, res, next);
    if (res.finished) return 'done';
    if (action === 'route') return SKIP_ROUTE;
    if (action !== 'next') return 'done';
  }
  // Chain ended without a response: treat as an internal error.
  if (!res.finished) res.status(500).json({ error: 'INTERNAL_ERROR', message: 'پاسخی تولید نشد.', code: 'NO_RESPONSE' });
  return 'done';
}

module.exports = { Router, SKIP_ROUTE };
