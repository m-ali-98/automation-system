'use strict';

const jwt = require('jsonwebtoken');
const config = require('./config');

function generateAccessToken(payload) {
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.accessExpiration,
    issuer: 'automation-system',
    subject: payload.sub || payload.id,
  });
}

function generateRefreshToken(payload) {
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.refreshExpiration,
    issuer: 'automation-system',
    subject: payload.sub || payload.id,
    audience: 'refresh',
  });
}

function verifyToken(token) {
  return jwt.verify(token, config.jwt.secret, {
    issuer: 'automation-system',
  });
}

function parseAuthHeader(header) {
  if (!header) return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}

/**
 * Build the JWT payload from a user row.
 * Only include safe fields — never the password hash.
 */
function buildTokenPayload(user) {
  return {
    id: user.id,
    username: user.username,
    roleId: user.role_id,
   branchId: user.branch_id,
    departmentId: user.department_id,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    status: user.status,
  };
}

/**
 * Decode a token without verifying (for refresh token introspection).
 * Used to extract user id before re-verifying against DB.
 */
function decodeToken(token) {
  try {
    return jwt.decode(token);
  } catch {
    return null;
  }
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
  parseAuthHeader,
  buildTokenPayload,
  decodeToken,
};
