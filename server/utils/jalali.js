/**
 * Jalali (Persian solar) calendar helpers for the server.
 *
 * Conversion uses the ICU Persian calendar bundled with Node, so results match
 * the calendar Iranian offices use. Dates are rendered in Asia/Tehran time.
 * Inputs are Gregorian (year, month 1-12, day). Outputs are Jalali {year, month, day}.
 */
const TZ = 'Asia/Tehran';
const JALALI_FMT = new Intl.DateTimeFormat('en-u-ca-persian', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: TZ,
});

const MONTH_NAMES = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];
const DAY_NAMES = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

function assertGregorian(gy, gm, gd) {
  if (!Number.isInteger(gy) || !Number.isInteger(gm) || !Number.isInteger(gd)
      || gm < 1 || gm > 12 || gd < 1 || gd > 31) {
    throw new Error(`Invalid Gregorian date: ${gy}/${gm}/${gd}`);
  }
}

/** Gregorian (y, m, d) → Jalali { year, month, day }. Noon UTC avoids day-boundary ambiguity. */
function toJalali(gy, gm, gd) {
  gy = parseInt(gy, 10); gm = parseInt(gm, 10); gd = parseInt(gd, 10);
  assertGregorian(gy, gm, gd);
  const date = new Date(Date.UTC(gy, gm - 1, gd, 12));
  const parts = JALALI_FMT.formatToParts(date).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  return { year: parseInt(parts.year, 10), month: parseInt(parts.month, 10), day: parseInt(parts.day, 10) };
}

/** Jalali (jy, jm, jd) → Gregorian { year, month, day }. Anchors on 1 Farvardin, then adds day offsets. */
function fromJalali(jy, jm, jd) {
  jy = parseInt(jy, 10); jm = parseInt(jm, 10); jd = parseInt(jd, 10);
  if (jm < 1 || jm > 12 || jd < 1 || jd > 31) throw new Error(`Invalid Jalali date: ${jy}/${jm}/${jd}`);
  const anchor = farvardinOne(jy);
  let offset = jd - 1;
  for (let m = 1; m < jm; m++) offset += monthLength(jy, m);
  if (jd > monthLength(jy, jm)) throw new Error(`Jalali date does not exist: ${jy}/${jm}/${jd}`);
  const d = new Date(Date.UTC(anchor.year, anchor.month - 1, anchor.day, 12) + offset * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Gregorian date of 1 Farvardin of Jalali year jy (search near 21 March). */
function farvardinOne(jy) {
  const base = Date.UTC(jy + 621, 2, 21, 12);
  for (let delta = -5; delta <= 5; delta++) {
    const d = new Date(base + delta * 86400000);
    const j = toJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (j.year === jy && j.month === 1 && j.day === 1) {
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    }
  }
  throw new Error(`Cannot locate 1 Farvardin ${jy}`);
}

/** Length of a Jalali month. Esfand is 30 days in leap years; leap is measured from the year's own Farvardin dates. */
function monthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const start = farvardinOne(jy);
  const next = farvardinOne(jy + 1);
  const days = Math.round((Date.UTC(next.year, next.month - 1, next.day) - Date.UTC(start.year, start.month - 1, start.day)) / 86400000);
  return days === 366 ? 30 : 29;
}

function toJalaliFromDate(date) {
  const parts = JALALI_FMT.formatToParts(date).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  return { year: parseInt(parts.year, 10), month: parseInt(parts.month, 10), day: parseInt(parts.day, 10) };
}

function fromJalaliToDate(jy, jm, jd) {
  const g = fromJalali(jy, jm, jd);
  return new Date(Date.UTC(g.year, g.month - 1, g.day, 12));
}

/** YYYY/MM/DD with zero-padded month and day. */
function formatJalali(jy, jm, jd) {
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

/** Readable Persian date, e.g. "۱ شهریور ۱۴۰۵" is produced by the frontend; server returns plain digits. */
function formatJalaliPersian(jy, jm, jd) {
  return `${jd} ${MONTH_NAMES[jm - 1] || ''} ${jy}`;
}

function getJalaliMonthName(month) {
  return MONTH_NAMES[month - 1] || '';
}

/** Persian weekday name for a Jalali date (uses the Gregorian weekday of that day). */
function getJalaliDayName(jy, jm, jd) {
  const g = fromJalali(jy, jm, jd);
  const weekday = new Date(Date.UTC(g.year, g.month - 1, g.day, 12)).getUTCDay(); // 0 = Sunday
  return DAY_NAMES[weekday];
}

function isJalaliLeap(jy) {
  return monthLength(jy, 12) === 30;
}

function daysInJalaliMonth(jy, jm) {
  if (jm < 1 || jm > 12) throw new Error(`Invalid Jalali month: ${jm}`);
  return monthLength(jy, jm);
}

module.exports = {
  toJalali,
  fromJalali,
  toJalaliFromDate,
  fromJalaliToDate,
  formatJalali,
  formatJalaliPersian,
  getJalaliMonthName,
  getJalaliDayName,
  isJalaliLeap,
  daysInJalaliMonth,
};
