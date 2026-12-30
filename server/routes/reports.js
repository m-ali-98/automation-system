/**
 * Operational reports. Every query reuses the correspondence list's
 * authorization scope (letter:read / letter:read_any), so a report never
 * shows letters the caller could not open.
 */
const { Router } = require('../http/router');
const router = new Router();
const { authenticate } = require('../middleware/auth');
const { requireAnyPermission } = require('../middleware/rbac');
const letterService = require('../services/letterService');
const jalali = require('../utils/jalali');

/** Jalali YYYY/MM/DD in Asia/Tehran for a stored UTC timestamp. */
function toJalaliDisplay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const j = jalali.toJalaliFromDate(d);
  return jalali.formatJalali(j.year, j.month, j.day);
}

const READ = requireAnyPermission(['letter:read', 'letter:read_any']);
const MAX_ROWS = 5000;

const TYPE_FA = { incoming: 'وارده', outgoing: 'صادره', internal: 'داخلی', memo: 'یادداشت', circular: 'بخش‌نامه', announcement: 'اطلاعیه' };
const STATUS_FA = {
  draft: 'پیش‌نویس', submitted: 'ارسال‌شده', approved: 'تأییدشده', registered: 'ثبت‌شده',
  dispatched: 'ارسال‌شده به مقصد', responded: 'پاسخ داده‌شده', archived: 'بایگانی‌شده', cancelled: 'لغوشده',
};

function scopedLetters(req) {
  const q = req.query;
  const result = letterService.list({
    type: q.type, status: q.status, fromDate: q.fromDate, toDate: q.toDate,
    departmentId: q.departmentId,
    page: 1, limit: MAX_ROWS,
    userId: req.user.id, userRoleId: req.user.role_id,
  });
  return Array.isArray(result) ? result : (result.items || []);
}

function countBy(rows, key) {
  const out = {};
  for (const r of rows) { const k = r[key] || 'unknown'; out[k] = (out[k] || 0) + 1; }
  return out;
}

/** GET /api/reports/correspondence — counts for the filtered, authorized set. */
router.get('/correspondence', authenticate, READ, (req, res) => {
  try {
    const rows = scopedLetters(req);
    const overdue = rows.filter(r => r.deadline_at && new Date(r.deadline_at) < new Date()
      && !['archived', 'cancelled', 'responded'].includes(r.status)).length;
    res.json({
      success: true,
      data: {
        total: rows.length,
        byStatus: countBy(rows, 'status'),
        byType: countBy(rows, 'type'),
        overdue,
        truncated: rows.length >= MAX_ROWS,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message, code: 'INTERNAL_ERROR' });
  }
});

/** GET /api/reports/correspondence/export?format=csv — same filters, UTF-8 BOM, Jalali dates. */
router.get('/correspondence/export', authenticate, READ, (req, res) => {
  if ((req.query.format || 'csv') !== 'csv') {
    return res.status(400).json({ error: 'BAD_REQUEST', message: 'قالب خروجی پشتیبانی نمی‌شود.', code: 'UNSUPPORTED_FORMAT' });
  }
  try {
    const rows = scopedLetters(req);
    const header = ['شماره', 'نوع', 'موضوع', 'فرستنده', 'گیرنده', 'وضعیت', 'تاریخ ایجاد'];
    const lines = [header, ...rows.map(l => [
      l.letter_number || '', TYPE_FA[l.type] || l.type, l.subject_fa || '', l.sender_name || '',
      l.recipient_name || '', STATUS_FA[l.status] || l.status, toJalaliDisplay(l.created_at),
    ])];
    const csv = '\uFEFF' + lines.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="correspondence.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message, code: 'INTERNAL_ERROR' });
  }
});

module.exports = router;
