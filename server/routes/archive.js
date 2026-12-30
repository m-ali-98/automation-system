'use strict';

const { Router } = require('../http/router');
const router = new Router();
const letterRepo = require('../repo/letterRepo');

/**
 * GET /api/archive
 * List archived letters.
 */
router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('archive:read'),
  (req, res) => {
    try {
      const { search, type, page = 1, limit = 50 } = req.query;
      const result = letterRepo.list({
        status: 'archived',
        search, type,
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
 * GET /api/archive/:id
 * Get archived letter detail.
 */
router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('archive:read'),
  (req, res) => {
    try {
      const letter = letterRepo.findById(req.params.id);
      if (!letter) return res.status(404).json({ error: 'NOT_FOUND', message: ' پرونده در بایگانی یافت نشد.' });
      if (letter.status !== 'archived') {
        return res.status(404).json({ error: 'NOT_FOUND', message: ' این پرونده بایگانی نیست.' });
      }
      res.json({ success: true, data: { letter } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
