'use strict';

const { getDb } = require('../db');
const { v4: uuidv4 } = require('uuid');

const db = () => getDb();

/**
 * Record an audit event.
 * payload must be a plain object (will be JSON-stringified).
 */
function record({ entityType, entityId, action, actorId, actorRole, correlationId, payload, ipAddress, userAgent }) {
  const id = uuidv4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO audit_events (id, entity_type, entity_id, action, actor_id, actor_role, correlation_id, payload, ip_address, user_agent, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, entityType, entityId, action,
    actorId, actorRole || null, correlationId || null,
    JSON.stringify(payload || {}),
    ipAddress || null, userAgent || null, now,
  );
  return { id, entityType, entityId, action, actorId, createdAt: now };
}

/**
 * List audit events with optional filtering.
 * Only system admins and auditors can read full audit logs.
 * Regular users see only their own events.
 */
function list({ entityType, entityId, action, actorId, fromDate, toDate, page = 1, limit = 100, userId, userRoleId } = {}) {
  let sql = `
    SELECT ae.*, u.first_name || ' ' || u.last_name AS actor_name
    FROM audit_events ae
    LEFT JOIN users u ON ae.actor_id = u.id
    WHERE 1=1
  `;
  const params = [];

  const elevated = ['role-superadmin', 'role-admin', 'role-auditor'];
  if (!elevated.includes(userRoleId)) {
    // Non-elevated users only see their own events
    sql += ' AND ae.actor_id = ?';
    params.push(userId);
  }

  if (entityType) { sql += ' AND ae.entity_type = ?'; params.push(entityType); }
  if (entityId) { sql += ' AND ae.entity_id = ?'; params.push(entityId); }
  if (action) { sql += ' AND ae.action = ?'; params.push(action); }
  if (actorId) { sql += ' AND ae.actor_id = ?'; params.push(actorId); }
  if (fromDate) { sql += ' AND ae.created_at >= ?'; params.push(fromDate); }
  if (toDate) { sql += ' AND ae.created_at <= ?'; params.push(toDate); }

  sql += ' ORDER BY ae.created_at DESC';

  const offset = (page - 1) * limit;
  const countRow = db().prepare(sql.replace(/ORDER BY.*$/, '').replace(/SELECT .* FROM/, 'SELECT COUNT(*) AS cnt FROM')).get(...params);
  const total = countRow ? countRow.cnt : 0;

  const dataSql = sql + ' LIMIT ? OFFSET ?';
  const rows = db().prepare(dataSql).all(...params, limit, offset);

  return {
    items: rows.map(r => ({
      ...r,
      payload: JSON.parse(r.payload || '{}'),
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

function findByEntity(entityType, entityId) {
  const rows = db().prepare(`
    SELECT ae.*, u.first_name || ' ' || u.last_name AS actor_name
    FROM audit_events ae
    LEFT JOIN users u ON ae.actor_id = u.id
    WHERE ae.entity_type = ? AND ae.entity_id = ?
    ORDER BY ae.created_at DESC
  `).all(entityType, entityId);
  return rows.map(r => ({ ...r, payload: JSON.parse(r.payload || '{}') }));
}

function countByAction(action, entityType) {
  let sql = 'SELECT COUNT(*) AS cnt FROM audit_events WHERE action = ?';
  const params = [action];
  if (entityType) { sql += ' AND entity_type = ?'; params.push(entityType); }
  const row = db().prepare(sql).get(...params);
  return row ? row.cnt : 0;
}

module.exports = { record, list, findByEntity, countByAction };
