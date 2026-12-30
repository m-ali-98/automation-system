'use strict';

const letterRepo = require('../repo/letterRepo');
const { getDb } = require('../db');

/**
 * Persian text normalization for search.
 * Normalizes Unicode characters to a canonical form for consistent matching.
 *
 * Rules:
 *  - Normalize Arabic forms to Persian equivalents
 *  - Arabic digits → Persian digits (for display, not search)
 *  - Normalize ye/kaf variations
 *  - Remove diacritics ( Tashdid, Fatha, etc.)
 *  - Normalize whitespace
 */
const PERSIAN_NORMALIZE_MAP = {
  // Alef variants → simple alef
  '\u0623': '\u0627', // أ → ا
  '\u0625': '\u0627', // إ → ا
  '\u0622': '\u0627', // آ → ا
  '\u0627': '\u0627', // ا (keep)

  // Yeh variants → simple ye
  '\u0649': '\u06CC', // ى → ی
  '\u064A': '\u06CC', // ي → ی
  '\u06CC': '\u06CC', // ی (keep)

  // Kaf variants
  '\u0643': '\u06A9', // ك → ک

  // Arabic/Persian digits → ASCII digits
  '\u0660': '0', '\u0661': '1', '\u0662': '2', '\u0663': '3', '\u0664': '4',
  '\u0665': '5', '\u0666': '6', '\u0667': '7', '\u0668': '8', '\u0669': '9',
  '\u06F0': '0', '\u06F1': '1', '\u06F2': '2', '\u06F3': '3', '\u06F4': '4',
  '\u06F5': '5', '\u06F6': '6', '\u06F7': '7', '\u06F8': '8', '\u06F9': '9',

  // Keheh
  '\u06A8': '\u06A8', // گ

  // Remove diacritics
  '\u064B': '', '\u064C': '', '\u064D': '', '\u064E': '',
  '\u064F': '', '\u0650': '', '\u0651': '', '\u0652': '',
  '\u0653': '', '\u0654': '', '\u0655': '', '\u0656': '',
  '\u0670': '',

  // Tatwil/hamza variations
  '\u0657': '', '\u0658': '', '\u06D6': '', '\u06D7': '',
  '\u06D8': '', '\u06D9': '', '\u06DA': '', '\u06DB': '',
  '\u06DC': '', '\u06DD': '', '\u06DE': '', '\u06DF': '',
  '\u06E0': '', '\u06E1': '', '\u06E2': '', '\u06E3': '',
  '\u06E4': '', '\u06E5': '', '\u06E6': '', '\u06E7': '',
  '\u06E8': '', '\u06E9': '', '\u06EA': '', '\u06EB': '',
  '\u06EC': '', '\u06ED': '',
};

function normalizePersian(text) {
  if (!text) return '';
  let result = text;

  // Apply character map
  for (const [from, to] of Object.entries(PERSIAN_NORMALIZE_MAP)) {
    result = result.split(from).join(to);
  }

  // Normalize whitespace
  result = result.replace(/\s+/g, ' ').trim();

  return result;
}

/**
 * Simple tokenization for Persian search.
 * Splits on whitespace and punctuation.
 */
function tokenize(text) {
  if (!text) return [];
  // Split on non-word characters (Persian/Arabic script + Latin)
  const tokens = text.split(/[\s,;:،؛!?؟《》「」『』()\[\]{}]+/);
  return tokens.filter(t => t.length > 1);
}

/**
 * Build a SQL LIKE pattern that matches normalized text.
 */
function buildSearchPattern(query) {
  const normalized = normalizePersian(query);
  const tokens = tokenize(normalized);

  if (tokens.length === 0) return null;

  // Build OR-of-ANDs: each token must be found, tokens can be in any order
  // For simplicity, use a single LIKE with all tokens concatenated
  const pattern = tokens.map(t => `%${t}%`).join('');
  return {
    pattern: `%${normalized}%`,
    tokens,
    normalized,
  };
}

/**
 * Search letters with Persian normalization.
 * Respects permission scoping.
 */
function searchLetters({
  query,
  type,
  status,
  fromDate,
  toDate,
  senderName,
  recipientName,
  departmentId,
  userId,
  userRoleId,
  page = 1,
  limit = 50,
} = {}) {
  const db = getDb();

  // Build permission scope
  const permissions = require('../middleware/rbac');
  const elevatedRoles = ['role-superadmin', 'role-admin', 'role-secretariat', 'role-archivist'];
  const isElevated = elevatedRoles.includes(userRoleId);

  // Build conditions
  const conditions = [];
  const params = [];

  if (!isElevated && userRoleId !== 'role-executive') {
    conditions.push('(l.created_by = ? OR l.accountable_user_id = ? OR l.sender_department_id = (SELECT department_id FROM users WHERE id = ?))');
    params.push(userId, userId, userId);
  }

  if (!permissions.canReadConfidential({ role_id: userRoleId })) {
    conditions.push("l.confidentiality != 'confidential' AND l.confidentiality != 'restricted'");
  }

  if (type) { conditions.push('l.type = ?'); params.push(type); }
  if (status) { conditions.push('l.status = ?'); params.push(status); }
  if (fromDate) { conditions.push('l.created_at >= ?'); params.push(fromDate); }
  if (toDate) { conditions.push('l.created_at <= ?'); params.push(toDate); }
  if (senderName) { conditions.push('l.sender_name LIKE ?'); params.push(`%${senderName}%`); }
  if (recipientName) { conditions.push('l.recipient_name LIKE ?'); params.push(`%${recipientName}%`); }
  if (departmentId) { conditions.push('(l.sender_department_id = ? OR l.recipient_department_id = ?)'); params.push(departmentId, departmentId); }

  // Persian-normalized search
  let searchCondition = '';
  if (query) {
    const { pattern, normalized } = buildSearchPattern(query);
    if (pattern) {
      // Search in subject, body, sender, recipient with normalized text
      searchCondition = `
        (LOWER(normalize_persian(l.subject_fa)) LIKE LOWER(?)) OR
        (LOWER(normalize_persian(l.body_fa)) LIKE LOWER(?)) OR
        (LOWER(normalize_persian(l.sender_name)) LIKE LOWER(?)) OR
        (LOWER(normalize_persian(l.recipient_name)) LIKE LOWER(?))
      `;
      // Use the normalized query for all four
      for (let i = 0; i < 4; i++) params.push(pattern);

      // Also allow exact token matches
      if (normalized) {
        searchCondition = `
          (${searchCondition})
        `;
      }
    }
  }

  const clauses = [...conditions];
  if (searchCondition) clauses.push(`(${searchCondition})`);
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';

  const countSql = `SELECT COUNT(*) AS cnt FROM letters l ${where}`;
  const countRow = db.prepare(countSql).get(...params);
  const total = countRow ? countRow.cnt : 0;

  const offset = (page - 1) * limit;
  const dataSql = `
    SELECT l.*, u.first_name || ' ' || u.last_name AS creator_name
    FROM letters l
    LEFT JOIN users u ON l.created_by = u.id
    ${where}
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `;
  const dataParams = [...params, limit, offset];
  const rows = db.prepare(dataSql).all(...dataParams);

  return {
    items: rows.map(r => ({
      ...r,
      reference_numbers: JSON.parse(r.reference_numbers || '[]'),
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    query: query || '',
    normalizedQuery: query ? normalizePersian(query) : '',
  };
}

/**
 * Create a normalized_persian SQLite function if not exists.
 * This is a helper that can be registered on the SQLite connection.
 */
function registerPersianNormalization(db) {
  try {
    db.function('normalize_persian', { deterministic: true }, (text) => {
      if (!text) return '';
      let result = String(text);
      for (const [from, to] of Object.entries(PERSIAN_NORMALIZE_MAP)) {
        result = result.split(from).join(to);
      }
      return result.replace(/\s+/g, ' ').trim();
    });
  } catch {
    // Function may already exist
  }
}

module.exports = {
  normalizePersian,
  tokenize,
  searchLetters,
  registerPersianNormalization,
};
