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

// Jalali leap year: (year-1) % 33 ∈ {1,5,9,13,17,22,26,30}
function isLeap(jy) {
  const pos = (jy - 1) % 33;
  return pos === 1 || pos === 5 || pos === 9 || pos === 13 ||
         pos === 17 || pos === 22 || pos === 26 || pos === 30;
}

function daysInMonth(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isLeap(jy) ? 30 : 29; // Esfand
}

// ─── Gregorian → Jalali ──────────────────────────────────────
// Uses verified JD-based algorithm
function toJalali(gy, gm, gd) {
  // Convert Gregorian to Julian Day Number using well-tested formula
  const y2 = gm <= 2 ? gy - 1 : gy;
  const m2 = gm <= 2 ? gm + 12 : gm;
  const A = Math.floor(y2 / 100);
  const B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (y2 + 4716)) +
             Math.floor(30.6001 * (m2 + 1)) + gd + B - 1524;

  // Julian Day Number for 1 Farvardin 1 (Jalali epoch)
  const JDPERSIAN = 1948320;

  let days = jd - JDPERSIAN;  // days from Persian epoch
  if (days < 0) return { year: 1, month: 1, day: 1 };

  let jy = 1;
  for (;; jy++) {
    const ydays = isLeap(jy) ? 366 : 365;
    if (days < ydays) break;
    days -= ydays;
  }

  let jm = 1;
  for (; jm <= 12; jm++) {
    const md = daysInMonth(jy, jm);
    if (days < md) break;
    days -= md;
  }
  return { year: jy, month: jm, day: days + 1 };
}

// ─── Jalali → Gregorian ──────────────────────────────────────
// Uses native JavaScript Date for reliable Gregorian conversion
function fromJalali(jy, jm, jd2) {
  // Calculate days from Persian epoch to this Jalali date
  let days = 0;
  for (let y = 1; y < jy; y++) {
    days += isLeap(y) ? 366 : 365;
  }
  for (let m = 1; m < jm; m++) {
    days += daysInMonth(jy, m);
  }
  days += jd2 - 1;  // 0-indexed

  // Add Persian epoch JD to get Julian Day Number
  const JDPERSIAN = 1948320;
  const jdG = days + JDPERSIAN;

  // Convert JD to Date using Unix epoch offset
  // JD 2440587.5 = Jan 1, 1970 00:00:00 UTC (Unix epoch)
  const unixMillis = (jdG - 2440587.5) * 86400000;
  const date = new Date(unixMillis);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate()
  };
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
