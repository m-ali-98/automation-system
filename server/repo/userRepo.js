'use strict';

const { getDb } = require('../db');
const { v4: uuidv4 } = require('uuid');

const db = () => getDb();

// ─── Users ────────────────────────────────────────────────────────────

function findById(id) {
  return db().prepare(
    'SELECT id, username, first_name, last_name, email, phone, national_id, status, role_id, branch_id, department_id, position, hire_date, avatar_url, last_login_at, created_at, updated_at, deactivated_at FROM users WHERE id = ?'
  ).get(id);
}

function findByUsername(username) {
  return db().prepare(
    'SELECT id, username, first_name, last_name, email, phone, national_id, status, role_id, branch_id, department_id, position, hire_date, avatar_url, last_login_at, created_at, updated_at, deactivated_at, password_hash FROM users WHERE username = ?'
  ).get(username);
}

function findAll({ roleId, status, departmentId, branchId, search } = {}) {
  let sql = `
    SELECT id, username, first_name, last_name, email, phone, national_id, status, role_id, branch_id, department_id, position, hire_date, avatar_url, last_login_at, created_at, updated_at, deactivated_at
    FROM users WHERE 1=1
  `;
  const params = [];
  if (roleId) { sql += ' AND role_id = ?'; params.push(roleId); }
  if (status) { sql += ' AND status = ?'; params.push(status); }
  if (departmentId) { sql += ' AND department_id = ?'; params.push(departmentId); }
  if (branchId) { sql += ' AND branch_id = ?'; params.push(branchId); }
  if (search) {
    sql += ' AND (first_name LIKE ? OR last_name LIKE ? OR username LIKE ? OR email LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }
  sql += ' ORDER BY last_name, first_name';
  return db().prepare(sql).all(...params);
}

function create(userData, password) {
  const id = uuidv4();
  const now = new Date().toISOString();
  const bcrypt = require('bcryptjs');
  const passwordHash = bcrypt.hashSync(password, require('../config').bcrypt.rounds);

  db().prepare(`
    INSERT INTO users (id, username, password_hash, first_name, last_name, email, phone, national_id, status, role_id, branch_id, department_id, position, hire_date, avatar_url, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userData.username,
    passwordHash,
    userData.firstName || '',
    userData.lastName || '',
    userData.email || null,
    userData.phone || null,
    userData.nationalId || null,
    userData.status || 'active',
    userData.roleId || null,
    userData.branchId || null,
    userData.departmentId || null,
    userData.position || null,
    userData.hireDate || null,
    userData.avatarUrl || null,
    now,
    now,
  );
  return findById(id);
}

function update(id, data) {
  const current = findById(id);
  if (!current) return null;

  const sets = [];
  const params = [];
  const fields = [
    'username', 'first_name', 'last_name', 'email', 'phone',
    'national_id', 'status', 'role_id', 'branch_id', 'department_id',
    'position', 'hire_date', 'avatar_url',
  ];
  for (const f of fields) {
    if (data[f] !== undefined && data[f] !== current[f]) {
      sets.push(`${f} = ?`);
      params.push(data[f]);
    }
  }
  if (sets.length === 0) return current;

  sets.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(id);

  db().prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findById(id);
}

function deactivate(id, reason) {
  const now = new Date().toISOString();
  db().prepare(
    'UPDATE users SET status = ?, deactivated_at = ?, updated_at = ? WHERE id = ?'
  ).run('inactive', now, now, id);
  return findById(id);
}

// ─── Roles ────────────────────────────────────────────────────────────

function findRoleById(id) {
  const row = db().prepare('SELECT * FROM roles WHERE id = ?').get(id);
  if (!row) return null;
  return {
    ...row,
    permissions: JSON.parse(row.permissions || '[]'),
  };
}

function findAllRoles() {
  const rows = db().prepare('SELECT * FROM roles ORDER BY name').all();
  return rows.map(r => ({
    ...r,
    permissions: JSON.parse(r.permissions || '[]'),
  }));
}

function createRole(data) {
  const id = uuidv4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO roles (id, name, display_name, description, is_system, permissions, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, data.name, data.displayName, data.description || null,
    data.isSystem ? 1 : 0,
    JSON.stringify(data.permissions || []),
    now, now,
  );
  return findRoleById(id);
}

function updateRole(id, data) {
  const sets = [];
  const params = [];
  if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name); }
  if (data.displayName !== undefined) { sets.push('display_name = ?'); params.push(data.displayName); }
  if (data.description !== undefined) { sets.push('description = ?'); params.push(data.description); }
  if (data.permissions !== undefined) { sets.push('permissions = ?'); params.push(JSON.stringify(data.permissions)); }
  if (sets.length === 0) return findRoleById(id);
  sets.push('updated_at = ?'); params.push(new Date().toISOString());
  params.push(id);
  db().prepare(`UPDATE roles SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findRoleById(id);
}

// ─── Organization ─────────────────────────────────────────────────────

function findBranches() {
  return db().prepare('SELECT * FROM branches ORDER BY name').all();
}

function findBranchById(id) {
  return db().prepare('SELECT * FROM branches WHERE id = ?').get(id);
}

function findDepartments({ branchId, parentId } = {}) {
  let sql = 'SELECT * FROM departments WHERE 1=1';
  const p = [];
  if (branchId) { sql += ' AND branch_id = ?'; p.push(branchId); }
  if (parentId !== undefined) { sql += ' AND parent_id IS ?'; p.push(parentId); }
  sql += ' ORDER BY name';
  return db().prepare(sql).all(...p);
}

function findDepartmentById(id) {
  return db().prepare('SELECT * FROM departments WHERE id = ?').get(id);
}

// ─── Types & Statuses ─────────────────────────────────────────────────

function findCorrespondenceTypes() {
  return db().prepare('SELECT * FROM correspondence_types WHERE is_active = 1 ORDER BY code').all();
}

function findStatusDefinitions() {
  return db().prepare('SELECT * FROM status_definitions ORDER BY display_order').all();
}

module.exports = {
  findById,
  findByUsername,
  findAll,
  create,
  update,
  deactivate,
  findRoleById,
  findAllRoles,
  createRole,
  updateRole,
  findBranches,
  findBranchById,
  findDepartments,
  findDepartmentById,
  findCorrespondenceTypes,
  findStatusDefinitions,
};
