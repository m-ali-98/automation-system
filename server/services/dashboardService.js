'use strict';

const letterRepo = require('../repo/letterRepo');
const workflowRepo = require('../repo/workflowRepo');
const inboxRepo = require('../repo/inboxRepo');
const taskRepo = require('../repo/taskRepo');
const numberRepo = require('../repo/numberRepo');
const { getDb } = require('../db');

/**
 * Build dashboard data for a user based on their role.
 */
function getDashboard(userId, userRoleId, userDepartmentId, userBranchId) {
  const now = new Date().toISOString();
  const db = require('../db').getDb();

  // Base queries with permission scoping
  const isElevated = ['role-superadmin', 'role-admin', 'role-secretariat', 'role-archivist'].includes(userRoleId);

  // ── Counts ──
  const counts = {};

  // Unread notifications
  counts.unreadNotifications = inboxRepo.countUnreadNotifications(userId);

  // Pending approvals (workflow steps)
  if (userRoleId === 'role-manager' || userRoleId === 'role-executive' || userRoleId === 'role-secretariat' || userRoleId === 'role-admin' || userRoleId === 'role-superadmin') {
    const steps = db.prepare(`
      SELECT COUNT(*) AS cnt FROM workflow_step_instances wsi
      WHERE wsi.status IN ('pending', 'active')
        AND (wsi.assigned_to = ? OR wsi.assigned_role = ?)
    `).get(userId, userRoleId);
    counts.pendingApprovals = steps ? steps.cnt : 0;
  } else {
    counts.pendingApprovals = 0;
  }

  // Pending signatures
  if (['role-executive', 'role-manager', 'role-secretariat', 'role-admin', 'role-superadmin'].includes(userRoleId)) {
    const sigSteps = db.prepare(`
      SELECT COUNT(*) AS cnt FROM workflow_step_instances wsi
      JOIN workflow_instances wi ON wsi.workflow_instance_id = wi.id
      JOIN workflow_definitions wd ON wi.workflow_def_id = wd.id
      WHERE wsi.status IN ('pending', 'active')
        AND wsi.assigned_to = ?
        AND wsi.step_type = 'signature'
    `).get(userId);
    counts.pendingSignatures = sigSteps ? sigSteps.cnt : 0;
  } else {
    counts.pendingSignatures = 0;
  }

  // Overdue tasks
  const overdueTasks = db.prepare(`
    SELECT COUNT(*) AS cnt FROM tasks
    WHERE assigned_to = ? AND status IN ('pending', 'in_progress')
      AND deadline_at < datetime('now')
  `).get(userId);
  counts.overdueTasks = overdueTasks ? overdueTasks.cnt : 0;

  // Pending tasks
  const pendingTasks = db.prepare(`
    SELECT COUNT(*) AS cnt FROM tasks
    WHERE assigned_to = ? AND status IN ('pending', 'in_progress')
  `).get(userId);
  counts.pendingTasks = pendingTasks ? pendingTasks.cnt : 0;

  // Letters created by user (drafts)
  const myDrafts = db.prepare(`
    SELECT COUNT(*) AS cnt FROM letters
    WHERE created_by = ? AND status = 'draft'
  `).get(userId);
  counts.myDrafts = myDrafts ? myDrafts.cnt : 0;

  // Letters awaiting response
  const awaitingResponse = db.prepare(`
    SELECT COUNT(*) AS cnt FROM letters
    WHERE reply_to_letter_id IS NOT NULL AND status = 'dispatched'
  `).get();
  counts.awaitingResponse = awaitingResponse ? awaitingResponse.cnt : 0;

  // ── Recent Letters ──
  let recentSql = `
    SELECT l.*, u.first_name || ' ' || u.last_name AS creator_name
    FROM letters l
    JOIN users u ON l.created_by = u.id
    WHERE 1=1
  `;
  const recentParams = [];
  if (!isElevated) {
    recentSql += ' AND (l.created_by = ? OR l.accountable_user_id = ? OR l.sender_department_id = (SELECT department_id FROM users WHERE id = ?))';
    recentParams.push(userId, userId, userId);
  }
  recentSql += ' ORDER BY l.created_at DESC LIMIT 10';
  const recentLetters = db.prepare(recentSql).all(...recentParams);

  // ── My Inbox Items ──
  const inboxItems = inboxRepo.getInbox(userId, { status: 'pending' });

  // ── Role-specific stats ──
  const roleStats = {};

  if (userRoleId === 'role-secretariat') {
    // Today's incoming registrations
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayStr = todayStart.toISOString();

    const todayIncoming = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters
      WHERE register_type = 'incoming' AND registration_date >= ?
    `).get(todayStr);
    roleStats.todayIncomingRegistrations = todayIncoming ? todayIncoming.cnt : 0;

    const todayOutgoing = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters
      WHERE register_type = 'outgoing' AND registration_date >= ?
    `).get(todayStr);
    roleStats.todayOutgoingRegistrations = todayOutgoing ? todayOutgoing.cnt : 0;

    const unregistered = letterRepo.listUnregistered();
    roleStats.unregisteredCount = Array.isArray(unregistered) ? unregistered.length : 0;

    const pendingDispatch = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters
      WHERE status = 'registered' AND dispatch_date IS NULL
    `).get();
    roleStats.pendingDispatches = pendingDispatch ? pendingDispatch.cnt : 0;

    // Sequence health
    const sequences = numberRepo.listAll();
    roleStats.sequences = sequences.map(s => ({
      ...s,
      next_number: predictNextNumber(s),
    }));
  }

  if (userRoleId === 'role-manager' || userRoleId === 'role-executive' || userRoleId === 'role-admin') {
    // Department workload
    const deptLetters = db.prepare(`
      SELECT type, COUNT(*) AS cnt FROM letters
      WHERE sender_department_id = ?
      GROUP BY type
    `).all(userDepartmentId);
    roleStats.departmentWorkload = deptLetters;

    // Pending approvals in department
    const deptPending = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters
      WHERE status = 'submitted' AND sender_department_id = ?
    `).get(userDepartmentId);
    roleStats.departmentPending = deptPending ? deptPending.cnt : 0;

    // Overdue letters in department
    const deptOverdue = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters
      WHERE sender_department_id = ? AND response_deadline < datetime('now') AND status NOT IN ('archived', 'cancelled', 'dispatched')
    `).get(userDepartmentId);
    roleStats.departmentOverdue = deptOverdue ? deptOverdue.cnt : 0;
  }

  if (userRoleId === 'role-admin' || userRoleId === 'role-superadmin') {
    // Overall stats
    const totalLetters = db.prepare('SELECT COUNT(*) AS cnt FROM letters').get();
    roleStats.totalLetters = totalLetters ? totalLetters.cnt : 0;

    const byStatus = db.prepare(`
      SELECT status, COUNT(*) AS cnt FROM letters GROUP BY status
    `).all();
    roleStats.byStatus = byStatus;

    const byType = db.prepare(`
      SELECT type, COUNT(*) AS cnt FROM letters GROUP BY type
    `).all();
    roleStats.byType = byType;

    // Average approval time (estimated)
    const avgApproval = db.prepare(`
      SELECT AVG(
        CASE
          WHEN status = 'approved' OR status = 'registered' OR status = 'dispatched'
          THEN julianday(updated_at) - julianday(created_at)
          ELSE NULL
        END
      ) * 24 AS avg_hours
      FROM letters
    `).get();
    roleStats.avgApprovalHours = avgApproval && avgApproval.avg_hours ? Math.round(avgApproval.avg_hours * 10) / 10 : 0;

    // Completion rate
    const completed = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters WHERE status IN ('registered', 'dispatched', 'responded', 'archived')
    `).get();
    const totalWithStatus = db.prepare(`
      SELECT COUNT(*) AS cnt FROM letters WHERE status NOT IN ('draft')
    `).get();
    roleStats.completionRate = totalWithStatus && totalWithStatus.cnt > 0
      ? Math.round((completed.cnt / totalWithStatus.cnt) * 100)
      : 0;
  }

  return {
    userId,
    userRole: userRoleId,
    counts,
    recentLetters: recentLetters.map(l => ({ ...l, reference_numbers: JSON.parse(l.reference_numbers || '[]') })),
    inboxItems: inboxItems.slice(0, 20),
    roleStats,
  };
}

/**
 * Predict the next number from a sequence without allocating.
 */
function predictNextNumber(sequence) {
  const jalali = require('../utils/jalali');
  const now = new Date();

  let currentYear;
  if (sequence.year_format === 'solar') {
    const j = jalali.toJalali(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
    currentYear = j.year;
  } else if (sequence.year_format === 'gregorian') {
    currentYear = now.getUTCFullYear();
  } else {
    currentYear = null;
  }

  let currentValue = sequence.current_value;
  if (sequence.annual_reset && sequence.year_format !== 'none' && sequence.last_reset_year !== currentYear) {
    currentValue = 0;
  }

  const padded = String(currentValue + 1).padStart(sequence.padding, '0');
  if (sequence.year_format === 'none') {
    return `${sequence.prefix}${padded}${sequence.suffix}`;
  }
  return `${sequence.prefix}${currentYear}${sequence.suffix}${padded}`.replace(/[-_]{2,}/g, '-').replace(/^-|-$/g, '');
}

/**
 * Management dashboard summary.
 */
function getManagementSummary({ fromDate, toDate, type, departmentId } = {}) {
  const db = require('../db').getDb();
  const conditions = [];
  const params = [];

  if (fromDate) { conditions.push('created_at >= ?'); params.push(fromDate); }
  if (toDate) { conditions.push('created_at <= ?'); params.push(toDate); }
  if (type) { conditions.push('type = ?'); params.push(type); }
  if (departmentId) { conditions.push('sender_department_id = ?'); params.push(departmentId); }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM letters ${where}`).get(...params);
  const total = totalRow ? totalRow.cnt : 0;

  const byStatus = db.prepare(`SELECT status, COUNT(*) AS cnt FROM letters ${where} GROUP BY status`).all(...params);
  const byType = db.prepare(`SELECT type, COUNT(*) AS cnt FROM letters ${where} GROUP BY type`).all(...params);

  // Average response time by status
  const avgData = db.prepare(`
    SELECT
      AVG(CASE WHEN status IN ('registered','dispatched','responded','archived')
        THEN (julianday(updated_at) - julianday(created_at)) * 24 END) AS avg_response_hours,
      SUM(CASE WHEN status IN ('registered','dispatched','responded','archived') THEN 1 ELSE 0 END) AS completed_count,
      SUM(CASE WHEN status = 'overdue' OR (response_deadline < datetime('now') AND status NOT IN ('archived','cancelled','dispatched')) THEN 1 ELSE 0 END) AS overdue_count
    FROM letters ${where}
  `).get(...params);

  return {
    total,
    byStatus,
    byType,
    avgResponseHours: avgData && avgData.avg_response_hours ? Math.round(avgData.avg_response_hours * 10) / 10 : 0,
    completedCount: avgData ? avgData.completed_count : 0,
    overdueCount: avgData ? avgData.overdue_count : 0,
    completionRate: total > 0 ? Math.round((avgData ? avgData.completed_count : 0) / total * 100) : 0,
    dateRange: { from: fromDate, to: toDate },
  };
}

module.exports = { getDashboard, getManagementSummary, predictNextNumber };
