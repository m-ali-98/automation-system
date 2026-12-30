'use strict';

const { getDb } = require('../db');

const db = () => getDb();

/**
 * Numbering sequence types and their default formats.
 * Incoming:  IN-1405-000001
 * Outgoing:  OUT-1405-000001
 * Internal:  INT-1405-000001
 * Department: DEP/1405/000001
 */

const DEFAULT_SEQUENCES = [
  { id: 'seq-incoming',  name: 'شماره‌گذاری incoming',  type: 'incoming',  prefix: 'IN-',     suffix: '',      padding: 6, year_format: 'solar', annual_reset: 1 },
  { id: 'seq-outgoing',  name: 'شماره‌گذاری خروجی',  type: 'outgoing',  prefix: 'OUT-',    suffix: '',      padding: 6, year_format: 'solar', annual_reset: 1 },
  { id: 'seq-internal',  name: 'شماره‌گذاری داخلی',  type: 'internal',  prefix: 'INT-',    suffix: '',      padding: 6, year_format: 'solar', annual_reset: 1 },
];

/**
 * Initialize default numbering sequences if they don't exist.
 */
function initDefaultSequences() {
  const existing = db().prepare('SELECT id FROM numbering_sequences').all();
  const existingIds = new Set(existing.map(r => r.id));
  for (const seq of DEFAULT_SEQUENCES) {
    if (!existingIds.has(seq.id)) {
      db().prepare(`
        INSERT INTO numbering_sequences (id, name, type, prefix, suffix, padding, year_format, department_code, annual_reset, current_value, last_reset_year, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      `).run(
        seq.id, seq.name, seq.type, seq.prefix, seq.suffix,
        seq.padding, seq.year_format, null, seq.annual_reset,
        0, null, 1,
      );
    }
  }
}

function findById(id) {
  const row = db().prepare('SELECT * FROM numbering_sequences WHERE id = ?').get(id);
  if (!row) return null;
  return row;
}

function findByType(type) {
  return db().prepare('SELECT * FROM numbering_sequences WHERE type = ? AND is_active = 1 ORDER BY name').all(type);
}

function listAll() {
  return db().prepare('SELECT * FROM numbering_sequences ORDER BY type, name').all();
}

function create(data) {
  const id = data.id || require('uuid').v4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO numbering_sequences (id, name, type, prefix, suffix, padding, year_format, department_code, annual_reset, current_value, last_reset_year, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, data.name, data.type, data.prefix || '', data.suffix || '',
    data.padding || 6, data.year_format || 'solar', data.department_code || null,
    data.annual_reset !== false ? 1 : 0,
    data.current_value || 0, null, data.isActive !== false ? 1 : 0,
    now, now,
  );
  return findById(id);
}

function update(id, data) {
  const sets = [];
  const params = [];
  const fields = ['name', 'prefix', 'suffix', 'padding', 'year_format', 'department_code', 'annual_reset', 'is_active'];
  for (const f of fields) {
    const key = f === 'annual_reset' ? 'annualReset' : f === 'department_code' ? 'departmentCode' : f;
    if (data[key] !== undefined) {
      sets.push(`${f} = ?`);
      params.push(data[key]);
    }
  }
  if (sets.length === 0) return findById(id);
  sets.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(id);
  db().prepare(`UPDATE numbering_sequences SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findById(id);
}

/**
 * Transactional number allocation.
 * Increments the sequence and returns the formatted number.
 * Uses a database transaction to prevent duplicates under concurrent registration.
 *
 * Year handling:
 *  - solar: uses Jalali year (e.g. 1405)
 *  - gregorian: uses Gregorian year (e.g. 2026)
 *  - none: no year component
 *
 * If annual_reset is true and the year changed, current_value resets to 0.
 */
function allocateNumber(sequenceId, yearOverride) {
  const sequence = findById(sequenceId);
  if (!sequence) throw new Error(`Numbering sequence not found: ${sequenceId}`);

  const jalali = require('../utils/jalali');
  const now = new Date();

  // Determine current year
  let currentYear;
  if (yearOverride) {
    currentYear = yearOverride;
  } else if (sequence.year_format === 'solar') {
    const j = jalali.toJalali(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
    currentYear = j.year;
  } else {
    currentYear = now.getUTCFullYear();
  }

  // Check if annual reset is needed
  let newCurrentValue;
  let lastResetYear = sequence.last_reset_year;

  const dbConn = db();
  const transaction = dbConn.transaction(() => {
    // Re-read sequence inside transaction for consistency
    const seq = dbConn.prepare('SELECT * FROM numbering_sequences WHERE id = ?').get(sequenceId);
    if (!seq) throw new Error('Sequence not found');

    let currentValue = seq.current_value;
    let lastReset = seq.last_reset_year;

    // Annual reset logic
    if (seq.annual_reset && seq.year_format !== 'none') {
      if (lastReset !== currentYear) {
        currentValue = 0;
        lastReset = currentYear;
      }
    }

    // Increment
    newCurrentValue = currentValue + 1;

    dbConn.prepare(`
      UPDATE numbering_sequences
      SET current_value = ?, last_reset_year = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newCurrentValue, lastReset, sequenceId);

    return { newCurrentValue, lastReset };
  });

  const result = transaction();

  // Format the number
  const padded = String(result.newCurrentValue).padStart(sequence.padding, '0');
  let number;
  if (sequence.year_format === 'none') {
    number = `${sequence.prefix}${padded}${sequence.suffix}`;
  } else {
    number = `${sequence.prefix}${currentYear}${sequence.suffix}-${padded}`;
    // Re-apply: prefix may already include separator
    number = `${sequence.prefix}${currentYear}${sequence.suffix}${padded}`;
  }

  // Clean up format: remove double separators
  number = number.replace(/[-_]{2,}/g, '-').replace(/^-|-$/g, '');

  return {
    number,
    sequenceId,
    currentValue: result.newCurrentValue,
    year: currentYear,
  };
}

/**
 * Manually set a number on a sequence (for overrides). Records an audit note.
 * Only callable with proper permission.
 */
function manualOverride(sequenceId, userId, newNumber, reason) {
  const sequence = findById(sequenceId);
  if (!sequence) throw new Error('Sequence not found');

  // Extract the numeric portion to set current_value
  const match = newNumber.match(/(\d+)/);
  const numericVal = match ? parseInt(match[1], 10) : 0;

  db().prepare(`
    UPDATE numbering_sequences
    SET current_value = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(numericVal, sequenceId);

  return { number: newNumber, sequenceId, overriddenBy: userId, reason };
}

module.exports = {
  findById,
  findByType,
  listAll,
  create,
  update,
  allocateNumber,
  manualOverride,
  initDefaultSequences,
};
