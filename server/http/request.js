'use strict';

/**
 * Builds the plain request object handlers receive from a Web Request.
 * Body size is capped at MAX_BODY_BYTES (16 MB, the limit the API has always used).
 */

const MAX_BODY_BYTES = 16 * 1024 * 1024;

class HttpError extends Error {
  constructor(status, body) {
    super(body.message || body.error);
    this.status = status;
    this.body = body;
  }
}

async function parseBody(request) {
  const type = (request.headers.get('content-type') || '').toLowerCase();
  if (request.method === 'GET' || request.method === 'HEAD') return {};

  const declared = parseInt(request.headers.get('content-length') || '0', 10);
  if (declared > MAX_BODY_BYTES) {
    throw new HttpError(413, { error: 'PAYLOAD_TOO_LARGE', message: 'حجم درخواست بیش از حد مجاز است.', code: 'PAYLOAD_TOO_LARGE' });
  }

  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    throw new HttpError(413, { error: 'PAYLOAD_TOO_LARGE', message: 'حجم درخواست بیش از حد مجاز است.', code: 'PAYLOAD_TOO_LARGE' });
  }
  if (!text) return {};

  if (type.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch (_) {
      throw new HttpError(400, { error: 'BAD_REQUEST', message: 'بدنه درخواست JSON معتبر نیست.', code: 'INVALID_JSON' });
    }
  }
  if (type.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  return {};
}

function parseQuery(searchParams) {
  const out = {};
  for (const key of new Set(searchParams.keys())) {
    const values = searchParams.getAll(key);
    out[key] = values.length > 1 ? values : values[0];
  }
  return out;
}

async function buildRequest(request, subPath) {
  const url = new URL(request.url);
  const headers = {};
  request.headers.forEach((value, key) => { headers[key] = value; });
  const forwarded = (headers['x-forwarded-for'] || '').split(',')[0].trim();
  return {
    method: request.method,
    path: subPath,
    originalUrl: url.pathname + url.search,
    headers,
    query: parseQuery(url.searchParams),
    body: await parseBody(request),
    ip: forwarded || headers['x-real-ip'] || '127.0.0.1',
    params: {},
    user: undefined,
    tokenPayload: undefined,
  };
}

module.exports = { buildRequest, HttpError, MAX_BODY_BYTES };
