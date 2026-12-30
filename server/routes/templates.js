'use strict';

const { Router } = require('../http/router');
const router = new Router();
const templateService = require('../services/templateService');

router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:read'),
  (req, res) => {
    try {
      const { type, active, published, page = 1, limit = 50 } = req.query;
      const result = templateService.list({
        type, active: active !== undefined ? active === 'true' : undefined,
        published: published !== undefined ? published === 'true' : undefined,
        page: parseInt(page), limit: parseInt(limit),
      });
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:read'),
  (req, res) => {
    try {
      const tpl = templateService.findById(req.params.id);
      if (!tpl) return res.status(404).json({ error: 'NOT_FOUND', message: 'الگوی یافت نشد.' });
      res.json({ success: true, data: { template: tpl } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:create'),
  (req, res) => {
    try {
      const tpl = templateService.createTemplate(req.body, req.user.id, req.ip, req.headers['user-agent']);
      res.status(201).json({ success: true, data: { template: tpl } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.put('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:update'),
  (req, res) => {
    try {
      const tpl = templateService.updateTemplate(req.params.id, req.body, req.user.id, req.ip, req.headers['user-agent']);
      if (!tpl) return res.status(404).json({ error: 'NOT_FOUND', message: 'الگوی یافت نشد.' });
      res.json({ success: true, data: { template: tpl } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/duplicate', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:create'),
  (req, res) => {
    try {
      const { newCodeSuffix } = req.body;
      const tpl = templateService.duplicateTemplate(req.params.id, req.user.id, newCodeSuffix, req.ip, req.headers['user-agent']);
      if (!tpl) return res.status(404).json({ error: 'NOT_FOUND', message: 'الگوی یافت نشد.' });
      res.json({ success: true, data: { template: tpl } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/publish', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:publish'),
  (req, res) => {
    try {
      const tpl = templateService.publishTemplate(req.params.id, req.user.id, req.ip, req.headers['user-agent']);
      res.json({ success: true, data: { template: tpl } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/deactivate', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:update'),
  (req, res) => {
    try {
      const tpl = templateService.deactivateTemplate(req.params.id, req.user.id, req.ip, req.headers['user-agent']);
      res.json({ success: true, data: { template: tpl } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/render', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('template:read'),
  (req, res) => {
    try {
      const { variables } = req.body;
      const rendered = templateService.renderTemplate(req.params.id, variables || {});
      res.json({ success: true, data: { rendered } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
