// Jalali (Persian solar) calendar, built on the Persian calendar that the browser's
// Intl API provides. Dates are read in Asia/Tehran time.

const TZ = 'Asia/Tehran';
const FMT = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: TZ });

function partsOf(date) {
  const out = {};
  for (const p of FMT.formatToParts(date)) out[p.type] = p.value;
  return { year: parseInt(out.year, 10), month: parseInt(out.month, 10), day: parseInt(out.day, 10) };
}

/** Gregorian (y, m, d) → Jalali { year, month, day }. */
export function toJalali(gy, gm, gd) {
  return partsOf(new Date(Date.UTC(gy, gm - 1, gd, 12)));
}

/** Gregorian date of 1 Farvardin of a Jalali year. */
function farvardinOne(jy) {
  const base = Date.UTC(jy + 621, 2, 21, 12);
  for (let delta = -5; delta <= 5; delta++) {
    const d = new Date(base + delta * 86400000);
    const j = partsOf(d);
    if (j.year === jy && j.month === 1 && j.day === 1) return d;
  }
  throw new Error('Cannot locate 1 Farvardin ' + jy);
}

function monthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const days = (farvardinOne(jy + 1) - farvardinOne(jy)) / 86400000;
  return Math.round(days) === 366 ? 30 : 29;
}

/** Jalali (jy, jm, jd) → Gregorian { year, month, day }. */
export function fromJalali(jy, jm, jd) {
  let offset = jd - 1;
  for (let m = 1; m < jm; m++) offset += monthLength(jy, m);
  const d = new Date(farvardinOne(jy).getTime() + offset * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const JALALI_MONTHS = MONTHS;

/** Jalali date for a Date object, read in Tehran time. */
export function jalaliFromDate(date) {
  return partsOf(date);
}
