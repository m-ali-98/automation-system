'use strict';

const path = require('path');

// Data lives under the project root (the directory Next.js runs from), not under __dirname:
// bundlers rewrite __dirname during `next build`.
const ROOT = process.env.APP_ROOT || process.cwd();

module.exports = {
  port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  host: process.env.HOST || '0.0.0.0',

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    accessExpiration: process.env.JWT_ACCESS_EXPIRY || '24h',
    refreshExpiration: process.env.JWT_REFRESH_EXPIRY || '30d',
  },

  bcrypt: {
    rounds: parseInt(process.env.BCRYPT_ROUNDS || '10', 10),
  },


  database: {
    path: process.env.DB_PATH || path.join(ROOT, 'data', 'app.db'),
  },

  upload: {
    dir: process.env.UPLOAD_DIR || path.join(ROOT, 'data', 'uploads'),
    maxSize: parseInt(process.env.UPLOAD_MAX_SIZE || '10485760', 10), // 10 MB
    allowedTypes: [
      'image/jpeg', 'image/png', 'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ],
  },

  signing: {
    keyDir: process.env.KEYS_DIR || path.join(ROOT, 'data', 'keys'),
  },

  timezone: process.env.TIMEZONE || 'Asia/Tehran',
  lang: 'fa',
};
