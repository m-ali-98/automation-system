'use strict';

/**
 * Private document storage: letter attachments with checksums and version history.
 * Files live under config.upload.dir (outside the web root, never served statically).
 * Type is decided from the file's magic bytes, not from the browser-supplied MIME type or filename.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const { getDb } = require('../db');
const auditRepo = require('../repo/auditRepo');
const letterRepo = require('../repo/letterRepo');
const { hasPermission, canReadConfidential } = require('../middleware/rbac');

// Letters accept new attachments and versions only before registration (registered content is immutable).
const EDITABLE_STATUSES = ['draft', 'submitted', 'approved'];
const CATEGORIES = ['primary', 'scan', 'supporting', 'supplementary'];

const MIME_EXT = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'text/plain': '.txt',
};

/** Detect the real type from content. Returns the MIME type or null if unrecognized. */
function sniffMime(buf) {
  if (buf.length < 8) return null;
  if (buf.slice(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf[0] === 0x89 && buf.slice(1, 4).toString('latin1') === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return 'application/msword';
  // Plain text: valid UTF-8 without NUL bytes
  if (!buf.includes(0) && isValidUtf8(buf)) return 'text/plain';
  return null;
}

function isValidUtf8(buf) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch (_) {
    return false;
  }
}

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'file')).replace(/[\u0000-\u001f<>:"|?*\\/]/g, '_').trim();
  return (base || 'file').slice(0, 200);
}

/** Validate a base64 upload. Throws an Error with a `code` on failure. */
function parseUpload({ contentBase64 }) {
  if (!contentBase64 || typeof contentBase64 !== 'string') {
    const e = new Error('محتوای فایل ارسال نشده است.'); e.code = 'FILE_MISSING'; throw e;
  }
  const raw = contentBase64.includes(',') ? contentBase64.split(',').pop() : contentBase64;
  const buf = Buffer.from(raw, 'base64');
  if (buf.length === 0) {
    const e = new Error('فایل خالی است.'); e.code = 'FILE_EMPTY'; throw e;
  }
  if (buf.length > config.upload.maxSize) {
    const e = new Error('حجم فایل از حد مجاز بیشتر است.'); e.code = 'FILE_TOO_LARGE'; throw e;
  }
  const detected = sniffMime(buf);
  // Plain-text uploads must not contain markup that could be rendered as active content.
  if (detected === 'text/plain' && /<\s*(script|html|iframe|object|embed|svg|img|body)\b/i.test(buf.toString('utf8', 0, Math.min(buf.length, 200000)))) {
    const e = new Error('فایل متنی حاوی کد نشانه‌گذاری فعال است و پذیرفته نمی‌شود.'); e.code = 'FILE_TYPE_NOT_ALLOWED'; throw e;
  }
  if (!detected || !config.upload.allowedTypes.includes(detected)) {
    const e = new Error('نوع فایل مجاز نیست. فرمت‌های مجاز: PDF، Word، تصویر (JPG/PNG/WEBP) و متن ساده.');
    e.code = 'FILE_TYPE_NOT_ALLOWED';
    throw e;
  }
  return { buf, mime: detected, ext: MIME_EXT[detected] || '' };
}

function storeBuffer(buf, ext) {
  const dir = config.upload.dir;
  fs.mkdirSync(dir, { recursive: true });
  const name = uuidv4() + ext;
  const full = path.join(dir, name);
  fs.writeFileSync(full, buf, { mode: 0o600 });
  return { filePath: full, checksum: crypto.createHash('sha256').update(buf).digest('hex') };
}

function canViewLetter(user, letter) {
  if (!letter) return false;
  if (!hasPermission(user, 'letter:read')) return false;
  const restricted = letter.confidentiality === 'confidential' || letter.confidentiality === 'restricted';
  if (restricted && !canReadConfidential(user)) {
    return false;
  }
  return true;
}

function requireEditable(letter) {
  if (!EDITABLE_STATUSES.includes(letter.status)) {
    const e = new Error(`در وضعیت «${letter.status}» امکان تغییر پیوست‌ها نیست.`);
    e.code = 'LETTER_LOCKED';
    throw e;
  }
}

function listAttachments(letterId) {
  return getDb().prepare(`
    SELECT a.id, a.letter_id, a.original_filename AS filename, a.mime_type, a.file_size,
           a.checksum, a.version, a.category, a.uploaded_at, u.first_name || ' ' || u.last_name AS uploader_name
    FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.letter_id = ? AND a.is_deleted = 0
    ORDER BY a.uploaded_at ASC
  `).all(letterId);
}

function listVersions(attachmentId) {
  return getDb().prepare(`
    SELECT dv.id, dv.version, dv.filename, dv.mime_type, dv.file_size, dv.checksum, dv.created_at,
           u.first_name || ' ' || u.last_name AS uploader_name
    FROM document_versions dv LEFT JOIN users u ON dv.uploaded_by = u.id
    WHERE dv.attachment_id = ? ORDER BY dv.version DESC
  `).all(attachmentId);
}

function addAttachment(letterId, body, user, meta = {}) {
  const letter = letterRepo.findById(letterId);
  if (!letter) throw notFound('پرونده یافت نشد.');
  if (!canViewLetter(user, letter)) throw forbidden();
  requireEditable(letter);

  const category = CATEGORIES.includes(body.category) ? body.category : 'supporting';
  const { buf, mime, ext } = parseUpload(body);
  const filename = sanitizeFilename(body.filename);
  const stored = storeBuffer(buf, ext);
  const id = uuidv4();
  const now = new Date().toISOString();
  const db = getDb();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO attachments (id, letter_id, filename, original_filename, mime_type, file_size, file_path,
                               uploaded_by, uploaded_at, version, checksum, category)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(id, letterId, id + MIME_EXT[mime], filename, mime, buf.length, stored.filePath, user.id, now, stored.checksum, category);
    db.prepare(`
      INSERT INTO document_versions (id, attachment_id, version, filename, mime_type, file_size, file_path, checksum, uploaded_by, created_at)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), id, filename, mime, buf.length, stored.filePath, stored.checksum, user.id, now);
  })();

  auditRepo.record({
    entityType: 'letter', entityId: letterId, action: 'ATTACHMENT_ADDED', actorId: user.id, actorRole: user.role_id,
    payload: { attachmentId: id, filename, category, checksum: stored.checksum, size: buf.length },
    ipAddress: meta.ip, userAgent: meta.userAgent,
  });
  return getAttachment(id);
}

function addVersion(attachmentId, body, user, meta = {}) {
  const att = getAttachment(attachmentId);
  if (!att) throw notFound('پیوست یافت نشد.');
  const letter = letterRepo.findById(att.letter_id);
  if (!canViewLetter(user, letter)) throw forbidden();
  requireEditable(letter);

  const { buf, mime, ext } = parseUpload(body);
  const filename = sanitizeFilename(body.filename || att.filename);
  const stored = storeBuffer(buf, ext);
  const nextVersion = att.version + 1;
  const now = new Date().toISOString();
  const db = getDb();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO document_versions (id, attachment_id, version, filename, mime_type, file_size, file_path, checksum, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), attachmentId, nextVersion, filename, mime, buf.length, stored.filePath, stored.checksum, user.id, now);
    db.prepare(`
      UPDATE attachments SET version = ?, file_path = ?, mime_type = ?, file_size = ?, checksum = ?,
             original_filename = ?, filename = ?, uploaded_by = ?, uploaded_at = ?
      WHERE id = ?
    `).run(nextVersion, stored.filePath, mime, buf.length, stored.checksum, filename, attachmentId + ext, user.id, now, attachmentId);
  })();

  auditRepo.record({
    entityType: 'letter', entityId: att.letter_id, action: 'ATTACHMENT_VERSION_ADDED', actorId: user.id, actorRole: user.role_id,
    payload: { attachmentId, version: nextVersion, checksum: stored.checksum },
    ipAddress: meta.ip, userAgent: meta.userAgent,
  });
  return getAttachment(attachmentId);
}

function getAttachment(id) {
  return getDb().prepare(`
    SELECT a.*, a.original_filename AS filename FROM attachments a WHERE a.id = ? AND a.is_deleted = 0
  `).get(id) || null;
}

/** Return the stored file for a given version (defaults to current). Checks letter access. */
function getFileForDownload(attachmentId, user, version) {
  const att = getAttachment(attachmentId);
  if (!att) throw notFound('پیوست یافت نشد.');
  const letter = letterRepo.findById(att.letter_id);
  if (!canViewLetter(user, letter)) throw forbidden();
  let row;
  if (version) {
    row = getDb().prepare('SELECT * FROM document_versions WHERE attachment_id = ? AND version = ?').get(attachmentId, Number(version));
  } else {
    row = getDb().prepare('SELECT * FROM document_versions WHERE attachment_id = ? ORDER BY version DESC LIMIT 1').get(attachmentId);
  }
  if (!row) throw notFound('نسخه‌ای با این شماره یافت نشد.');
  if (!fs.existsSync(row.file_path)) throw notFound('فایل در فضای ذخیره‌سازی یافت نشد.');
  // Re-verify integrity before serving
  const actual = crypto.createHash('sha256').update(fs.readFileSync(row.file_path)).digest('hex');
  if (actual !== row.checksum) {
    const e = new Error('یکپارچگی فایل تأیید نشد.'); e.code = 'CHECKSUM_MISMATCH'; throw e;
  }
  return { path: row.file_path, filename: row.filename, mime: row.mime_type, version: row.version, checksum: row.checksum };
}

function notFound(message) { const e = new Error(message); e.code = 'NOT_FOUND'; return e; }
function forbidden() { const e = new Error('دسترسی به این پرونده مجاز نیست.'); e.code = 'FORBIDDEN'; return e; }

module.exports = {
  CATEGORIES,
  sniffMime,
  parseUpload,
  listAttachments,
  listVersions,
  addAttachment,
  addVersion,
  getAttachment,
  getFileForDownload,
  canViewLetter,
};
