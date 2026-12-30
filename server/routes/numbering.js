'use strict';

const { Router } = require('../http/router');
const router = new Router();
const numberRepo = require('../repo/numberRepo');
const auditRepo = require('../repo/auditRepo');

router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('numbering:read'),
  (req, res) => {
    try {
      const sequences = numberRepo.listAll();
      res.json({ success: true, data: { sequences } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('numbering:read'),
  (req, res) => {
    try {
      const seq = numberRepo.findById(req.params.id);
      if (!seq) return res.status(404).json({ error: 'NOT_FOUND', message: 'دنباله شماره‌گذاری یافت نشد.' });
      res.json({ success: true, data: { sequence: seq } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('numbering:manage'),
  (req, res) => {
    try {
      const seq = numberRepo.create(req.body);
      auditRepo.record({
        entityType: 'numbering_sequence',
        entityId: seq.id,
        action: 'SEQUENCE_CREATED',
        actorId: req.user.id,
        payload: { name: seq.name, type: seq.type },
        ipAddress: req.ip,
      });
      res.status(201).json({ success: true, data: { sequence: seq } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.put('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('numbering:manage'),
  (req, res) => {
    try {
      const seq = numberRepo.update(req.params.id, req.body);
      if (!seq) return res.status(404).json({ error: 'NOT_FOUND', message: 'دنباله یافت نشد.' });
      res.json({ success: true, data: { sequence: seq } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/allocate', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('numbering:manage'),
  (req, res) => {
    try {
      const { year } = req.body;
      const result = numberRepo.allocateNumber(req.params.id, year);
      res.json({ success: true, data: { number: result } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/override', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('numbering:manage'),
  (req, res) => {
    try {
      const { newNumber, reason } = req.body;
      if (!newNumber) return res.status(400).json({ error: 'BAD_REQUEST', message: 'شماره جدید ضروری است.' });
      const result = numberRepo.manualOverride(req.params.id, req.user.id, newNumber, reason);
      auditRepo.record({
        entityType: 'numbering_sequence',
        entityId: req.params.id,
        action: 'SEQUENCE_OVERRIDE',
        actorId: req.user.id,
        payload: { newNumber, reason },
        ipAddress: req.ip,
      });
      res.json({ success: true, data: { result } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
