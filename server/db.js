'use strict';

const sqlite3 = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('./config');

// One connection per process. Stored on globalThis so Next.js route bundles share it.

function getDb() {
  if (globalThis.__acsDb) return globalThis.__acsDb;
  const dbPath = config.database.path;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new sqlite3(dbPath, {
    fileMustExist: false,
    readonly: false,
    native: true,
  });
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  globalThis.__acsDb = db;
  return db;
}

const SCHEMA = `
-- Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  national_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','suspended')),
  role_id TEXT REFERENCES roles(id) ON DELETE SET NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  position TEXT,
  hire_date TEXT,
  avatar_url TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deactivated_at TEXT
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT 0,
  permissions TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  parent_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS correspondence_types (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  requires_registration BOOLEAN NOT NULL DEFAULT 1,
  default_workflow TEXT REFERENCES workflow_definitions(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS status_definitions (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_terminal BOOLEAN NOT NULL DEFAULT 0,
  is_system BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS numbering_sequences (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('incoming','outgoing','internal','department')),
  prefix TEXT NOT NULL DEFAULT '',
  suffix TEXT NOT NULL DEFAULT '',
  padding INTEGER NOT NULL DEFAULT 6,
  year_format TEXT NOT NULL DEFAULT 'solar',
  department_code TEXT,
  annual_reset BOOLEAN NOT NULL DEFAULT 1,
  current_value INTEGER NOT NULL DEFAULT 0,
  last_reset_year INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'outgoing',
  version INTEGER NOT NULL DEFAULT 1,
  subject TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  variables TEXT NOT NULL DEFAULT '[]',
  workflow_binding TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workflow_definitions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'outgoing',
  version INTEGER NOT NULL DEFAULT 1,
  steps_json TEXT NOT NULL DEFAULT '[]',
  conditions_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workflow_instances (
  id TEXT PRIMARY KEY,
  letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE,
  workflow_def_id TEXT NOT NULL REFERENCES workflow_definitions(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','cancelled','suspended')),
  current_step_index INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  cancelled_at TEXT,
  cancellation_reason TEXT,
  delegated_from TEXT,
  finished_step_names TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS workflow_step_instances (
  id TEXT PRIMARY KEY,
  workflow_instance_id TEXT NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
  step_index INTEGER NOT NULL,
  step_type TEXT NOT NULL,
  step_name TEXT NOT NULL,
  assigned_to TEXT NOT NULL,
  assigned_role TEXT,
  assigned_department TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','completed','rejected','skipped','cancelled')),
  decision TEXT,
  comment TEXT,
  completed_at TEXT,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  deadline_at TEXT
);

CREATE TABLE IF NOT EXISTS letters (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('incoming','outgoing','internal','memo','circular','announcement')),
  subject_fa TEXT NOT NULL DEFAULT '',
  subject_en TEXT,
  body_fa TEXT NOT NULL DEFAULT '',
  body_en TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','approved','registered','dispatched','responded','archived','cancelled')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
  confidentiality TEXT NOT NULL DEFAULT 'normal' CHECK(confidentiality IN ('normal','confidential','restricted')),
  thread_id TEXT,
  letter_number TEXT,
  original_number TEXT,
  register_type TEXT CHECK(register_type IN ('incoming','outgoing','internal','none')),
  registration_date TEXT,
  registering_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  sender_name TEXT,
  sender_position TEXT,
  sender_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  recipient_name TEXT,
  recipient_position TEXT,
  recipient_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  cc TEXT,
  bcc TEXT,
  letter_date TEXT,
  receipt_date TEXT,
  dispatch_date TEXT,
  dispatch_method TEXT,
  dispatch_evidence TEXT,
  response_deadline TEXT,
  archive_date TEXT,
  archive_reference TEXT,
  cancellation_reason TEXT,
  cancellation_authority TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  accountable_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  signatory_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reply_to_letter_id TEXT REFERENCES letters(id) ON DELETE SET NULL,
  related_to_letter_id TEXT REFERENCES letters(id) ON DELETE SET NULL,
  continuation_of_letter_id TEXT REFERENCES letters(id) ON DELETE SET NULL,
  reference_numbers TEXT NOT NULL DEFAULT '[]',
  supersedes_letter_id TEXT REFERENCES letters(id) ON DELETE SET NULL,
  amendment_of_letter_id TEXT REFERENCES letters(id) ON DELETE SET NULL,
  primary_attachment_url TEXT,
  scanned_original_url TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  registered_at TEXT
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'refer' CHECK(type IN ('refer','approve','sign','review','dispatch','archive')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','cancelled','rejected')),
  note TEXT,
  deadline_at TEXT,
  completed_at TEXT,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE,
  assigned_to TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'action' CHECK(type IN ('action','approval','signature','review','dispatch','archive','revision')),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','completed','cancelled','overdue')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
  deadline_at TEXT,
  completed_at TEXT,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  completed_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_path TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_role TEXT,
  correlation_id TEXT,
  payload TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_letters_type ON letters(type);
CREATE INDEX IF NOT EXISTS idx_letters_status ON letters(status);
CREATE INDEX IF NOT EXISTS idx_letters_number ON letters(letter_number);
CREATE INDEX IF NOT EXISTS idx_letters_thread ON letters(thread_id);
CREATE INDEX IF NOT EXISTS idx_letters_created_by ON letters(created_by);
CREATE INDEX IF NOT EXISTS idx_letters_recipient ON letters(recipient_name);
CREATE INDEX IF NOT EXISTS idx_letters_date ON letters(letter_date);
CREATE INDEX IF NOT EXISTS idx_letters_creatd_at ON letters(created_at);
CREATE INDEX IF NOT EXISTS idx_workflow_instances_letter ON workflow_instances(letter_id);
CREATE INDEX IF NOT EXISTS idx_workflow_instances_status ON workflow_instances(status);
CREATE INDEX IF NOT EXISTS idx_workflow_step_instWI ON workflow_step_instances(workflow_instance_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_tasks_letter ON tasks(letter_id);
CREATE INDEX IF NOT EXISTS idx_referrals_letter ON referrals(letter_id);
CREATE INDEX IF NOT EXISTS idx_referrals_to ON referrals(to_user_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_events(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at);
`;

const DEFAULT_DATA = `
-- Correspondence types
INSERT OR IGNORE INTO correspondence_types (id, code, name, description, requires_registration, default_workflow) VALUES
('ct-incoming',  'incoming',  'ورودی',        'Correspondence received from external parties', 1, NULL),
('ct-outgoing',  'outgoing',  'خروجی',        'Official correspondence issued to external recipients', 1, 'wd-outgoing'),
('ct-internal',  'internal',  'داخلی',        'Formal communication between employees or departments', 1, NULL),
('ct-memo',      'memo',      'تذکریه',       'Short internal administrative communication', 0, NULL),
('ct-circular',  'circular',  'تعمیم',        'Organization-wide or department-wide instruction', 1, NULL),
('ct-announcement','announcement','اعلامیه',    'General internal notice', 0, NULL);

-- Status definitions
INSERT OR IGNORE INTO status_definitions (id, code, name, display_order, is_terminal) VALUES
('st-draft',      'draft',      'پیش‌نویس',        1, 0),
('st-submitted',  'submitted',  'ارسال شده',       2, 0),
('st-approved',   'approved',   'تایید شده',       3, 0),
('st-registered', 'registered', 'شماره‌گذاری شده', 4, 0),
('st-dispatched', 'dispatched', 'ارسال شده',       5, 0),
('st-responded',  'responded',  'پاسخ داده شده',    6, 0),
('st-archived',   'archived',   'بایگانی شده',     7, 1),
('st-cancelled',  'cancelled',  'لغو شده',         8, 1);

-- Branches
INSERT OR IGNORE INTO branches (id, name, code, address, phone) VALUES
('br-main', 'شعب اصلی', 'MAIN', 'تهران، خیابان ولیعصر', '021-12345678'),
('br-north','شعب شمال', 'NORTH', 'تهران، شمال شهر', '021-87654321');

-- Departments
INSERT OR IGNORE INTO departments (id, name, code, branch_id) VALUES
('dep-exec',     'مدیریت کل',          'EXEC', NULL),
('dep-secret',   'دبیرخانه',            'SEC',  'br-main'),
('dep-finance',  'مدیریت مالی',         'FIN',  'br-main'),
('dep-legal',    'امور حقوقی',           'LEGAL','br-main'),
('dep-hr',       'منابع انسانی',        'HR',   'br-main'),
('dep-tech',     'فناوری اطلاعات',      'IT',   'br-main'),
('dep-sales',    'فروش و بازاریابی',    'SALES','br-main');

-- Roles with permissions
INSERT OR IGNORE INTO roles (id, name, display_name, description, is_system, permissions) VALUES
('role-superadmin',  'superadmin',  'سوپر ادمین',     'Full platform administration',              1, '["user:read","user:create","user:update","user:delete","user:manage_roles","role:read","role:create","role:update","role:delete","letter:read","letter:create","letter:update","letter:delete","letter:submit","letter:approve","letter:reject","letter:register","letter:dispatch","letter:sign","letter:archive","letter:cancel","letter:refer","letter:response","template:read","template:create","template:update","template:delete","template:publish","numbering:read","numbering:manage","workflow:read","workflow:create","workflow:update","workflow:delete","workflow:publish","dashboard:read","inbox:read","inbox:manage","task:read","task:manage","notification:read","notification:manage","audit:read","audit:export","archive:read","archive:manage","system:read","system:config"]'),
('role-admin',       'admin',       'آدمین سیستم',    'System administration and configuration',   1, '["user:read","user:create","user:update","user:delete","user:manage_roles","role:read","role:create","role:update","role:delete","letter:read","letter:create","letter:update","letter:delete","letter:submit","letter:approve","letter:reject","letter:register","letter:dispatch","letter:sign","letter:archive","letter:cancel","letter:refer","letter:response","template:read","template:create","template:update","template:delete","template:publish","numbering:read","numbering:manage","workflow:read","workflow:create","workflow:update","workflow:delete","workflow:publish","dashboard:read","inbox:read","inbox:manage","task:read","task:manage","notification:read","notification:manage","audit:read","audit:export","archive:read","archive:manage","system:read"]'),
('role-secretariat', 'secretariat', 'دبیرخانه',        'Incoming/outgoing registration, numbering, dispatch and ledgers', 1, '["letter:read","letter:create","letter:update","letter:submit","letter:approve","letter:register","letter:dispatch","letter:sign","letter:archive","letter:refer","letter:response","template:read","template:create","template:update","numbering:read","numbering:manage","workflow:read","dashboard:read","inbox:read","inbox:manage","task:read","notification:read","audit:read","archive:read"]'),
('role-executive',   'executive',   'مدیر عالی / رئیس', 'Executive review, approval and authorized signature', 1, '["letter:read","letter:create","letter:update","letter:submit","letter:approve","letter:reject","letter:sign","letter:archive","template:read","workflow:read","dashboard:read","inbox:read","inbox:manage","task:read","notification:read","audit:read"]'),
('role-manager',     'manager',     'مدیر بخش',       'Department correspondence, reviews, approvals and workload', 1, '["letter:read","letter:create","letter:update","letter:submit","letter:approve","letter:reject","letter:sign","letter:archive","template:read","workflow:read","dashboard:read","inbox:read","inbox:manage","task:read","task:manage","notification:read","audit:read"]'),
('role-employee',    'employee',    'کارمند',          'Drafting, assigned correspondence, referrals and tasks', 1, '["letter:read","letter:create","letter:update","letter:submit","letter:archive","template:read","workflow:read","dashboard:read","inbox:read","inbox:manage","task:read","notification:read"]'),
('role-archivist',   'archivist',   'بایگانی‌دار',      'Classification, archival, retention and retrieval', 1, '["letter:read","letter:archive","template:read","dashboard:read","inbox:read","task:read","notification:read","audit:read","archive:read","archive:manage"]'),
('role-auditor',     'auditor',     'حسابرس',          'Read-only access to authorized records and audit evidence', 1, '["letter:read","template:read","dashboard:read","inbox:read","notification:read","audit:read"]');
`;

function initDb() {
  const database = getDb();
  // Run schema
  const statements = SCHEMA.split(';').filter(s => s.trim());
  for (const stmt of statements) {
    try { database.exec(stmt); } catch (e) { /* index may already exist */ }
  }
  // Run default data
  const dataStmts = DEFAULT_DATA.split(';').filter(s => s.trim());
  for (const stmt of dataStmts) {
    try { database.exec(stmt); } catch (e) {
      // ignore duplicate key errors for seed data
    }
  }
  // Schema extensions for documents, versions and signatures
  applyMigrations(database);
  // Register Persian normalization SQL function for search
  try {
    const { registerPersianNormalization } = require('./services/searchService');
    registerPersianNormalization(database);
  } catch (e) { /* function may already exist */ }
  // Seed default users (idempotent)
  seedDefaultUsers(database);
  seedDefaultTemplates(database);
  return database;
}

/**
 * Idempotent schema extensions. Each step is guarded so it can run on every boot.
 */
function applyMigrations(database) {
  const cols = database.prepare('PRAGMA table_info(attachments)').all().map(c => c.name);
  const addCol = (name, ddl) => { if (!cols.includes(name)) database.exec(`ALTER TABLE attachments ADD COLUMN ${name} ${ddl}`); };
  addCol('version', 'INTEGER NOT NULL DEFAULT 1');
  addCol('checksum', 'TEXT');
  addCol('category', "TEXT NOT NULL DEFAULT 'supporting'");
  addCol('is_deleted', 'INTEGER NOT NULL DEFAULT 0');

  database.exec(`CREATE TABLE IF NOT EXISTS document_versions (
    id TEXT PRIMARY KEY,
    attachment_id TEXT NOT NULL REFERENCES attachments(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    checksum TEXT NOT NULL,
    uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(attachment_id, version)
  )`);
  database.exec(`CREATE TABLE IF NOT EXISTS signature_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    image_path TEXT NOT NULL,
    image_checksum TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  database.exec(`CREATE TABLE IF NOT EXISTS document_signatures (
    id TEXT PRIMARY KEY,
    letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE,
    signer_id TEXT NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    signature_type TEXT NOT NULL CHECK(signature_type IN ('visual','cryptographic')),
    content_hash TEXT NOT NULL,
    document_version TEXT NOT NULL,
    signature_value TEXT,
    algorithm TEXT,
    key_id TEXT,
    signed_at TEXT NOT NULL DEFAULT (datetime('now')),
    revoked INTEGER NOT NULL DEFAULT 0
  )`);
  database.exec(`CREATE TABLE IF NOT EXISTS signature_verifications (
    id TEXT PRIMARY KEY,
    signature_id TEXT NOT NULL REFERENCES document_signatures(id) ON DELETE CASCADE,
    result TEXT NOT NULL,
    verified_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
}

// Standard Persian letter templates (idempotent, keyed by unique code)
function seedDefaultTemplates(database) {
  const rows = [
    ['TPL-OUT-GEN', 'نامه اداری عمومی', 'نامه اداری عمومی برای مکاتبات برون‌سازمانی', 'outgoing',
      'موضوع: ', '<p>با سلام و احترام،</p><p>[متن نامه]</p><p>با تشکر</p>'],
    ['TPL-INT-MEMO', 'یادداشت داخلی', 'یادداشت داخلی برای هماهنگی واحدها', 'internal',
      'موضوع: ', '<p>با سلام،</p><p>[شرح یادداشت]</p><p>لطفاً اقدام لازم را انجام دهید.</p>'],
    ['TPL-ANN', 'اطلاعیه', 'اطلاعیه عمومی سازمان', 'announcement',
      'اطلاعیه: ', '<p>به اطلاع همکاران محترم می‌رساند:</p><p>[متن اطلاعیه]</p>'],
  ];
  const stmt = database.prepare(`INSERT OR IGNORE INTO templates (id, name, code, description, type, version, subject, content, variables, is_active, is_published)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?, '[]', 1, 1)`);
  for (const [code, name, desc, type, subject, content] of rows) {
    stmt.run('tpl-' + code.toLowerCase(), name, code, desc, type, subject, content);
  }
}

function seedDefaultUsers(database) {
  const bcrypt = require('bcryptjs');
  const { v4: uuidv4 } = require('uuid');
  const rounds = require('./config').bcrypt.rounds;
  const defaults = [
    { username: 'admin', password: 'admin123', firstName: 'مدیر', lastName: 'سیستم', roleId: 'role-superadmin', branchId: 'br-main', departmentId: 'dep-secret', position: 'مدیر سیستم' },
    { username: 'secretariat', password: 'secretariat123', firstName: 'کارشناس', lastName: 'دبیرخانه', roleId: 'role-secretariat', branchId: 'br-main', departmentId: 'dep-secret', position: 'کارشناس دبیرخانه' },
    { username: 'manager', password: 'manager123', firstName: 'مدیر', lastName: 'بخش', roleId: 'role-manager', branchId: 'br-main', departmentId: 'dep-finance', position: 'مدیر بخش مالی' },
  ];
  const now = new Date().toISOString();
  for (const u of defaults) {
    const existing = database.prepare('SELECT id FROM users WHERE username = ?').get(u.username);
    if (existing) continue;
    const hash = bcrypt.hashSync(u.password, rounds);
    database.prepare(
      'INSERT INTO users (id, username, password_hash, first_name, last_name, email, status, role_id, branch_id, department_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(uuidv4(), u.username, hash, u.firstName, u.lastName, u.username + '@org.local', 'active', u.roleId, u.branchId, u.departmentId, u.position, now, now);
  }
}

function resetDb() {
  if (globalThis.__acsDb) {
    globalThis.__acsDb.close();
    globalThis.__acsDb = null;
  }
  const dbPath = config.database.path;
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(config.upload.dir)) fs.mkdirSync(config.upload.dir, { recursive: true });
  return initDb();
}

module.exports = { getDb, initDb, resetDb };
