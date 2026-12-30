'use strict';

const { Router } = require('../http/router');
const router = new Router();
const notificationRepo = require('../repo/inboxRepo');

router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('notification:read'),
  (req, res) => {
    try {
      const { isRead, page = 1, limit = 20 } = req.query;
      const result = notificationRepo.listNotifications(req.user.id, {
        isRead: isRead ? isRead === 'true' : undefined,
        page: parseInt(page), limit: parseInt(limit),
      });
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.get('/unread-count', require('../middleware/auth').authenticate,
  (req, res) => {
    try {
      const count = notificationRepo.countUnreadNotifications(req.user.id);
      res.json({ success: true, data: { count } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/:id/read', require('../middleware/auth').authenticate,
  (req, res) => {
    try {
      notificationRepo.markNotificationRead(req.params.id, req.user.id);
      res.json({ success: true, message: 'اشعار خوانده شد.' });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

router.post('/read-all', require('../middleware/auth').authenticate,
  (req, res) => {
    try {
      notificationRepo.markAllNotificationsRead(req.user.id);
      res.json({ success: true, message: 'همه چت خوانده شد.' });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
