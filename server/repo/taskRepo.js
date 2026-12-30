'use strict';

const { getDb } = require('../db');
const { v4: uuidv4 } = require('uuid');

const db = () => getDb();

function findById(id) {
  return db().prepare(`
    SELECT t.*, u1.first_name || ' ' || u1.last_name AS assignee_name, u2.first_name || ' ' || u2.last_name AS creator_name
    FROM tasks t
    JOIN users u1 ON t.assigned_to = u1.id
    JOIN users u2 ON t.assigned_by = u2.id
    WHERE t.id = ?
  `).get(id);
}

function list({ assignedTo, status, type, letterId, page = 1, limit = 50 } = {}) {
  let sql = `
    SELECT t.*, u1.first_name || ' ' || u1.last_name AS assignee_name, u2.first_name || ' ' || u2.last_name AS creator_name
    FROM tasks t
    JOIN users u1 ON t.assigned_to = u1.id
    JOIN users u2 ON t.assigned_by = u2.id
    WHERE 1=1
  `;
  const params = [];
  if (assignedTo) { sql += ' AND t.assigned_to = ?'; params.push(assignedTo); }
  if (status) { sql += ' AND t.status = ?'; params.push(status); }
  if (type) { sql += ' AND t.type = ?'; params.push(type); }
  if (letterId) { sql += ' AND t.letter_id = ?'; params.push(letterId); }
  sql += ' ORDER BY t.deadline_at, t.created_at DESC';
  const offset = (page - 1) * limit;
  const countSql = sql.replace(/ORDER BY.*$/, '').replace(/SELECT .* FROM/, 'SELECT COUNT(*) AS cnt FROM');
  const totalRow = db().prepare(countSql).get(...params);
  const total = totalRow ? totalRow.cnt : 0;
  const rows = db().prepare(sql + ' LIMIT ? OFFSET ?').all(...params, limit, offset);
  return { items: rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

function create(data) {
  const id = data.id || uuidv4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO tasks (id, letter_id, assigned_to, assigned_by, type, title, description, status, priority, deadline_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, data.letterId, data.assignedTo, data.assignedBy, data.type || 'action',
    data.title, data.description || null, 'pending', data.priority || 'normal',
    data.deadlineAt || null, now,
  );
  return findById(id);
}

function updateStatus(id, status, userId, note) {
  const now = new Date().toISOString();
  const sets = ['status = ?'];
  const params = [status];
  if (status === 'completed') {
    sets.push('completed_at = ?');
    sets.push('completed_by = ?');
    sets.push('completed_note = ?');
    params.push(now, userId, note || null);
  }
  if (status === 'cancelled' || status === 'overdue') {
    sets.push('completed_at = ?');
    params.push(now);
  }
  params.push(id);
  db().prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findById(id);
}

function completeTask(id, userId, note) {
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE tasks
    SET status = 'completed',
        completed_at = ?,
        completed_by = ?,
        completed_note = ?
    WHERE id = ?
  `).run(now, userId, note || null, id);
  return findById(id);
}

function cancelTask(id, userId, reason) {
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE tasks
    SET status = 'cancelled',
        completed_at = ?,
        completed_note = ?
    WHERE id = ?
  `).run(now, reason || null, id);
  return findById(id);
}

function markOverdue(id) {
  db().prepare(
    "UPDATE tasks SET status = 'overdue' WHERE id = ? AND status IN ('pending', 'in_progress')"
  ).run(id);
}

module.exports = {
  findById,
  list,
  create,
  updateStatus,
  completeTask,
  cancelTask,
  markOverdue,
};
