'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Express-style response builder that produces a standard Web Response.
 * Handlers call res.status(...).json(...) or res.sendFile(...); the router returns
 * the built Response once the chain finishes.
 */
class ResponseBuilder {
  constructor() {
    this.statusCode = 200;
    this.headers = new Headers();
    this.body = null;
    this.finished = false;
  }

  status(code) { this.statusCode = code; return this; }

  setHeader(name, value) { this.headers.set(name, String(value)); return this; }

  set(name, value) { return this.setHeader(name, value); }

  json(data) {
    if (!this.headers.has('Content-Type')) this.headers.set('Content-Type', 'application/json; charset=utf-8');
    this.body = JSON.stringify(data);
    this.finished = true;
    return this;
  }

  send(data) {
    if (typeof data === 'object' && data !== null && !(data instanceof Uint8Array)) return this.json(data);
    if (!this.headers.has('Content-Type')) this.headers.set('Content-Type', 'text/plain; charset=utf-8');
    this.body = data;
    this.finished = true;
    return this;
  }

  /** Stream a file from disk. Options: { headers } merged into the response. */
  sendFile(filePath, opts = {}) {
    const abs = path.resolve(filePath);
    if (opts.headers) for (const [k, v] of Object.entries(opts.headers)) this.headers.set(k, String(v));
    if (!fs.existsSync(abs)) return this.status(404).json({ error: 'NOT_FOUND', message: 'فایل یافت نشد.', code: 'FILE_NOT_FOUND' });
    this.body = fs.readFileSync(abs);
    if (!this.headers.has('Content-Type')) this.headers.set('Content-Type', 'application/octet-stream');
    this.finished = true;
    return this;
  }

  toResponse() {
    const body = this.body === null || this.body === undefined ? null : this.body;
    return new Response(body, { status: this.statusCode, headers: this.headers });
  }
}

module.exports = { ResponseBuilder };
