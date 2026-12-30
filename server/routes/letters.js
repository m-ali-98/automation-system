'use strict';

const { Router } = require('../http/router');
const router = new Router();
const letterService = require('../services/letterService');
const auditRepo = require('../repo/auditRepo');

/**
 * GET /api/letters
 * List letters with filtering and pagination.
 */
router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['letter:read', 'letter:read_any']),
  (req, res) => {
    try {
      const {
        type, status, priority, confidentiality,
        fromDate, toDate,
        search, letterNumber,
        senderName, recipientName,
        departmentId, accountableUserId,
        threadId,
        page = 1, limit = 50,
      } = req.query;

      const result = letterService.list({
        type, status, priority, confidentiality,
        fromDate, toDate,
        search, letterNumber,
        senderName, recipientName,
        departmentId, accountableUserId,
        threadId,
        page: parseInt(page), limit: parseInt(limit),
        userId: req.user.id,
        userRoleId: req.user.role_id,
      });

      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/letters/:id
 */
router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:read'),
  (req, res, next) => {
    if (req.params.id === 'unregistered') return next('route');
    try {
      const letter = letterService.findById(req.params.id);
      if (!letter) return res.status(404).json({ error: 'NOT_FOUND', message: 'پرونده یافت نشد.' });

      // Check confidentiality access
      const canReadConfidential = require('../middleware/rbac').canReadConfidential(req.user);
      if (!canReadConfidential && (letter.confidentiality === 'confidential' || letter.confidentiality === 'restricted')) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'دسترسی به این پرونده محدود است.', code: 'CONFIDENTIAL_ACCESS_DENIED' });
      }

      // Get audit trail for this letter
      const auditTrail = auditRepo.findByEntity('letter', req.params.id);

      res.json({
        success: true,
        data: {
          letter: {
            ...letter,
          },
          auditTrail,
        },
      });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters
 * Create a new letter. Requires letter:create.
 */
router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:create'),
  (req, res) => {
    try {
      const letter = letterService.createLetter(req.body, req.user.id, req.ip, req.headers['user-agent']);
      res.status(201).json({ success: true, data: { letter } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * PUT /api/letters/:id
 * Update a letter. Only allowed in draft/submitted status.
 */
router.put('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:update'),
  (req, res) => {
    try {
      const letter = letterService.updateLetter(req.params.id, req.body, req.user.id, req.ip, req.headers['user-agent']);
      if (!letter) return res.status(404).json({ error: 'NOT_FOUND', message: 'پرونده یافت نشد.' });
      res.json({ success: true, data: { letter } });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/submit
 * Submit a letter for workflow.
 */
router.post('/:id/submit', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:submit'),
  (req, res) => {
    try {
      const result = letterService.submitLetter(req.params.id, req.user.id, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: result });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/approve
 * Approve a submitted letter.
 */
router.post('/:id/approve', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:approve'),
  (req, res) => {
    try {
      const letter = letterService.approveLetter(req.params.id, req.user.id, req.body.comment, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/reject
 * Reject a submitted letter.
 */
router.post('/:id/reject', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:reject'),
  (req, res) => {
    try {
      const letter = letterService.rejectLetter(req.params.id, req.user.id, req.body.reason, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/return
 * Return for revision.
 */
router.post('/:id/return', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:reject'),
  (req, res) => {
    try {
      const letter = letterService.returnForRevision(req.params.id, req.user.id, req.body.reason, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/register
 * Register with official number.
 */
router.post('/:id/register', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['letter:register', 'numbering:manage']),
  (req, res) => {
    try {
      const { registerType, sequenceId } = req.body;
      const result = letterService.registerLetter(req.params.id, req.user.id, registerType, req.ip, req.headers['user-agent'], req.user.role_id, sequenceId);
      res.json({ success: true, data: result });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/dispatch
 * Dispatch a registered letter.
 */
router.post('/:id/dispatch', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:dispatch'),
  (req, res) => {
    try {
      const { method, evidence } = req.body;
      const letter = letterService.dispatchLetter(req.params.id, req.user.id, method, evidence, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/respond
 * Link a response letter.
 */
router.post('/:id/respond', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:response'),
  (req, res) => {
    try {
      const { responseLetterId } = req.body;
      const letter = letterService.respondLetter(req.params.id, req.user.id, responseLetterId, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/archive
 * Archive a letter.
 */
router.post('/:id/archive', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:archive'),
  (req, res) => {
    try {
      const { archiveRef } = req.body;
      const letter = letterService.archiveLetter(req.params.id, req.user.id, archiveRef, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/cancel
 * Cancel a letter.
 */
router.post('/:id/cancel', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:cancel'),
  (req, res) => {
    try {
      const { reason, authority } = req.body;
      const letter = letterService.cancelLetter(req.params.id, req.user.id, reason, authority, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: { letter } });
    } catch (err) {
      if (err.message.includes('status')) return res.status(409).json({ error: 'CONFLICT', message: err.message, code: 'INVALID_STATUS_TRANSITION' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/letters/:id/refer
 * Refer a letter to another user.
 */
router.post('/:id/refer', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:refer'),
  (req, res) => {
    try {
      const { toUserId, type, note, deadlineAt } = req.body;
      if (!toUserId) {
        return res.status(400).json({ error: 'BAD_REQUEST', message: 'کاربر مقصد ضروری است.', code: 'MISSING_ASSIGNEE' });
      }
      const result = letterService.referLetter(req.params.id, toUserId, type, note, deadlineAt, req.user.id, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/letters/ledger/:registerType
 * Get a registration ledger.
 */
router.get('/ledger/:registerType', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:read'),
  (req, res) => {
    try {
      const { page = 1, limit = 100 } = req.query;
      const result = letterService.listByRegisterType(req.params.registerType, { page: parseInt(page), limit: parseInt(limit) });
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/letters/unregistered
 * Get letters pending registration.
 */
router.get('/unregistered', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('letter:register'),
  (req, res) => {
    try {
      const { type } = req.query;
      const result = letterService.listUnregistered({ type });
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
