'use strict';

const { getDb } = require('../db');

const db = () => getDb();

function findById(id) {
  const row = db().prepare('SELECT * FROM templates WHERE id = ?').get(id);
  if (!row) return null;
  return {
    ...row,
    variables: JSON.parse(row.variables || '[]'),
  };
}

function findByCode(code) {
  return db().prepare('SELECT * FROM templates WHERE code = ? AND is_active = 1').get(code);
}

function list({ type, active, published, page = 1, limit = 50 } = {}) {
  let sql = 'SELECT * FROM templates WHERE 1=1';
  const params = [];
  if (type) { sql += ' AND type = ?'; params.push(type); }
  if (active !== undefined) { sql += ' AND is_active = ?'; params.push(active ? 1 : 0); }
  if (published !== undefined) { sql += ' AND is_published = ?'; params.push(published ? 1 : 0); }
  sql += ' ORDER BY name';
  const offset = (page - 1) * limit;
  const countRow = db().prepare(sql.replace('ORDER BY name', '')).get(...params);
  const total = countRow ? countRow.cnt || 0 : 0; // Fix: need count query
  // Re-run proper count
  let countSql = 'SELECT COUNT(*) AS cnt FROM templates WHERE 1=1';
  const countParams = [];
  if (type) { countSql += ' AND type = ?'; countParams.push(type); }
  if (active !== undefined) { countSql += ' AND is_active = ?'; countParams.push(active ? 1 : 0); }
  if (published !== undefined) { countSql += ' AND is_published = ?'; countParams.push(published ? 1 : 0); }
  const ct = db().prepare(countSql).get(...countParams);
  const totalCount = ct ? ct.cnt : 0;

  const dataSql = sql + ' LIMIT ? OFFSET ?';
  const rows = db().prepare(dataSql).all(...params, limit, offset);
  return {
    items: rows.map(r => ({ ...r, variables: JSON.parse(r.variables || '[]') })),
    total: totalCount,
    page, limit,
    totalPages: Math.ceil(totalCount / limit),
  };
}

function create(data, userId) {
  const id = data.id || require('uuid').v4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO templates (id, name, code, description, type, version, subject, content, variables, workflow_binding, created_by, updated_by, is_active, is_published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, data.name, data.code, data.description || null, data.type || 'outgoing',
    1, data.subject || '', data.content || '', JSON.stringify(data.variables || []),
    data.workflowBinding || null,
    userId, userId, data.isActive !== false ? 1 : 0, data.isPublished ? 1 : 0,
    now, now,
  );
  return findById(id);
}

function update(id, data, userId) {
  const sets = [];
  const params = [];
  const fields = [
    'name', 'code', 'description', 'type', 'subject', 'content',
    'workflow_binding', 'is_active', 'is_published',
  ];
  for (const f of fields) {
    const key = f === 'workflow_binding' ? 'workflowBinding' : f;
    if (data[key] !== undefined) {
      sets.push(`${f} = ?`);
      params.push(data[key]);
    }
  }
  if (data.variables !== undefined) {
    sets.push('variables = ?');
    params.push(JSON.stringify(data.variables));
  }
  if (sets.length === 0) return findById(id);
  sets.push('version = version + 1');
  sets.push('updated_by = ?');
  sets.push('updated_at = ?');
  params.push(userId, new Date().toISOString());
  params.push(id);
  db().prepare(`UPDATE templates SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findById(id);
}

function duplicate(id, userId, newCodeSuffix) {
  const original = findById(id);
  if (!original) return null;
  const newId = require('uuid').v4();
  const codeParts = original.code.split('-');
  const newCode = codeParts.length > 1
    ? `${codeParts[0]}-${newCodeSuffix || 'copy'}`
    : `${original.code}-copy`;
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO templates (id, name, code, description, type, version, subject, content, variables, workflow_binding, created_by, updated_by, is_active, is_published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId, original.name + ' (نمونه)', newCode, original.description, original.type,
    1, original.subject, original.content, original.variables,
    original.workflow_binding, userId, userId, 1, 0, now, now,
  );
  return findById(newId);
}

function publish(id, userId) {
  db().prepare(
    'UPDATE templates SET is_published = 1, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run(userId, new Date().toISOString(), id);
  return findById(id);
}

function deactivate(id, userId) {
  db().prepare(
    'UPDATE templates SET is_active = 0, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run(userId, new Date().toISOString(), id);
  return findById(id);
}

/**
 * Render template variables into content.
 * Supports {{variable_name}} substitution.
 */
function render(content, variables) {
  if (!content) return '';
  return content.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = variables[key];
    if (value === undefined || value === null) return `[${key}]`;
    return String(value);
  });
}

/**
 * Standard variable substitution for letter rendering.
 */
function renderLetterTemplate(template, letter, context) {
  const vars = {
    organization_name: context.organizationName || 'سازمان',
    organization_logo: context.organizationLogo || '',
    letter_number: letter.letter_number || '[شماره‌گذاری نشده]',
    letter_date: letter.letter_date ? formatJalaliDate(letter.letter_date) : formatJalaliDate(new Date().toISOString()),
    recipient_name: letter.recipient_name || '',
    recipient_position: letter.recipient_position || '',
    subject: letter.subject_fa || '',
    body: letter.body_fa || '',
    sender_name: letter.sender_name || context.userName || '',
    sender_position: letter.sender_position || '',
    signature_block: context.signatureBlock || '',
    attachments_count: letter.attachments ? letter.attachments.length : 0,
    organization_address: context.organizationAddress || '',
    organization_phone: context.organizationPhone || '',
    registration_number: context.registrationNumber || '',
  };
  return {
    subject: render(template.subject || '', vars),
    content: render(template.content || '', vars),
  };
}

/**
 * Simple Jalali date formatter (YYYY/MM/DD).
 * Uses the jalali utility if available, otherwise falls back to a simple formatter.
 */
function formatJalaliDate(isoDate) {
  if (!isoDate) return '';
  try {
    // Use Jalali utility if available
    const jalali = require('../utils/jalali');
    const d = new Date(isoDate);
    const j = jalali.toJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    return `${j.year}/${String(j.month).padStart(2, '0')}/${String(j.day).padStart(2, '0')}`;
  } catch {
    // Fallback: display Gregorian ISO date
    const d = new Date(isoDate);
    return d.toISOString().split('T')[0];
  }
}

module.exports = {
  findById,
  findByCode,
  list,
  create,
  update,
  duplicate,
  publish,
  deactivate,
  render,
  renderLetterTemplate,
  formatJalaliDate,
};
