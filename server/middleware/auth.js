'use strict';

const { parseAuthHeader, verifyToken, buildTokenPayload } = require('../auth');
const { getDb } = require('../db');

/**
 * Authentication middleware.
 * Attaches req.user (the authenticated user row) or req.tokenPayload (lightweight).
 * If authentication fails, responds 401 and does not call next().
 */
function authenticate(req, res, next) {
  // Accept the standard Bearer header, plus X-Access-Token as a fallback for
  // proxies that strip the Authorization header.
  const token = parseAuthHeader(req.headers.authorization) || req.headers['x-access-token'] || null;

  if (!token) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'لطفاً وارد سیستم شوید',
      code: 'MISSING_TOKEN',
    });
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.',
        code: 'TOKEN_EXPIRED',
      });
    }
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'نشانه احراز هویت نامعتبر است.',
      code: 'INVALID_TOKEN',
    });
  }

  // Look up user in DB.
  const database = getDb();
  const user = database.prepare(
    'SELECT id, username, first_name, last_name, email, phone, status, role_id, branch_id, department_id, position, avatar_url, last_login_at, created_at FROM users WHERE id = ? AND status = ?'
  ).get(payload.id, 'active');

  if (!user) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'کاربری با این مشخصات فعال نیست.',
      code: 'USER_NOT_FOUND',
    });
  }

  // Update last login
  database.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);

  req.user = user;
  req.tokenPayload = payload;
  req.token = token;

  next();
}

/**
 * Optional authentication — sets req.user if token present, never fails.
 */
function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  const token = parseAuthHeader(header);
  if (!token) return next();

  try {
    const payload = verifyToken(token);
    const database = getDb();
    const user = database.prepare(
      'SELECT id, username, first_name, last_name, email, status, role_id, branch_id, department_id, position, avatar_url FROM users WHERE id = ? AND status = ?'
    ).get(payload.id, 'active');
    if (user) req.user = user;
  } catch { /* ignore */ }
  next();
}

module.exports = { authenticate, optionalAuth };
