// Jalali (Persian) calendar utilities
// Uses native JavaScript Date for Gregorian conversions
// Correct JDN-based algorithm for Jalali calendar

const MONTH_NAMES = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

// Indexed by Date.getDay(): 0 = Sunday
const WEEKDAY_NAMES = [
  'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'
];

// Calendar arithmetic uses the Persian calendar built into the browser's Intl API.
// Dates are read in Asia/Tehran time, so Gregorian→Jalali matches Iranian offices.
const JALALI_FMT = new Intl.DateTimeFormat('en-u-ca-persian', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran'
});

function partsOf(date) {
  const out = {};
  for (const p of JALALI_FMT.formatToParts(date)) out[p.type] = p.value;
  return { year: parseInt(out.year, 10), month: parseInt(out.month, 10), day: parseInt(out.day, 10) };
}

// ─── Gregorian → Jalali ──────────────────────────────────────
function toJalali(gy, gm, gd) {
  // Noon UTC keeps the calendar day stable in every timezone.
  return partsOf(new Date(Date.UTC(parseInt(gy, 10), parseInt(gm, 10) - 1, parseInt(gd, 10), 12)));
}

// Length of a Jalali month. Esfand is 30 days only when the year is 366 days long.
function daysInMonth(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const start = farvardinOne(jy), next = farvardinOne(jy + 1);
  const days = (Date.UTC(next.year, next.month - 1, next.day) - Date.UTC(start.year, start.month - 1, start.day)) / 86400000;
  return Math.round(days) === 366 ? 30 : 29;
}

function isLeap(jy) {
  return daysInMonth(jy, 12) === 30;
}

// Gregorian date of 1 Farvardin of Jalali year jy (searched near 21 March).
function farvardinOne(jy) {
  const base = Date.UTC(jy + 621, 2, 21, 12);
  for (let delta = -5; delta <= 5; delta++) {
    const d = new Date(base + delta * 86400000);
    const j = partsOf(d);
    if (j.year === jy && j.month === 1 && j.day === 1) {
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    }
  }
  throw new Error('Cannot locate 1 Farvardin ' + jy);
}

// ─── Jalali → Gregorian ──────────────────────────────────────
function fromJalali(jy, jm, jd) {
  const anchor = farvardinOne(jy);
  let offset = jd - 1;
  for (let m = 1; m < jm; m++) offset += daysInMonth(jy, m);
  const d = new Date(Date.UTC(anchor.year, anchor.month - 1, anchor.day, 12) + offset * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

// ─── Formatting ──────────────────────────────────────────────
function formatJalali(jalali, sep) {
  sep = sep || '/';
  const p = (n) => String(n).padStart(2, '0');
  return jalali.year + sep + p(jalali.month) + sep + p(jalali.day);
}

function formatJalaliFull(jalali, opts) {
  opts = opts || {};
  const showY = opts.showYear !== false;
  const showM = opts.showMonth !== false;
  const showD = opts.showDay !== false;
  const mn = MONTH_NAMES[jalali.month - 1] || '';
  const parts = [];
  if (showD) parts.push(String(jalali.day));
  if (showM) parts.push(mn);
  if (showY) parts.push(String(jalali.year));
  return parts.join(' ');
}

function todayJalali() {
  const now = new Date();
  return toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function dateToJalaliDisplay(date) {
  const j = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return formatJalali(j);
}

function dateToJalaliFullDisplay(date) {
  const j = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const wd = WEEKDAY_NAMES[date.getDay()];
  const mn = MONTH_NAMES[j.month - 1] || '';
  return wd + ' - ' + j.day + ' ' + mn + ' ' + String(j.year);
}

function parseJalali(s) {
  const m = s && s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  return { year: parseInt(m[1]), month: parseInt(m[2]), day: parseInt(m[3]) };
}

function shiftJalaliMonth(jalali, delta) {
  let m = jalali.month + delta;
  let y = jalali.year;
  while (m > 12) { m -= 12; y++; }
  while (m < 1)  { m += 12; y--; }
  return { year: y, month: m };
}

// ─── Self-test ───────────────────────────────────────────────
function selfTest() {
  const tests = [
    [2026, 8, 23, 1405, 6, 1],   // 1 Shahrivar 1405 = Aug 23, 2026
    [2026, 8, 22, 1405, 5, 31],  // 31 Mordad 1405 = Aug 22, 2026
    [2024, 1, 1, 1402, 10, 11],  // 11 Dey 1402 = Jan 1, 2024
    [2000, 1, 1, 1378, 10, 11],  // 11 Dey 1378 = Jan 1, 2000
  ];

  let allOk = true;
  for (const t of tests) {
    const [gy, gm, gd, ejy, ejm, ejd] = t;
    const jalali = toJalali(gy, gm, gd);
    const gregorian = fromJalali(jalali.year, jalali.month, jalali.day);
    const match = gregorian.year === gy && gregorian.month === gm && gregorian.day === gd;
    const expMatch = jalali.year === ejy && jalali.month === ejm && jalali.day === ejd;

    if (!match || !expMatch) {
      allOk = false;
      console.error('FAIL: ' + gy + '/' + gm + '/' + gd);
      console.error('  toJalali: (' + jalali.year + ',' + jalali.month + ',' + jalali.day + ') expected (' + ejy + ',' + ejm + ',' + ejd + ')');
      console.error('  fromJalali: (' + gregorian.year + ',' + gregorian.month + ',' + gregorian.day + ') expected (' + gy + ',' + gm + ',' + gd + ')');
    }
  }

  if (allOk) {
    console.log('✓ All Jalali tests passed');
    console.log('  toJalali(2026,8,23) = ' + JSON.stringify(toJalali(2026,8,23)) + ' (expected: {year:1405, month:6, day:1})');
    console.log('  fromJalali(1405,6,1) = ' + JSON.stringify(fromJalali(1405,6,1)) + ' (expected: {year:2026, month:8, day:23})');
    console.log('  today Jalali: ' + JSON.stringify(todayJalali()));
    console.log('  2026-08-23: ' + dateToJalaliDisplay(new Date(2026,7,23)) + ' | ' + dateToJalaliFullDisplay(new Date(2026,7,23)));
  }
  return allOk;
}

// Run self-test when loaded in browser
if (typeof window !== 'undefined') {
  selfTest();
}

// Dual export: browser global + CommonJS
const jalaliUtils = { toJalali, fromJalali, formatJalali, formatJalaliFull, todayJalali,
         dateToJalaliDisplay, dateToJalaliFullDisplay, parseJalali,
         shiftJalaliMonth, isLeap, daysInMonth, MONTH_NAMES, WEEKDAY_NAMES };
if (typeof window !== 'undefined') window.jalaliUtils = jalaliUtils;
if (typeof module !== 'undefined' && module.exports) module.exports = jalaliUtils;
