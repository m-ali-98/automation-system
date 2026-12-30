'use strict';

const { Router } = require('../http/router');
const router = new Router();
const taskRepo = require('../repo/taskRepo');

router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('task:read'),
  (req, res) => {
    try {
      const { assignedTo, status, type, letterId, page = 1, limit = 50 } = req.query;
      const result = taskRepo.list({
        assignedTo: assignedTo || req.user.id,
        status, type, letterId,
        page: parseInt(page), limit: parseInt(limit),
      });
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('task:read'),
  (req, res) => {
    try {
      const task = taskRepo.findById(req.params.id);
      if (!task) return res.status(404).json({ error: 'NOT_FOUND', message: 'وظیفه یافت نشد.' });
      res.json({ success: true, data: { task } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('task:manage'),
  (req, res) => {
    try {
      const task = taskRepo.create({ ...req.body, assignedBy: req.user.id });
      res.status(201).json({ success: true, data: { task } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/complete', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('task:manage'),
  (req, res) => {
    try {
      const { note } = req.body;
      const task = taskRepo.completeTask(req.params.id, req.user.id, note);
      res.json({ success: true, data: { task } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/cancel', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('task:manage'),
  (req, res) => {
    try {
      const { reason } = req.body;
      const task = taskRepo.cancelTask(req.params.id, req.user.id, reason);
      res.json({ success: true, data: { task } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
