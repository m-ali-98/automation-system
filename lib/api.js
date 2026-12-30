// Browser API client. The access token is kept in localStorage and sent as
// Authorization: Bearer (with X-Access-Token as a fallback for proxies).

const API = '/api';
const TOKEN_KEY = 'acs.token';
const AUTH_FAIL_CODES = ['MISSING_TOKEN', 'INVALID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND'];
export const SESSION_ENDED_EVENT = 'acs:session-ended';

let memoryToken = null;

export function getToken() {
  if (memoryToken) return memoryToken;
  try { return localStorage.getItem(TOKEN_KEY); } catch (_) { return null; }
}
export function setToken(token) {
  memoryToken = token;
  try { localStorage.setItem(TOKEN_KEY, token); } catch (_) { /* memory copy is enough */ }
}
export function clearToken() {
  memoryToken = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch (_) { /* ignore */ }
}

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function headers(extra = {}) {
  const h = { Accept: 'application/json', ...extra };
  const token = getToken();
  if (token) {
    h.Authorization = `Bearer ${token}`;
    h['X-Access-Token'] = token;
  }
  return h;
}

async function send(method, path, body) {
  const init = { method, headers: headers() };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  return fetch(API + path, init);
}

/** JSON request. Returns the response `data` payload. Throws ApiError with the server message on failure. */
export async function api(method, path, body) {
  const res = await send(method, path, body);
  let json = {};
  try { json = await res.json(); } catch (_) { json = {}; }
  if (!res.ok || json.success === false) {
    const err = new ApiError(json.message || 'خطا در انجام عملیات', json.code || json.error, res.status);
    if (res.status === 401 && path !== '/auth/login' && AUTH_FAIL_CODES.includes(err.code)) {
      clearToken();
      window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT, { detail: err.message }));
    }
    throw err;
  }
  return json.data !== undefined ? json.data : json;
}

/** Downloads a binary/text endpoint with auth and saves it under filename. */
export async function download(path, filename) {
  const res = await fetch(API + path, { headers: headers() });
  if (!res.ok) {
    let msg = 'دریافت فایل انجام نشد.';
    try { msg = (await res.json()).message || msg; } catch (_) { /* keep default */ }
    throw new ApiError(msg, 'DOWNLOAD_FAILED', res.status);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/** Returns an object URL for an authenticated image (for example a signature). */
export async function imageUrl(path) {
  const res = await fetch(API + path, { headers: headers() });
  if (!res.ok) return null;
  return URL.createObjectURL(await res.blob());
}

/** Lists are returned as {items} or {rows} or a bare array; normalise them. */
export function items(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.items || data.rows || [];
}
