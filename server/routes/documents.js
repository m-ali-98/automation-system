'use strict';

/**
 * Documents, attachments, versions and signatures.
 * Mounted at /api, so paths below are relative to /api.
 */

const { Router } = require('../http/router');
const router = new Router();
const { authenticate } = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const documentService = require('../services/documentService');
const signatureService = require('../services/signatureService');

const ERROR_STATUS = {
  NOT_FOUND: 404, FORBIDDEN: 403, LETTER_LOCKED: 409, DUPLICATE: 409, NO_SIGNATURE_PROFILE: 409,
  FILE_TOO_LARGE: 413, FILE_TYPE_NOT_ALLOWED: 415, FILE_MISSING: 400, FILE_EMPTY: 400, VALIDATION: 400,
  CHECKSUM_MISMATCH: 500,
};

function fail(res, err) {
  const status = ERROR_STATUS[err.code] || 500;
  const code = err.code || 'INTERNAL_ERROR';
  res.status(status).json({ error: status === 500 ? 'INTERNAL_ERROR' : code, message: err.message, code });
}

const meta = req => ({ ip: req.ip, userAgent: req.headers['user-agent'] });

// ─── Letter attachments ───────────────────────────────────────────────

router.get('/letters/:id/attachments', authenticate, requirePermission('letter:read'), (req, res) => {
  try {
    const letter = require('../repo/letterRepo').findById(req.params.id);
    if (!letter || !documentService.canViewLetter(req.user, letter)) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'پرونده یافت نشد.', code: 'NOT_FOUND' });
    }
    res.json({ success: true, data: { items: documentService.listAttachments(req.params.id) } });
  } catch (err) { fail(res, err); }
});

router.post('/letters/:id/attachments', authenticate, requirePermission('letter:update'), (req, res) => {
  try {
    const att = documentService.addAttachment(req.params.id, req.body || {}, req.user, meta(req));
    res.status(201).json({ success: true, data: { attachment: att } });
  } catch (err) { fail(res, err); }
});

router.get('/attachments/:id/versions', authenticate, requirePermission('letter:read'), (req, res) => {
  try {
    const att = documentService.getAttachment(req.params.id);
    const letter = att && require('../repo/letterRepo').findById(att.letter_id);
    if (!att || !documentService.canViewLetter(req.user, letter)) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'پیوست یافت نشد.', code: 'NOT_FOUND' });
    }
    res.json({ success: true, data: { items: documentService.listVersions(req.params.id) } });
  } catch (err) { fail(res, err); }
});

router.post('/attachments/:id/versions', authenticate, requirePermission('letter:update'), (req, res) => {
  try {
    const att = documentService.addVersion(req.params.id, req.body || {}, req.user, meta(req));
    res.status(201).json({ success: true, data: { attachment: att } });
  } catch (err) { fail(res, err); }
});

// Download a file (current or a given ?version=n). Uses the Authorization header, never a URL token.
router.get('/attachments/:id/download', authenticate, requirePermission('letter:read'), (req, res) => {
  try {
    const f = documentService.getFileForDownload(req.params.id, req.user, req.query.version);
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.filename)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Document-Checksum', f.checksum);
    res.sendFile(f.path, { headers: { 'Content-Type': f.mime } });
  } catch (err) { fail(res, err); }
});

// ─── Signature profile (visual) ───────────────────────────────────────

router.get('/signatures/profile', authenticate, (req, res) => {
  res.json({ success: true, data: { profile: signatureService.getProfile(req.user.id) } });
});

router.put('/signatures/profile', authenticate, requirePermission('letter:sign'), (req, res) => {
  try {
    const profile = signatureService.saveProfileImage(req.user, req.body || {});
    res.json({ success: true, data: { profile } });
  } catch (err) { fail(res, err); }
});

router.get('/signatures/profile/image', authenticate, (req, res) => {
  const img = signatureService.getProfileImage(req.user.id);
  if (!img) return res.status(404).json({ error: 'NOT_FOUND', message: 'تصویر امضا یافت نشد.', code: 'NOT_FOUND' });
  res.setHeader('Content-Type', img.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(img.path);
});

// Signer's visual signature image, for printing signed letters. Requires letter:read.
router.get('/signatures/users/:userId/image', authenticate, requirePermission('letter:read'), (req, res) => {
  const img = signatureService.getProfileImage(req.params.userId);
  if (!img) return res.status(404).json({ error: 'NOT_FOUND', message: 'تصویر امضا یافت نشد.', code: 'NOT_FOUND' });
  res.setHeader('Content-Type', img.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(img.path);
});

// ─── Letter signatures ────────────────────────────────────────────────

router.get('/letters/:id/signatures', authenticate, requirePermission('letter:read'), (req, res) => {
  try {
    const letter = require('../repo/letterRepo').findById(req.params.id);
    if (!letter || !documentService.canViewLetter(req.user, letter)) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'پرونده یافت نشد.', code: 'NOT_FOUND' });
    }
    res.json({ success: true, data: { items: signatureService.listSignatures(req.params.id) } });
  } catch (err) { fail(res, err); }
});

router.post('/letters/:id/signatures', authenticate, requirePermission('letter:sign'), (req, res) => {
  try {
    const items = signatureService.signLetter(req.params.id, req.user, req.body && req.body.type, meta(req));
    res.status(201).json({ success: true, data: { items } });
  } catch (err) { fail(res, err); }
});

router.post('/letters/:id/signatures/verify', authenticate, requirePermission('letter:read'), (req, res) => {
  try {
    res.json({ success: true, data: signatureService.verifyLetter(req.params.id, req.user, meta(req)) });
  } catch (err) { fail(res, err); }
});

// Public verification key (safe to share; lets anyone verify signatures offline).
router.get('/signatures/public-key', authenticate, (req, res) => {
  res.json({ success: true, data: signatureService.getPublicKey() });
});

module.exports = router;
