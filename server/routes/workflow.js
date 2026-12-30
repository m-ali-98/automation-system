'use strict';

const { Router } = require('../http/router');
const router = new Router();
const workflowService = require('../services/workflowService');

/**
 * GET /api/workflows
 * List workflow definitions.
 */
router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:read'),
  (req, res) => {
    try {
      const { active, type } = req.query;
      const defs = workflowService.listDefinitions({ active: active !== undefined ? active === 'true' : undefined, type });
      res.json({ success: true, data: { definitions: defs } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/workflows/:id
 */
router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:read'),
  (req, res) => {
    try {
      const def = workflowService.findDefinitionById(req.params.id);
      if (!def) return res.status(404).json({ error: 'NOT_FOUND', message: 'گردش کار یافت نشد.' });
      res.json({ success: true, data: { definition: def } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/workflows
 * Create a workflow definition.
 */
router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:create'),
  (req, res) => {
    try {
      const def = workflowService.createDefinition(req.body, req.user.id, req.ip, req.headers['user-agent']);
      res.status(201).json({ success: true, data: { definition: def } });
    } catch (err) {
      if (err.message.includes('validation')) return res.status(400).json({ error: 'VALIDATION_ERROR', message: err.message, code: 'WORKFLOW_VALIDATION_FAILED' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * PUT /api/workflows/:id
 */
router.put('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:update'),
  (req, res) => {
    try {
      const def = workflowService.updateDefinition(req.params.id, req.body, req.user.id, req.ip, req.headers['user-agent']);
      if (!def) return res.status(404).json({ error: 'NOT_FOUND', message: 'گردش کار یافت نشد.' });
      res.json({ success: true, data: { definition: def } });
    } catch (err) {
      if (err.message.includes('validation')) return res.status(400).json({ error: 'VALIDATION_ERROR', message: err.message, code: 'WORKFLOW_VALIDATION_FAILED' });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/workflows/:id/publish
 */
router.post('/:id/publish', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:publish'),
  (req, res) => {
    try {
      const def = workflowService.publishDefinition(req.params.id, req.user.id, req.ip, req.headers['user-agent']);
      res.json({ success: true, data: { definition: def } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/workflows/:id/deactivate
 */
router.post('/:id/deactivate', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:update'),
  (req, res) => {
    try {
      const def = workflowService.deactivateDefinition(req.params.id, req.user.id, req.ip, req.headers['user-agent']);
      res.json({ success: true, data: { definition: def } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/workflows/instance/:letterId
 * Get workflow instance for a letter.
 */
router.get('/instance/:letterId', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('workflow:read'),
  (req, res) => {
    try {
      const instance = workflowService.findInstanceByLetterId(req.params.letterId);
      if (!instance) return res.json({ success: true, data: { instance: null } });
      res.json({ success: true, data: { instance } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/workflows/steps/:stepId/approve
 * Approve a workflow step.
 */
router.post('/steps/:stepId/approve', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['letter:approve', 'workflow:approve']),
  (req, res) => {
    try {
      const result = workflowService.approveStep(req.params.stepId, req.user.id, req.body.comment, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/workflows/steps/:stepId/reject
 */
router.post('/steps/:stepId/reject', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['letter:reject', 'workflow:approve']),
  (req, res) => {
    try {
      const result = workflowService.rejectStep(req.params.stepId, req.user.id, req.body.reason, req.ip, req.headers['user-agent'], req.user.role_id);
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
