'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const { initDb } = require('./db');

// Initialize database
initDb();

const app = express();

// ─── Middleware ─────────────────────────────────────────────────────────

app.use(cors({
  origin: config.cors.origin,
  credentials: config.cors.credentials,
}));
app.use(express.json({ limit: '16mb' }));
app.use(express.urlencoded({ extended: true, limit: '16mb' }));

// Request logging (errors only)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    if (res.statusCode >= 400) {
      console.log(`[${new Date().toISOString()}] ${res.statusCode} ${req.method} ${req.originalUrl} (${ms}ms)`);
    }
  });
  next();
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// ─── API Routes ────────────────────────────────────────────────────────

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const letterRoutes = require('./routes/letters');
const workflowRoutes = require('./routes/workflow');
const templateRoutes = require('./routes/templates');
const numberingRoutes = require('./routes/numbering');
const dashboardRoutes = require('./routes/dashboard');
const searchRoutes = require('./routes/search');
const notificationRoutes = require('./routes/notifications');
const inboxRoutes = require('./routes/inbox');
const taskRoutes = require('./routes/tasks');
const auditRoutes = require('./routes/audit');
const archiveRoutes = require('./routes/archive');

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/letters', letterRoutes);
app.use('/api/workflows', workflowRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/numbering', numberingRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/inbox', inboxRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/archive', archiveRoutes);
app.use('/api/reports', require('./routes/reports'));
app.use('/api', require('./routes/documents'));

// ─── Static files (SPA) ────────────────────────────────────────────────

const rootDir = path.join(__dirname, '..');
app.use('/public', express.static(path.join(rootDir, 'public')));
app.use('/src', express.static(path.join(rootDir, 'src')));

// SPA fallback: serve index.html for non-API routes
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(rootDir, 'index.html'));
});

// ─── Error handler ─────────────────────────────────────────────────────

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'خطای سرور. لطفاً بعداً تلاش کنید.',
    code: 'INTERNAL_ERROR',
  });
});

// ─── Start server ──────────────────────────────────────────────────────

const port = config.port;
const host = config.host;

app.listen(port, host, () => {
  console.log(`Administrative Correspondence System — API v1.0.0`);
  console.log(`Running on http://${host}:${port}`);
  console.log(`Timezone: ${config.timezone} | DB: ${config.database.path}`);
  console.log(`Verify: curl http://localhost:${port}/api/health`);
});

module.exports = app;
