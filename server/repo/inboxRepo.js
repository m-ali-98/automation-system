'use strict';

const { getDb } = require('../db');

const db = () => getDb();

/**
 * Inbox items represent work items assigned to a user:
 * - referrals (referred letters)
 * - tasks
 * - pending approvals (workflow steps assigned to user)
 * - pending signatures
 * - unread notifications
 */
function getInbox(userId, { type, status } = {}) {
  const items = [];

  // ── Referrals ──
  if (!type || type === 'referral') {
    const referrals = listReferralsForUser(userId, status);
    for (const r of referrals) {
      const letter = require('./letterRepo').findById(r.letter_id);
      items.push({
        type: 'referral',
        id: r.id,
        letter,
        referral: r,
        status: r.status,
        title: `ارجاعنامه: ${letter ? letter.subject_fa : ''}`,
        description: r.note || '',
        deadlineAt: r.deadline_at,
        createdAt: r.created_at,
      });
    }
  }

  // ── Tasks ──
  if (!type || type === 'task') {
    const tasks = listTasksForUser(userId, status);
    for (const t of tasks) {
      const letter = require('./letterRepo').findById(t.letter_id);
      items.push({
        type: 'task',
        id: t.id,
        letter,
        task: t,
        status: t.status,
        title: t.title,
        description: t.description || '',
        deadlineAt: t.deadline_at,
        createdAt: t.created_at,
      });
    }
  }

  // ── Pending workflow actions (approvals, reviews, signatures) ──
  if (!type || type === 'workflow') {
    const pendingSteps = listPendingWorkflowStepsForUser(userId);
    for (const s of pendingSteps) {
      const wi = require('./workflowRepo').findInstanceById(s.workflow_instance_id);
      const letter = wi ? require('./letterRepo').findById(wi.letter_id) : null;
      items.push({
        type: 'workflow',
        id: s.id,
        step: s,
        workflowInstance: wi,
        letter,
        status: 'pending',
        title: `${s.step_type === 'approval' ? 'تایید' : s.step_type === 'signature' ? 'امضاء' : 'بازبینی'}: ${letter ? letter.subject_fa : ''}`,
        description: s.step_name,
        deadlineAt: s.deadline_at,
        createdAt: s.created_at,
      });
    }
  }

  // Sort by deadline (overdue first), then by created date
  items.sort((a, b) => {
    const aOverdue = a.deadlineAt && new Date(a.deadlineAt) < new Date() ? 1 : 0;
    const bOverdue = b.deadlineAt && new Date(b.deadlineAt) < new Date() ? 1 : 0;
    if (aOverdue !== bOverdue) return bOverdue - aOverdue;
    if (a.deadlineAt && b.deadlineAt) return new Date(a.deadlineAt) - new Date(b.deadlineAt);
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  return items;
}

function listReferralsForUser(userId, status) {
  let sql = `
    SELECT r.*, u1.first_name || ' ' || u1.last_name AS from_name, u2.first_name || ' ' || u2.last_name AS to_name
    FROM referrals r
    JOIN users u1 ON r.from_user_id = u1.id
    JOIN users u2 ON r.to_user_id = u2.id
    WHERE r.to_user_id = ?
  `;
  const params = [userId];
  if (status) { sql += ' AND r.status = ?'; params.push(status); }
  sql += ' ORDER BY r.created_at DESC';
  return db().prepare(sql).all(...params);
}

function listTasksForUser(userId, status) {
  let sql = `
    SELECT t.*, u1.first_name || ' ' || u1.last_name AS assignee_name, u2.first_name || ' ' || u2.last_name AS creator_name
    FROM tasks t
    JOIN users u1 ON t.assigned_to = u1.id
    JOIN users u2 ON t.assigned_by = u2.id
    WHERE t.assigned_to = ?
  `;
  const params = [userId];
  if (status) { sql += ' AND t.status = ?'; params.push(status); }
  sql += ' ORDER BY t.deadline_at, t.created_at DESC';
  return db().prepare(sql).all(...params);
}

function listPendingWorkflowStepsForUser(userId) {
  // Find workflow step instances assigned to this user (by user id or by role)
  const user = require('./userRepo').findById(userId);
  if (!user) return [];

  const userRoles = [user.role_id];
  // Also include department-role combinations
  // This is a simplified check — in production would use proper role resolution

  return db().prepare(`
    SELECT wsi.*, u1.first_name || ' ' || u1.last_name AS actor_name
    FROM workflow_step_instances wsi
    LEFT JOIN users u1 ON wsi.actor_id = u1.id
    WHERE wsi.status IN ('pending', 'active')
      AND (
        wsi.assigned_to = ?
        OR (wsi.assigned_role = ? AND wsi.status = 'pending')
        OR wsi.assigned_to IS NULL
      )
    ORDER BY wsi.deadline_at ASC, wsi.step_index ASC
  `).all(userId, user.role_id);
}

/**
 * Count unread notifications for a user.
 */
function countUnreadNotifications(userId) {
  const row = db().prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0').get(userId);
  return row ? row.cnt : 0;
}

function listNotifications(userId, { isRead, page = 1, limit = 20 } = {}) {
  let sql = 'SELECT * FROM notifications WHERE user_id = ?';
  const params = [userId];
  if (isRead !== undefined) { sql += ' AND is_read = ?'; params.push(isRead ? 1 : 0); }
  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  const offset = (page - 1) * limit;
  const rows = db().prepare(sql).all(...params, limit, offset);

  const totalRow = db().prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ?').get(userId);
  const total = totalRow ? totalRow.cnt : 0;

  return { items: rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

function markNotificationRead(notificationId, userId) {
  db().prepare(
    'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?'
  ).run(notificationId, userId);
}

function markAllNotificationsRead(userId) {
  db().prepare(
    'UPDATE notifications SET is_read = 1 WHERE user_id = ?'
  ).run(userId);
}

function createNotification(data) {
  const id = require('uuid').v4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, entity_type, entity_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id, data.userId, data.type, data.title, data.message,
    data.entityType || null, data.entityId || null, now,
  );
  return { id, ...data, createdAt: now };
}

module.exports = {
  getInbox,
  listReferralsForUser,
  listTasksForUser,
  listPendingWorkflowStepsForUser,
  countUnreadNotifications,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  createNotification,
};
