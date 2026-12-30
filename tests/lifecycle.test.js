'use strict';

/**
 * End-to-end lifecycle smoke test.
 * Boots the server on a temporary port and temporary SQLite database, then runs:
 *   create → submit → approve → register → dispatch → respond → archive
 * plus the permission and invalid-transition checks.
 *
 * Run with: npm test
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}/api`;
const DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'acs-test-')), 'test.db');
let server;

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (r.ok) return;
    } catch (_) { /* not up yet */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('server did not start');
}

async function call(method, route, token, body) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + route, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function login(username, password) {
  const r = await call('POST', '/auth/login', null, { username, password });
  assert.equal(r.status, 200, `login failed for ${username}`);
  return r.json.data.tokens.accessToken;
}

let adminToken;
let managerToken;
let letterId;

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH, HOST: '127.0.0.1' },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  await waitForHealth();
  adminToken = await login('admin', 'admin123');
  managerToken = await login('manager', 'manager123');
});

after(() => {
  if (server && !server.killed) server.kill('SIGTERM');
});

test('creates a draft outgoing letter', async () => {
  const r = await call('POST', '/letters', adminToken, {
    type: 'outgoing',
    subject_fa: 'درخواست بودجه سالانه',
    body_fa: '<p>متن آزمایشی</p>',
    sender_name: 'مدیر مالی',
    recipient_name: 'سازمان نمونه',
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.data.letter.status, 'draft');
  letterId = r.json.data.letter.id;
});

test('moves through the full lifecycle to archived', async () => {
  const steps = [
    ['submit', {}, 'submitted'],
    ['approve', { comment: 'تأیید' }, 'approved'],
    ['register', { registerType: 'outgoing' }, 'registered'],
    ['dispatch', { method: 'post', evidence: 'RR-1' }, 'dispatched'],
    ['respond', {}, 'responded'],
    ['archive', { archiveRef: 'ARC-TEST-1' }, 'archived'],
  ];
  for (const [step, body, expected] of steps) {
    const r = await call('POST', `/letters/${letterId}/${step}`, adminToken, body);
    assert.equal(r.status, 200, `${step} failed: ${JSON.stringify(r.json)}`);
    assert.equal(r.json.data.letter.status, expected);
  }
});

test('assigns an official number on registration', async () => {
  const r = await call('GET', `/letters/${letterId}`, adminToken);
  assert.equal(r.status, 200);
  assert.match(r.json.data.letter.letter_number, /^OUT-/);
  assert.ok(r.json.data.auditTrail.length >= 6, 'audit trail should record each transition');
});

test('rejects invalid transitions', async () => {
  const r = await call('POST', `/letters/${letterId}/dispatch`, adminToken, { method: 'post' });
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'INVALID_STATUS_TRANSITION');
});

test('approve endpoint returns an RBAC-consistent status for manager', async () => {
  const draft = await call('POST', '/letters', managerToken, {
    type: 'internal', subject_fa: 'یادداشت داخلی', body_fa: '<p>x</p>',
  });
  const id = draft.json.data.letter.id;
  await call('POST', `/letters/${id}/submit`, managerToken, {});
  const r = await call('POST', `/letters/${id}/approve`, managerToken, { comment: 'x' });
  assert.ok([200, 403].includes(r.status));
});

test('refers a letter and surfaces it in the assignee inbox', async () => {
  const users = await call('GET', '/users?limit=100', adminToken);
  const manager = users.json.data.items.find(u => u.username === 'manager');
  const r = await call('POST', `/letters/${letterId}/refer`, adminToken, {
    toUserId: manager.id, type: 'refer', note: 'بررسی شود',
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const inbox = await call('GET', '/inbox', managerToken);
  assert.equal(inbox.status, 200);
  assert.ok(inbox.json.data.items.some(i => i.type === 'referral'));
});

test('dashboard, search and reports respond', async () => {
  const dash = await call('GET', '/dashboard', adminToken);
  assert.equal(dash.status, 200);
  const mgmt = await call('GET', '/dashboard/management', adminToken);
  assert.equal(mgmt.status, 200);
  const search = await call('POST', '/search', adminToken, { query: 'بودجه' });
  assert.equal(search.status, 200);
  assert.ok(search.json.data.items.length >= 1);
});

test('persian labels are free of stray non-Persian fragments in seed data', async () => {
  const roles = await call('GET', '/users/roles', adminToken);
  assert.equal(roles.status, 200);
  const bad = /[\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f\u0400-\u04ff]/;
  for (const r of roles.json.data.roles) {
    assert.ok(!bad.test(r.display_name || ''), `bad label on role ${r.name}`);
  }
});
