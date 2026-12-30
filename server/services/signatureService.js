'use strict';

/**
 * Signature management.
 *
 *  - Visual signature: a user's signature image (profile) applied to a letter. It is an appearance
 *    marker only. It is recorded with the signer, time and document version, and is NOT cryptographic.
 *  - Cryptographic signature: an Ed25519 signature over the letter's content hash, made with the
 *    organization's signing key. Anyone with the public key can verify that the content was not
 *    changed after signing. This is integrity/authenticity for the organization, not a PKI
 *    certificate chain (no CA, timestamp authority, or revocation list yet).
 *
 * The content hash covers the parties, subject, body, type and letter date. It deliberately excludes
 * the registry-assigned number and workflow status, so signing before registration stays valid.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const { getDb } = require('../db');
const auditRepo = require('../repo/auditRepo');
const letterRepo = require('../repo/letterRepo');
const documentService = require('./documentService');
const { hasPermission } = require('../middleware/rbac');

const SIGNABLE_STATUSES = ['approved', 'registered'];
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

// ─── Keys ─────────────────────────────────────────────────────────────

let cachedKey = null;

/** Load (or create on first use) the organization's Ed25519 signing key pair. */
function getSigningKey() {
  if (cachedKey) return cachedKey;
  const dir = config.signing.keyDir;
  const privPath = path.join(dir, 'signing-private.pem');
  const pubPath = path.join(dir, 'signing-public.pem');
  if (!fs.existsSync(privPath) || !fs.existsSync(pubPath)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    fs.writeFileSync(pubPath, publicKey.export({ type: 'spki', format: 'pem' }), { mode: 0o644 });
  }
  const privateKey = crypto.createPrivateKey(fs.readFileSync(privPath));
  const publicKeyPem = fs.readFileSync(pubPath, 'utf8');
  const keyId = crypto.createHash('sha256').update(publicKeyPem).digest('hex').slice(0, 16);
  cachedKey = { privateKey, publicKeyPem, keyId };
  return cachedKey;
}

// ─── Content hash ─────────────────────────────────────────────────────

/** Canonical SHA-256 over the signed content fields. */
function contentHash(letter) {
  const canonical = JSON.stringify({
    type: letter.type,
    subject_fa: letter.subject_fa || '',
    body_fa: letter.body_fa || '',
    sender_name: letter.sender_name || '',
    recipient_name: letter.recipient_name || '',
    letter_date: letter.letter_date || '',
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function signedPayload({ letterId, hash, signerId, signedAt }) {
  return Buffer.from(`${letterId}|${hash}|${signerId}|${signedAt}`, 'utf8');
}

// ─── Signature profiles (visual) ──────────────────────────────────────

function saveProfileImage(user, { contentBase64 }) {
  const raw = String(contentBase64 || '').split(',').pop();
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) { const e = new Error('تصویر امضا ارسال نشده است.'); e.code = 'FILE_MISSING'; throw e; }
  if (buf.length > 2 * 1024 * 1024) { const e = new Error('حجم تصویر امضا بیش از ۲ مگابایت است.'); e.code = 'FILE_TOO_LARGE'; throw e; }
  const mime = documentService.sniffMime(buf);
  if (!IMAGE_TYPES.includes(mime)) {
    const e = new Error('تصویر امضا باید PNG، JPG یا WEBP باشد.'); e.code = 'FILE_TYPE_NOT_ALLOWED'; throw e;
  }
  const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' }[mime];
  const dir = path.join(config.upload.dir, 'signatures');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${user.id}${ext}`);
  fs.writeFileSync(filePath, buf, { mode: 0o600 });
  const checksum = crypto.createHash('sha256').update(buf).digest('hex');
  getDb().prepare(`
    INSERT INTO signature_profiles (user_id, image_path, image_checksum, mime_type, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET image_path = excluded.image_path, image_checksum = excluded.image_checksum,
      mime_type = excluded.mime_type, updated_at = excluded.updated_at
  `).run(user.id, filePath, checksum, mime);
  auditRepo.record({ entityType: 'user', entityId: user.id, action: 'SIGNATURE_PROFILE_UPDATED', actorId: user.id, actorRole: user.role_id, payload: { checksum } });
  return getProfile(user.id);
}

function getProfile(userId) {
  const row = getDb().prepare('SELECT user_id, image_checksum, mime_type, updated_at FROM signature_profiles WHERE user_id = ?').get(userId);
  return row || null;
}

function getProfileImage(userId) {
  const row = getDb().prepare('SELECT image_path, mime_type FROM signature_profiles WHERE user_id = ?').get(userId);
  if (!row || !fs.existsSync(row.image_path)) return null;
  return { path: row.image_path, mime: row.mime_type };
}

// ─── Signing ──────────────────────────────────────────────────────────

function signLetter(letterId, user, type, meta = {}) {
  if (!['visual', 'cryptographic'].includes(type)) {
    const e = new Error('نوع امضا نامعتبر است.'); e.code = 'VALIDATION'; throw e;
  }
  const letter = letterRepo.findById(letterId);
  if (!letter) { const e = new Error('پرونده یافت نشد.'); e.code = 'NOT_FOUND'; throw e; }
  if (!documentService.canViewLetter(user, letter) || !hasPermission(user, 'letter:sign')) {
    const e = new Error('دسترسی امضا برای این پرونده مجاز نیست.'); e.code = 'FORBIDDEN'; throw e;
  }
  if (!SIGNABLE_STATUSES.includes(letter.status)) {
    const e = new Error(`در وضعیت «${letter.status}» امضا امکان‌پذیر نیست.`); e.code = 'LETTER_LOCKED'; throw e;
  }
  const db = getDb();
  const hash = contentHash(letter);
  const duplicate = db.prepare(`
    SELECT id FROM document_signatures
    WHERE letter_id = ? AND signer_id = ? AND signature_type = ? AND content_hash = ? AND revoked = 0
  `).get(letterId, user.id, type, hash);
  if (duplicate) { const e = new Error('این امضا قبلاً برای همین نسخه ثبت شده است.'); e.code = 'DUPLICATE'; throw e; }

  let signatureValue = null;
  let algorithm = null;
  let keyId = null;
  if (type === 'visual') {
    if (!getProfile(user.id)) {
      const e = new Error('ابتدا تصویر امضای خود را در پروفایل امضا بارگذاری کنید.'); e.code = 'NO_SIGNATURE_PROFILE'; throw e;
    }
  } else {
    const key = getSigningKey();
    const signedAt = new Date().toISOString();
    signatureValue = crypto.sign(null, signedPayload({ letterId, hash, signerId: user.id, signedAt }), key.privateKey).toString('base64');
    algorithm = 'Ed25519';
    keyId = key.keyId;
    db.prepare(`
      INSERT INTO document_signatures (id, letter_id, signer_id, signature_type, content_hash, document_version,
        signature_value, algorithm, key_id, signed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), letterId, user.id, type, hash, letter.updated_at, signatureValue, algorithm, keyId, signedAt);
    return finishSign(letterId, user, type, hash, meta);
  }

  db.prepare(`
    INSERT INTO document_signatures (id, letter_id, signer_id, signature_type, content_hash, document_version,
      signature_value, algorithm, key_id, signed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), letterId, user.id, type, hash, letter.updated_at, signatureValue, algorithm, keyId, new Date().toISOString());
  return finishSign(letterId, user, type, hash, meta);
}

function finishSign(letterId, user, type, hash, meta) {
  auditRepo.record({
    entityType: 'letter', entityId: letterId, action: 'LETTER_SIGNED', actorId: user.id, actorRole: user.role_id,
    payload: { signatureType: type, contentHash: hash },
    ipAddress: meta.ip, userAgent: meta.userAgent,
  });
  return listSignatures(letterId);
}

function listSignatures(letterId) {
  return getDb().prepare(`
    SELECT ds.id, ds.signature_type, ds.content_hash, ds.document_version, ds.algorithm, ds.key_id,
           ds.signed_at, ds.revoked, ds.signer_id, u.first_name || ' ' || u.last_name AS signer_name,
           u.position AS signer_position
    FROM document_signatures ds LEFT JOIN users u ON ds.signer_id = u.id
    WHERE ds.letter_id = ? ORDER BY ds.signed_at ASC
  `).all(letterId);
}

/**
 * Verify every signature on a letter against its current content.
 * Result per signature:
 *   valid            cryptographic signature checks out and content is unchanged
 *   appearance_only  visual signature; content unchanged (not a cryptographic check)
 *   content_changed  content was modified after signing
 *   invalid          cryptographic signature does not verify
 *   revoked          signature was revoked
 */
function verifyLetter(letterId, user, meta = {}) {
  const letter = letterRepo.findById(letterId);
  if (!letter) { const e = new Error('پرونده یافت نشد.'); e.code = 'NOT_FOUND'; throw e; }
  if (!documentService.canViewLetter(user, letter)) { const e = new Error('دسترسی مجاز نیست.'); e.code = 'FORBIDDEN'; throw e; }

  const current = contentHash(letter);
  const key = getSigningKey();
  const pub = crypto.createPublicKey(key.publicKeyPem);
  const rows = listSignatures(letterId);
  const db = getDb();

  const results = rows.map(s => {
    let result;
    if (s.revoked) result = 'revoked';
    else if (s.content_hash !== current) result = 'content_changed';
    else if (s.signature_type === 'visual') result = 'appearance_only';
    else {
      const full = db.prepare('SELECT * FROM document_signatures WHERE id = ?').get(s.id);
      const ok = s.key_id === key.keyId && crypto.verify(null,
        signedPayload({ letterId, hash: full.content_hash, signerId: full.signer_id, signedAt: full.signed_at }),
        pub, Buffer.from(full.signature_value, 'base64'));
      result = ok ? 'valid' : 'invalid';
    }
    db.prepare('INSERT INTO signature_verifications (id, signature_id, result, verified_at) VALUES (?, ?, ?, ?)')
      .run(uuidv4(), s.id, result, new Date().toISOString());
    return { ...s, result };
  });

  auditRepo.record({
    entityType: 'letter', entityId: letterId, action: 'SIGNATURES_VERIFIED', actorId: user.id, actorRole: user.role_id,
    payload: { results: results.map(r => ({ id: r.id, result: r.result })) },
    ipAddress: meta.ip, userAgent: meta.userAgent,
  });
  return { contentHash: current, publicKeyId: key.keyId, signatures: results };
}

function getPublicKey() {
  const key = getSigningKey();
  return { keyId: key.keyId, algorithm: 'Ed25519', publicKeyPem: key.publicKeyPem };
}

module.exports = {
  contentHash,
  saveProfileImage,
  getProfile,
  getProfileImage,
  signLetter,
  listSignatures,
  verifyLetter,
  getPublicKey,
  getSigningKey,
};
