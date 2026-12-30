'use strict';

const { getDb } = require('../db');

const db = () => getDb();

// ─── Letter CRUD ───────────────────────────────────────────────────────

function findById(id) {
  const row = db().prepare(`
    SELECT l.*, u1.first_name || ' ' || u1.last_name AS creator_name,
           u2.first_name || ' ' || u2.last_name AS updater_name,
           u3.first_name || ' ' || u3.last_name AS registrant_name,
           u4.first_name || ' ' || u4.last_name AS accountable_name,
           u5.first_name || ' ' || u5.last_name AS signatory_name,
           d1.name AS sender_dept_name,
           d2.name AS recipient_dept_name
    FROM letters l
    LEFT JOIN users u1 ON l.created_by = u1.id
    LEFT JOIN users u2 ON l.updated_by = u2.id
    LEFT JOIN users u3 ON l.registering_user_id = u3.id
    LEFT JOIN users u4 ON l.accountable_user_id = u4.id
    LEFT JOIN users u5 ON l.signatory_user_id = u5.id
    LEFT JOIN departments d1 ON l.sender_department_id = d1.id
    LEFT JOIN departments d2 ON l.recipient_department_id = d2.id
    WHERE l.id = ?
  `).get(id);

  if (!row) return null;
  return {
    ...row,
    reference_numbers: JSON.parse(row.reference_numbers || '[]'),
  };
}

/**
 * List letters with filtering, scoping, and pagination.
 * Scope rules:
 *  - admin/superadmin: all letters
 *  - secretariat: all non-confidential + confidential they have explicit access to
 *  - manager: own dept + assigned + all in their dept's scope
 *  - employee: own created + own dept + assigned
 *  - archivist: all (for archival purposes)
 *  - auditor: read-only scoped access (handled by caller)
 */
function list({
  type, status, priority, confidentiality,
  fromDate, toDate,
  search, letterNumber,
  senderName, recipientName,
  departmentId, branchId,
  createdBy, accountableUserId,
  threadId,
  page = 1, limit = 50,
  userId, userRoleId,
} = {}) {
  const permissions = require('../middleware/rbac');
  const conditions = [];
  const params = [];

  // ── Permission scoping ──
  const elevatedRoles = ['role-superadmin', 'role-admin', 'role-secretariat', 'role-archivist'];
  const isElevated = elevatedRoles.includes(userRoleId);

  if (userRoleId === 'role-manager') {
    // managers see their own dept + all letters they're accountable for
    if (departmentId) {
      conditions.push('(l.department_id = ? OR l.accountable_user_id = ? OR l.sender_department_id = ?)');
      params.push(departmentId, userId, departmentId);
    } else {
      conditions.push('(l.accountable_user_id = ? OR l.sender_department_id = (SELECT department_id FROM users WHERE id = ?))');
      params.push(userId, userId);
    }
  } else if (userRoleId === 'role-employee') {
    conditions.push('(l.created_by = ? OR l.accountable_user_id = ? OR l.sender_department_id = (SELECT department_id FROM users WHERE id = ?))');
    params.push(userId, userId, userId);
  } else if (userRoleId === 'role-executive') {
    // executives see all
  } else if (!isElevated) {
    // default: own + dept
    conditions.push('(l.created_by = ? OR l.accountable_user_id = ? OR l.sender_department_id = (SELECT department_id FROM users WHERE id = ?))');
    params.push(userId, userId, userId);
  }

  // Confidential filtering
  if (!permissions.canReadConfidential({ role_id: userRoleId })) {
    conditions.push("l.confidentiality != 'confidential' AND l.confidentiality != 'restricted'");
  }

  // ── Filters ──
  if (type) { conditions.push('l.type = ?'); params.push(type); }
  if (status) { conditions.push('l.status = ?'); params.push(status); }
  if (priority) { conditions.push('l.priority = ?'); params.push(priority); }
  if (confidentiality) { conditions.push('l.confidentiality = ?'); params.push(confidentiality); }
  if (letterNumber) { conditions.push('l.letter_number = ?'); params.push(letterNumber); }
  if (threadId) { conditions.push('l.thread_id = ?'); params.push(threadId); }
  if (senderName) { conditions.push('l.sender_name LIKE ?'); params.push(`%${senderName}%`); }
  if (recipientName) { conditions.push('l.recipient_name LIKE ?'); params.push(`%${recipientName}%`); }
  if (departmentId) { conditions.push('(l.sender_department_id = ? OR l.recipient_department_id = ?)'); params.push(departmentId, departmentId); }
  if (accountableUserId) { conditions.push('l.accountable_user_id = ?'); params.push(accountableUserId); }
  if (createdBy) { conditions.push('l.created_by = ?'); params.push(createdBy); }
  if (fromDate) { conditions.push('l.created_at >= ?'); params.push(fromDate); }
  if (toDate) { conditions.push('l.created_at <= ?'); params.push(toDate); }
  if (search) {
    const s = `%${search}%`;
    conditions.push('(l.subject_fa LIKE ? OR l.body_fa LIKE ? OR l.sender_name LIKE ? OR l.recipient_name LIKE ?)');
    params.push(s, s, s, s);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const offset = (page - 1) * limit;

  const countSql = `SELECT COUNT(*) AS cnt FROM letters l ${where}`;
  const totalRow = db().prepare(countSql).get(...params);
  const total = totalRow ? totalRow.cnt : 0;

  const dataSql = `
    SELECT l.*, u1.first_name || ' ' || u1.last_name AS creator_name,
           u2.first_name || ' ' || u2.last_name AS updater_name,
           u3.first_name || ' ' || u3.last_name AS registrant_name,
           u4.first_name || ' ' || u4.last_name AS accountable_name,
           u5.first_name || ' ' || u5.last_name AS signatory_name,
           d1.name AS sender_dept_name,
           d2.name AS recipient_dept_name
    FROM letters l
    LEFT JOIN users u1 ON l.created_by = u1.id
    LEFT JOIN users u2 ON l.updated_by = u2.id
    LEFT JOIN users u3 ON l.registering_user_id = u3.id
    LEFT JOIN users u4 ON l.accountable_user_id = u4.id
    LEFT JOIN users u5 ON l.signatory_user_id = u5.id
    LEFT JOIN departments d1 ON l.sender_department_id = d1.id
    LEFT JOIN departments d2 ON l.recipient_department_id = d2.id
    ${where}
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `;
  const dataParams = params.concat([limit, offset]);
  const rows = db().prepare(dataSql).all(...dataParams);

  return {
    items: rows.map(r => ({
      ...r,
      reference_numbers: JSON.parse(r.reference_numbers || '[]'),
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

function create(letterData, userId) {
  const id = letterData.id || require('uuid').v4();
  const now = new Date().toISOString();
  const {
    type, subject_fa, subject_en, body_fa, body_en,
    priority, confidentiality,
    sender_name, sender_position, sender_department_id,
    recipient_name, recipient_position, recipient_department_id,
    cc, bcc, letter_date, receipt_date,
    accountable_user_id, signatory_user_id,
    reply_to_letter_id, related_to_letter_id, continuation_of_letter_id,
    reference_numbers, supersedes_letter_id, amendment_of_letter_id,
    thread_id,
  } = letterData;

  db().prepare(`
    INSERT INTO letters (
      id, type, subject_fa, subject_en, body_fa, body_en,
      status, priority, confidentiality,
      sender_name, sender_position, sender_department_id,
      recipient_name, recipient_position, recipient_department_id,
      cc, bcc, letter_date, receipt_date,
      accountable_user_id, signatory_user_id,
      reply_to_letter_id, related_to_letter_id, continuation_of_letter_id,
      reference_numbers, supersedes_letter_id, amendment_of_letter_id,
      thread_id,
      created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, type, subject_fa || '', subject_en || null, body_fa || '', body_en || null,
    priority || 'normal', confidentiality || 'normal',
    sender_name || null, sender_position || null, sender_department_id || null,
    recipient_name || null, recipient_position || null, recipient_department_id || null,
    cc || null, bcc || null, letter_date || null, receipt_date || null,
    accountable_user_id || null, signatory_user_id || null,
    reply_to_letter_id || null, related_to_letter_id || null, continuation_of_letter_id || null,
    JSON.stringify(reference_numbers || []), supersedes_letter_id || null, amendment_of_letter_id || null,
    thread_id || null,
    userId, userId, now, now,
  );
  return findById(id);
}

function update(id, data, userId) {
  const current = findById(id);
  if (!current) return null;
  if (current.status === 'registered' || current.status === 'archived' || current.status === 'cancelled') {
    // Registered letters cannot be silently overwritten; only specific fields allowed
    const allowed = ['cc', 'bcc', 'dispatch_method', 'dispatch_evidence', 'dispatch_date'];
    const restrictedUpdate = {};
    for (const k of allowed) {
      if (data[k] !== undefined) restrictedUpdate[k] = data[k];
    }
    if (Object.keys(restrictedUpdate).length > 0) {
      const sets = Object.keys(restrictedUpdate).map(k => `${k} = ?`).join(', ');
      const vals = Object.values(restrictedUpdate);
      db().prepare(`UPDATE letters SET ${sets}, updated_by = ?, updated_at = ? WHERE id = ?`).run(
        ...vals, userId, new Date().toISOString(), id,
      );
    }
    return findById(id);
  }

  const sets = [];
  const params = [];
  const editable = [
    'subject_fa', 'subject_en', 'body_fa', 'body_en',
    'priority', 'confidentiality',
    'sender_name', 'sender_position', 'sender_department_id',
    'recipient_name', 'recipient_position', 'recipient_department_id',
    'cc', 'bcc', 'letter_date', 'receipt_date',
    'accountable_user_id', 'signatory_user_id',
    'reply_to_letter_id', 'related_to_letter_id', 'continuation_of_letter_id',
    'reference_numbers', 'supersedes_letter_id', 'amendment_of_letter_id',
    'thread_id',
  ];
  for (const field of editable) {
    if (data[field] !== undefined) {
      const val = field === 'reference_numbers'
        ? JSON.stringify(data[field])
        : data[field];
      sets.push(`${field} = ?`);
      params.push(val);
    }
  }
  if (sets.length === 0) return current;

  sets.push('version = version + 1');
  sets.push('updated_by = ?');
  sets.push('updated_at = ?');
  params.push(userId, new Date().toISOString());
  params.push(id);

  db().prepare(`UPDATE letters SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findById(id);
}

// ─── Status Transitions ───────────────────────────────────────────────

function submit(id, userId) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'draft') throw new Error(`Cannot submit letter in status: ${letter.status}`);
  db().prepare(
    'UPDATE letters SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run('submitted', userId, new Date().toISOString(), id);
  return findById(id);
}

function approve(id, userId, comment) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'submitted' && letter.status !== 'approved') {
    throw new Error(`Cannot approve letter in status: ${letter.status}`);
  }
  db().prepare(
    'UPDATE letters SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run('approved', userId, new Date().toISOString(), id);
  return findById(id);
}

function reject(id, userId, reason) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'submitted') {
    throw new Error(`Cannot reject letter in status: ${letter.status}`);
  }
  db().prepare(
    'UPDATE letters SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run('draft', userId, new Date().toISOString(), id);
  return findById(id);
}

function returnForRevision(id, userId, reason) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'submitted') {
    throw new Error(`Cannot return letter in status: ${letter.status}`);
  }
  db().prepare(
    'UPDATE letters SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run('draft', userId, new Date().toISOString(), id);
  return findById(id);
}

function registerLetter(id, userId, registerType) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'approved') {
    throw new Error(`Cannot register letter in status: ${letter.status}`);
  }
  if (!letter.letter_number) {
    throw new Error('Letter has no official number assigned');
  }
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE letters
    SET status = 'registered',
        register_type = ?,
        registration_date = ?,
        registering_user_id = ?,
        registered_at = ?,
        updated_by = ?,
        updated_at = ?
    WHERE id = ?
  `).run(registerType, now, userId, now, userId, now, id);
  return findById(id);
}

function dispatch(id, userId, method, evidence) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'registered') {
    throw new Error(`Cannot dispatch letter in status: ${letter.status}`);
  }
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE letters
    SET status = 'dispatched',
        dispatch_date = ?,
        dispatch_method = ?,
        dispatch_evidence = ?,
        updated_by = ?,
        updated_at = ?
    WHERE id = ?
  `).run(now, method, evidence, userId, now, id);
  return findById(id);
}

function respond(id, userId, responseLetterId) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'dispatched') {
    throw new Error(`Cannot mark as responded: status is ${letter.status}`);
  }
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE letters
    SET status = 'responded',
        response_deadline = ?,
        updated_by = ?,
        updated_at = ?
    WHERE id = ?
  `).run(now, userId, now, id);

  // Link response letter
  if (responseLetterId) {
    db().prepare(
      'UPDATE letters SET reply_to_letter_id = ?, thread_id = ? WHERE id = ?'
    ).run(id, id, responseLetterId);
  }
  return findById(id);
}

function archive(id, userId, archiveRef) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status === 'archived') return letter;
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE letters
    SET status = 'archived',
        archive_date = ?,
        archive_reference = ?,
        updated_by = ?,
        updated_at = ?
    WHERE id = ?
  `).run(now, archiveRef || null, userId, now, id);
  return findById(id);
}

function cancel(id, userId, reason, authority) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status === 'cancelled') return letter;
  if (letter.letter_number) {
    // Official number remains reserved
  }
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE letters
    SET status = 'cancelled',
        cancellation_reason = ?,
        cancellation_authority = ?,
        updated_by = ?,
        updated_at = ?
    WHERE id = ?
  `).run(reason || null, authority || null, userId, now, id);
  return findById(id);
}

function assignResponsible(id, userId, accountableUserId) {
  const letter = findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'draft' && letter.status !== 'submitted') {
    throw new Error('Can only assign responsible while in draft or submitted');
  }
  db().prepare(
    'UPDATE letters SET accountable_user_id = ?, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run(accountableUserId, userId, new Date().toISOString(), id);
  return findById(id);
}

// ─── Ledger helpers ─────────────────────────────────────────────────────

function findByNumber(number) {
  return db().prepare(`
    SELECT l.*, u1.first_name || ' ' || u1.last_name AS creator_name
    FROM letters l
    LEFT JOIN users u1 ON l.created_by = u1.id
    WHERE l.letter_number = ?
  `).get(number);
}

function listByRegisterType(registerType, { page = 1, limit = 100 } = {}) {
  const offset = (page - 1) * limit;
  const totalRow = db().prepare(
    "SELECT COUNT(*) AS cnt FROM letters WHERE register_type = ? AND letter_number IS NOT NULL"
  ).get(registerType);
  const rows = db().prepare(`
    SELECT l.*, u1.first_name || ' ' || u1.last_name AS creator_name,
           u2.first_name || ' ' || u2.last_name AS registrant_name
    FROM letters l
    LEFT JOIN users u1 ON l.created_by = u1.id
    LEFT JOIN users u2 ON l.registering_user_id = u2.id
    WHERE l.register_type = ? AND l.letter_number IS NOT NULL
    ORDER BY l.letter_number
    LIMIT ? OFFSET ?
  `).all(registerType, limit, offset);
  return {
    items: rows.map(r => ({ ...r, reference_numbers: JSON.parse(r.reference_numbers || '[]') })),
    total: totalRow ? totalRow.cnt : 0,
    page, limit,
  };
}

function listUnregistered({ type } = {}) {
  let sql = `
    SELECT l.*, u1.first_name || ' ' || u1.last_name AS creator_name
    FROM letters l
    LEFT JOIN users u1 ON l.created_by = u1.id
    WHERE l.status IN ('approved') AND l.letter_number IS NULL
  `;
  const params = [];
  if (type) { sql += ' AND l.type = ?'; params.push(type); }
  sql += ' ORDER BY l.created_at DESC LIMIT 100';
  return db().prepare(sql).all(...params);
}

module.exports = {
  findById,
  list,
  create,
  update,
  submit,
  approve,
  reject,
  returnForRevision,
  registerLetter,
  dispatch,
  respond,
  archive,
  cancel,
  assignResponsible,
  findByNumber,
  listByRegisterType,
  listUnregistered,
};
