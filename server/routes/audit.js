'use strict';

const { Router } = require('../http/router');
const router = new Router();
const auditRepo = require('../repo/auditRepo');

router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['audit:read', 'audit:read_any']),
  (req, res) => {
    try {
      const { entityType, entityId, action, actorId, fromDate, toDate, page = 1, limit = 100 } = req.query;
      const result = auditRepo.list({
        entityType, entityId, action, actorId,
        fromDate, toDate,
        page: parseInt(page), limit: parseInt(limit),
        userId: req.user.id,
        userRoleId: req.user.role_id,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.get('/entity/:entityType/:entityId', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['audit:read', 'audit:read_any']),
  (req, res) => {
    try {
      const events = auditRepo.findByEntity(req.params.entityType, req.params.entityId);
      res.json({ success: true, data: { events } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
