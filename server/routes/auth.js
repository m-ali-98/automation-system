'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { getDb, initDb } = require('../db');
const userRepo = require('../repo/userRepo');
const { generateAccessToken, generateRefreshToken, buildTokenPayload, parseAuthHeader, decodeToken } = require('../auth');
const config = require('../config');

// Ensure DB is initialized
initDb();
userRepo.initDefaultSequences && userRepo.initDefaultSequences();
// Initialize number sequences
const numberRepo = require('../repo/numberRepo');
numberRepo.initDefaultSequences();

/**
 * POST /api/auth/login
 * Login with username and password.
 * Returns access + refresh tokens.
 */
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({
      error: 'BAD_REQUEST',
      message: 'نام کاربری و رمز عبور الزامی است.',
      code: 'MISSING_CREDENTIALS',
    });
  }

  const user = userRepo.findByUsername(username);
  if (!user) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'نام کاربری یا رمز عبور اشتباه است.',
      code: 'INVALID_CREDENTIALS',
    });
  }

  if (user.status !== 'active') {
    return res.status(403).json({
      error: 'FORBIDDEN',
      message: 'حساب کاربری فعال نیست.',
      code: 'ACCOUNT_INACTIVE',
    });
  }

  const validPassword = bcrypt.compareSync(password, user.password_hash);
  if (!validPassword) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'نام کاربری یا رمز عبور اشتباه است.',
      code: 'INVALID_CREDENTIALS',
    });
  }

  const accessToken = generateAccessToken(buildTokenPayload(user));
  const refreshToken = generateRefreshToken({ id: user.id, username: user.username });

  // Update last login
  getDb().prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        username: user.username,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        phone: user.phone,
        roleId: user.role_id,
        roleName: user.role_id ? require('../repo/userRepo').findRoleById(user.role_id)?.name || '' : '',
        branchId: user.branch_id,
        departmentId: user.department_id,
        departmentName: user.department_id ? require('../repo/userRepo').findDepartmentById(user.department_id)?.name || '' : '',
        branchName: user.branch_id ? require('../repo/userRepo').findBranchById(user.branch_id)?.name || '' : '',
        position: user.position,
        avatarUrl: user.avatar_url,
        status: user.status,
      },
      tokens: {
        accessToken,
        refreshToken,
        accessTokenExpiresIn: config.jwt.accessExpiration,
      },
    },
  });
});

/**
 * POST /api/auth/refresh
 * Exchange a refresh token for a new access token.
 */
router.post('/refresh', (req, res) => {
  const header = req.headers.authorization;
  const token = parseAuthHeader(header);
  if (!token) {
    return res.status(400).json({ error: 'BAD_REQUEST', message: 'تازه‌سازی نیاز به نشانه دارد.', code: 'MISSING_TOKEN' });
  }

  const decoded = decodeToken(token);
  if (!decoded || decoded.aud !== 'refresh') {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'نشانه تازه‌سازی نامعتبر است.', code: 'INVALID_REFRESH_TOKEN' });
  }

  const user = userRepo.findById(decoded.id);
  if (!user || user.status !== 'active') {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'کاربر فعال نیست.', code: 'USER_NOT_ACTIVE' });
  }

  const accessToken = generateAccessToken(buildTokenPayload(user));
  res.json({ success: true, data: { accessToken, accessTokenExpiresIn: config.jwt.accessExpiration } });
});

/**
 * POST /api/auth/logout
 * Client-side token invalidation (backend doesn't store tokens).
 */
router.post('/logout', (req, res) => {
  res.json({ success: true, message: 'خروج موفقیت‌آمیز.' });
});

/**
 * GET /api/auth/me
 * Get current authenticated user info.
 */
router.get('/me', require('../middleware/auth').authenticate, (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'وارد سیستم نشده‌اید.', code: 'NOT_LOGGED_IN' });
  }
  res.json({
    success: true,
    data: {
      user: {
        id: req.user.id,
        username: req.user.username,
        firstName: req.user.first_name,
        lastName: req.user.last_name,
        email: req.user.email,
        phone: req.user.phone,
        roleId: req.user.role_id,
        roleName: req.user.role_id ? require('../repo/userRepo').findRoleById(req.user.role_id)?.name || '' : '',
        branchId: req.user.branch_id,
        departmentId: req.user.department_id,
        departmentName: req.user.department_id ? require('../repo/userRepo').findDepartmentById(req.user.department_id)?.name || '' : '',
        branchName: req.user.branch_id ? require('../repo/userRepo').findBranchById(req.user.branch_id)?.name || '' : '',
        position: req.user.position,
        avatarUrl: req.user.avatar_url,
        status: req.user.status,
        lastLoginAt: req.user.last_login_at,
        permissions: require('../middleware/rbac').getRolePermissions(req.user.role_id),
      },
    },
  });
});

module.exports = router;
