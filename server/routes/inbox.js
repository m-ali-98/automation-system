'use strict';

const { Router } = require('../http/router');
const router = new Router();
const inboxRepo = require('../repo/inboxRepo');
const taskRepo = require('../repo/taskRepo');
const letterRepo = require('../repo/letterRepo');

/**
 * GET /api/inbox
 * Get user's inbox (referrals + tasks + pending workflow steps).
 */
router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('inbox:read'),
  (req, res) => {
    try {
      const { type, status } = req.query;
      const items = inboxRepo.getInbox(req.user.id, {
        type: type || undefined,
        status: status || undefined,
      });
      res.json({ success: true, data: { items } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/inbox/:itemId/complete
 * Complete a referral or mark a task as done.
 */
router.post('/:itemId/complete', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('inbox:manage'),
  (req, res) => {
    try {
      const itemId = req.params.itemId;
      const { note } = req.body;

      // Find the item first to determine its type
      const referrals = inboxRepo.listReferralsForUser(req.user.id);
      const referral = referrals.find(r => r.id === itemId);
      if (referral) {
        // Complete referral
        const database = require('../db').getDb();
        database.prepare(`
          UPDATE referrals SET status = 'completed', completed_at = datetime('now'), completed_by = ? WHERE id = ?
        `).run(req.user.id, itemId);
        // Also update linked task
        taskRepo.completeTask(referral.letter_id + '-task', req.user.id, note);
        return res.json({ success: true, message: 'ارجاعیه انجام شد.' });
      }

      const tasks = taskRepo.list({ assignedTo: req.user.id });
      const task = tasks.items.find(t => t.id === itemId);
      if (task) {
        taskRepo.completeTask(itemId, req.user.id, note);
        res.json({ success: true, message: 'وظیفه انجام شد.', task: taskRepo.findById(itemId) });
        return;
      }

      res.status(404).json({ error: 'NOT_FOUND', message: 'مورد یافت نشد.' });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
