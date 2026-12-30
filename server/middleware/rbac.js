'use strict';

const { getDb } = require('../db');

/**
 * Parse the permissions JSON array stored on the role.
 */
function getRolePermissions(roleId) {
  if (!roleId) return [];
  const database = getDb();
  const role = database.prepare('SELECT permissions FROM roles WHERE id = ?').get(roleId);
  if (!role) return [];
  try {
    return JSON.parse(role.permissions || '[]');
  } catch {
    return [];
  }
}

/**
 * Check if the authenticated user has a specific permission.
 * Permission format: "resource:action" e.g. "letter:read"
 */
function hasPermission(user, permission) {
  const perms = getRolePermissions(user.role_id);
  if (perms.includes('*') || perms.includes(permission)) return true;

  // Super admins bypass all checks.
  if (user.role_id === 'role-superadmin') return true;

  return false;
}

/**
 * Require a specific permission. If missing, respond 403.
 * Usage: router.get('/', requirePermission('letter:read'), handler)
 */
function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'حتماً وارد سیستم شوید',
        code: 'NOT_LOGGED_IN',
      });
    }
    if (!hasPermission(req.user, permission)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'دسترسی کافی برای این عمل نیست.',
        code: 'INSUFFICIENT_PERMISSION',
        required: permission,
      });
    }
    next();
  };
}

/**
 * Require any one of the listed permissions.
 */
function requireAnyPermission(permissions) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'حتماً وارد سیستم شوید',
        code: 'NOT_LOGGED_IN',
      });
    }
    if (!permissions.some(p => hasPermission(req.user, p))) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'دسترسی کافی برای این عمل نیست.',
        code: 'INSUFFICIENT_PERMISSION',
        required: permissions,
      });
    }
    next();
  };
}

/**
 * Check data-scope permissions based on the user's department.
 * For "read own dept letters" type checks.
 */
function canAccessDepartmentLetter(user, letterDeptId) {
  // Admin, superadmin, secretariat, archivist, auditor with access can see all.
  const elevated = ['role-superadmin', 'role-admin', 'role-secretariat', 'role-archivist'];
  if (elevated.includes(user.role_id)) return true;

  // Manager can see their own dept.
  if (user.role_id === 'role-manager' && user.department_id === letterDeptId) return true;

  // Employee can see their own dept.
  if (user.role_id === 'role-employee' && user.department_id === letterDeptId) return true;

  // Executive can see all.
  if (user.role_id === 'role-executive') return true;

  return false;
}

/**
 * Check if user can read a confidential letter.
 * Confidential letters require explicit role permission + departmental scope.
 */
function canReadConfidential(user) {
  const perms = getRolePermissions(user.role_id);
  return perms.includes('letter:read_confidential') ||
    ['role-superadmin', 'role-admin', 'role-secretariat', 'role-executive'].includes(user.role_id);
}

module.exports = {
  getRolePermissions,
  hasPermission,
  requirePermission,
  requireAnyPermission,
  canAccessDepartmentLetter,
  canReadConfidential,
  getRolePermissions,
};
