'use strict';

const { Router } = require('../http/router');
const router = new Router();
const dashboardService = require('../services/dashboardService');

/**
 * GET /api/dashboard
 * Get role-appropriate dashboard data.
 */
router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('dashboard:read'),
  (req, res) => {
    try {
      const dashboard = dashboardService.getDashboard(
        req.user.id,
        req.user.role_id,
        req.user.department_id,
        req.user.branch_id,
      );
      res.json({ success: true, data: dashboard });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/dashboard/management
 * Management summary with filters.
 */
router.get('/management', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requireAnyPermission(['dashboard:read_management', 'dashboard:read']),
  (req, res) => {
    try {
      const { fromDate, toDate, type, departmentId } = req.query;
      const summary = dashboardService.getManagementSummary({ fromDate, toDate, type, departmentId });
      res.json({ success: true, data: summary });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
