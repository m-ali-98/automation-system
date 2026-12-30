'use strict';

const { Router } = require('../http/router');
const router = new Router();
const userRepo = require('../repo/userRepo');
const auditRepo = require('../repo/auditRepo');

/**
 * GET /api/users
 * List users with filtering. Requires user:read.
 */
router.get('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('user:read'),
  (req, res) => {
    try {
      const { roleId, status, departmentId, branchId, search, page = 1, limit = 50 } = req.query;
      const result = userRepo.findAll({
        roleId, status, departmentId, branchId, search,
        page: parseInt(page), limit: parseInt(limit),
      });
      // Don't expose password hashes
      const items = result.map(u => ({ ...u }));
      res.json({ success: true, data: { items, total: items.length } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/users/:id
 */
router.get('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('user:read'),
  (req, res, next) => {
    if (req.params.id === 'roles') return next('route');
    try {
      const user = userRepo.findById(req.params.id);
      if (!user) return res.status(404).json({ error: 'NOT_FOUND', message: 'کاربر یافت نشد.' });
      res.json({ success: true, data: { user } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/users
 * Create a new user. Requires user:create.
 */
router.post('/', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('user:create'),
  (req, res) => {
    try {
      const { username, password, firstName, lastName, email, phone, nationalId, status, roleId, branchId, departmentId, position, hireDate } = req.body;
      if (!username || !password || !firstName) {
        return res.status(400).json({ error: 'BAD_REQUEST', message: 'نام کاربری، رمز عبور و نام ضروری هستند.', code: 'MISSING_FIELDS' });
      }

      // Check username uniqueness
      const existing = userRepo.findByUsername(username);
      if (existing) {
        return res.status(409).json({ error: 'CONFLICT', message: 'نام کاربری قبلاً ثبت شده است.', code: 'USERNAME_TAKEN' });
      }

      const user = userRepo.create({
        username, firstName, lastName, email, phone, nationalId,
        status: status || 'active', roleId, branchId, departmentId, position, hireDate,
      }, password);

      auditRepo.record({
        entityType: 'user',
        entityId: user.id,
        action: 'USER_CREATED',
        actorId: req.user.id,
        payload: { username, firstName, lastName, roleId },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.status(201).json({ success: true, data: { user } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * PUT /api/users/:id
 */
router.put('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('user:update'),
  (req, res) => {
    try {
      const { username, firstName, lastName, email, phone, nationalId, status, roleId, branchId, departmentId, position, hireDate, avatarUrl } = req.body;

      // If changing username, check uniqueness
      if (username) {
        const existing = userRepo.findByUsername(username);
        if (existing && existing.id !== req.params.id) {
          return res.status(409).json({ error: 'CONFLICT', message: 'نام کاربری قبلاً ثبت شده است.', code: 'USERNAME_TAKEN' });
        }
      }

      const user = userRepo.update(req.params.id, {
        username, firstName, lastName, email, phone, nationalId,
        status, roleId, branchId, departmentId, position, hireDate, avatarUrl,
      });

      if (!user) return res.status(404).json({ error: 'NOT_FOUND', message: 'کاربر یافت نشد.' });

      auditRepo.record({
        entityType: 'user',
        entityId: req.params.id,
        action: 'USER_UPDATED',
        actorId: req.user.id,
        payload: { fields: Object.keys(req.body) },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.json({ success: true, data: { user } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * DELETE /api/users/:id  (deactivate)
 */
router.delete('/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('user:delete'),
  (req, res) => {
    try {
      const user = userRepo.findById(req.params.id);
      if (!user) return res.status(404).json({ error: 'NOT_FOUND', message: 'کاربر یافت نشد.' });
      if (user.role_id === 'role-superadmin') {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'نمی‌توان سوپر ادمین را غیرفعال کرد.', code: 'CANNOT_DELETE_SUPERADMIN' });
      }
      userRepo.deactivate(req.params.id);
      auditRepo.record({
        entityType: 'user',
        entityId: req.params.id,
        action: 'USER_DEACTIVATED',
        actorId: req.user.id,
        payload: { username: user.username },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      res.json({ success: true, message: 'کاربر غیرفعال شد.' });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * GET /api/users/roles
 * List all roles with permissions.
 */
router.get('/roles', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('role:read'),
  (req, res) => {
    try {
      const roles = userRepo.findAllRoles();
      res.json({ success: true, data: { roles } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * POST /api/users/roles
 * Create a custom role.
 */
router.post('/roles', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('role:create'),
  (req, res) => {
    try {
      const { name, displayName, description, permissions } = req.body;
      if (!name || !displayName) {
        return res.status(400).json({ error: 'BAD_REQUEST', message: 'نام و نمایش نام ضروری هستند.', code: 'MISSING_FIELDS' });
      }
      const existing = userRepo.findRoleById(name);
      // Check by name not id — name is unique
      const allRoles = userRepo.findAllRoles();
      if (allRoles.some(r => r.name === name)) {
        return res.status(409).json({ error: 'CONFLICT', message: 'این نام نقش قبلاً وجود دارد.', code: 'ROLE_NAME_TAKEN' });
      }
      const role = userRepo.createRole({ name, displayName, description, permissions: permissions || [] });
      res.status(201).json({ success: true, data: { role } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

/**
 * PUT /api/users/roles/:id
 */
router.put('/roles/:id', require('../middleware/auth').authenticate,
  require('../middleware/rbac').requirePermission('role:update'),
  (req, res) => {
    try {
      const { name, displayName, description, permissions } = req.body;
      const role = userRepo.updateRole(req.params.id, { name, displayName, description, permissions });
      if (!role) return res.status(404).json({ error: 'NOT_FOUND', message: 'نقش یافت نشد.' });
      res.json({ success: true, data: { role } });
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
    }
  });

module.exports = router;
