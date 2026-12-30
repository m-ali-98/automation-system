'use strict';

const { Router } = require('../http/router');
const router = new Router();
const searchService = require('../services/searchService');

/**
 * POST /api/search
 * Persian-normalized search across letters.
 */
router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('dashboard:read'),
  (req, res) => {
    try {
      const {
        query, type, status,
        fromDate, toDate,
        senderName, recipientName,
        departmentId,
        page = 1, limit = 50,
      } = req.body;

      const result = searchService.searchLetters({
        query,
        type, status,
        fromDate, toDate,
        senderName, recipientName,
        departmentId,
        userId: req.user.id,
        userRoleId: req.user.role_id,
        page: parseInt(page), limit: parseInt(limit),
      });

      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
