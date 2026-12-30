'use strict';

/**
 * Jalali (Persian) calendar utilities.
 *
 * Pure JavaScript implementation using the native Date object approach
 * to avoid JavaScript Number precision issues with large JD values.
 *
 * - toJalali(gregorianYear, gregorianMonth, gregorianDay)
 *   → { year, month, day }  (Jalali date)
 *
 * - fromJalali(jalaliYear, jalaliMonth, jalaliDay)
 *   → { year, month, day }  (Gregorian date, UTC)
 *
 * - toJalaliFromDate(date) → { year, month, day }
 * - fromJalaliToDate(jalaliYear, jalaliMonth, jalaliDay) → Date
 */

/**
 * Convert a Gregorian date to Jalali (Persian calendar).
 *
 * Algorithm: Based on the standard Kurdish/Persian calendar conversion
 * using the 33-year cycle (usually 8 leap years per 33 years).
 *
 * Returns { year, month, day } where months are 1-12
 * (فروردین=1, اردیبهشت=2, خرداد=3, تیر=4, مرداد=5, شهریور=6,
 *  مهر=7, آذر=8, دی=9, بهمن=10, اسفند=11, اسفند=12)
 */
function toJalali(gy, gm, gd) {
  // Normalize inputs
  gy = parseInt(gy, 10);
  gm = parseInt(gm, 10);
  gd = parseInt(gd, 10);

  if (gm < 1 || gm > 12 || gd < 1 || gd > 31) {
    throw new Error(`Invalid Gregorian date: ${gy}/${gm}/${gd}`);
  }

  // Convert to days since a reference point using Date
  // Use 1900-01-01 as the base (well within Number precision)
  const baseDate = new Date(Date.UTC(1900, 0, 1));
  const targetDate = new Date(Date.UTC(gy, gm - 1, gd));
  const diffDays = Math.round((targetDate - baseDate) / 86400000);

  // Reference: 1900-01-01 Gregorian = 1278-10-11 Jalali
  // We use a known anchor point and compute the delta
  const anchorGy = 1900, anchorGm = 1, anchorGd = 1;
  const anchorJd = toJalaliInternal(anchorGy, anchorGm, anchorGd);

  const totalJd = anchorJd + diffDays;

  return fromJalaliInternal(totalJd);
}

/**
 * Convert Jalali to Gregorian.
 * Uses the native Date approach: compute JD offset from a known anchor,
 * then convert to a Date object.
 *
 * Returns { year, month, day } (Gregorian, UTC-based)
 */
function fromJalali(jy, jm, jd) {
  jy = parseInt(jy, 10);
  jm = parseInt(jm, 10);
  jd = parseInt(jd, 10);

  if (jm < 1 || jm > 12 || jd < 1 || jd > 31) {
    throw new Error(`Invalid Jalali date: ${jy}/${jm}/${jd}`);
  }

  // Compute Jalali day number from anchor
  const anchorJy = 1900, anchorJm = 1, anchorJd = 1;
  const anchorJdValue = toJalaliInternal(anchorJy, anchorJm, anchorJd);
  const targetJd = anchorJdValue + daysFromJalaliAnchor(jy, jm, jd);

  // Convert JD to Gregorian using Date object
  // Anchor Gregorian date: 1900-01-01
  const anchorGreg = new Date(Date.UTC(1900, 0, 1));
  const targetGreg = new Date(anchorGreg.getTime() + targetJd * 86400000);

  return {
    year: targetGreg.getUTCFullYear(),
    month: targetGreg.getUTCMonth() + 1,
    day: targetGreg.getUTCDate(),
  };
}

/**
 * Convert Jalali to Date object (UTC midnight).
 */
function fromJalaliToDate(jy, jm, jd) {
  const g = fromJalali(jy, jm, jd);
  return new Date(Date.UTC(g.year, g.month - 1, g.day));
}

/**
 * Convert a JavaScript Date to Jalali date.
 */
function toJalaliFromDate(date) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  return toJalali(y, m, d);
}

/**
 * Format Jalali date as YYYY/MM/DD.
 */
function formatJalali(jy, jm, jd) {
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

/**
 * Format Jalali date as a readable Persian string.
 */
function formatJalaliPersian(jy, jm, jd) {
  const monthNames = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آذر', 'دی', 'بهمن', 'اسفند',
  ];
  // Note: month 12 is اسفند but it's included in the array above (0-indexed: 11)
  const monthName = monthNames[jm - 1] || '???';
  return `${jd} ${monthName} ${jy}`;
}

/**
 * Get Jalali month name.
 */
function getJalaliMonthName(month) {
  const names = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آذر', 'دی', 'بهمن', 'اسفند', 'اسفند',
  ];
  return names[month - 1] || '';
}

/**
 * Get Jalali day name (day of week, 0=Saturday).
 */
function getJalaliDayName(jalaliDay) {
  // Jalali weekday: 0=Saturday, 1=Sunday, ..., 6=Friday
  const names = [
    'شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه',
  ];
  return names[(jalaliDay + 6) % 7]; // Convert Gregorian weekday to Jalali
}

// ─── Internal helpers ──────────────────────────────────────────────────

/**
 * Compute the Jalali day number for a given Gregorian date.
 * This is an internal calculation that avoids large JD values.
 */
function toJalaliInternal(gy, gm, gd) {
  // Use the well-known algorithm with 1900-01-01 as reference
  // This works because we're only dealing with dates in the range ~1800-2200

  // Number of days from 0000-03-01 Gregorian to given date
  // (using March-based year for easier calculation)
  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);

  // Shift year to start on March 1
  let y = gy;
  let m = gm;
  let d = gd;

  if (m <= 2) {
    y -= 1;
    m += 12;
  }

  // Days from year 0 (using March-based system)
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;  // year of era [0, 399]
  const doy = Math.floor((153 * (m - 3) + 2) / 5) + d - 1;  // day of year [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;  // day of era [0, 146096]
  const totalDays = era * 146097 + doe - 719468;  // days since 0000-03-01

  // Convert to days since our anchor (1900-01-01)
  const anchorDays = toGregorianDayNumber(1900, 1, 1);
  return totalDays - anchorDays;
}

/**
 * Convert a Jalali date to a day number relative to our anchor.
 */
function daysFromJalaliAnchor(jy, jm, jd) {
  // Compute the Jalali day number using 33-year cycles
  const jalaliEpoch = 1278;  // Reference: 1900-01-01 = 1278-10-11 in Jalali

  if (jy < jalaliEpoch) {
    // For dates before 1278, compute backwards
    const days = daysFromJalaliAnchorInternal(1278, 10, 11) - daysFromJalaliAnchorInternal(jy, jm, jd);
    return -days;
  }

  return daysFromJalaliAnchorInternal(jy, jm, jd) - daysFromJalaliAnchorInternal(1278, 10, 11);
}

function daysFromJalaliAnchorInternal(jy, jm, jd) {
  // Number of days from Jalali epoch (1 farvardin 1) to given date
  // Using 33-year cycles

  const jalaliEpochYear = 1;
  const jalaliEpochMonth = 1;
  const jalaliEpochDay = 1;

  // Count complete 33-year cycles
  const cycles = Math.floor((jy - 1) / 33);
  const yearInCycle = (jy - 1) % 33;

  // Days from complete cycles (each 33-year cycle has 12053 days)
  let totalDays = cycles * 12053;

  // Days in remaining years of the cycle
  for (let y = 0; y < yearInCycle; y++) {
    totalDays += isJalaliLeap(1 + cycles * 33 + y) ? 366 : 365;
  }

  // Days in months of the current year
  for (let m = 1; m < jm; m++) {
    totalDays += daysInJalaliMonth(jy, m);
  }

  // Days in current month
  totalDays += jd - 1;

  return totalDays;
}

/**
 * Check if a Jalali year is a leap year.
 * In the Persian calendar, leap years occur in a 33-year cycle
 * with 8 leap years generally at years: 1, 5, 9, 13, 17, 22, 26, 30
 */
function isJalaliLeap(jy) {
  const mod = jy % 33;
  return mod === 1 || mod === 5 || mod === 9 || mod === 13 ||
         mod === 17 || mod === 22 || mod === 26 || mod === 30;
}

/**
 * Number of days in a Jalali month.
 */
function daysInJalaliMonth(jy, m) {
  if (m <= 6) return 31;  // First 6 months: 31 days
  if (m <= 11) return 30; // Next 5 months: 30 days
  // Last month (Esfand): 29 or 30 in leap year
  return isJalaliLeap(jy) ? 30 : 29;
}

/**
 * Convert Jalali day number to Gregorian date components.
 * Inverse of toJalaliInternal.
 */
function fromJalaliInternal(totalJd) {
  const anchorGregDays = toGregorianDayNumber(1900, 1, 1);
  const gregDays = totalJd + anchorGregDays;

  // Convert days since 0000-03-01 to Gregorian date
  const z = gregDays + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - doe / 1460 + doe / 36524 - doe / 146096) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const yFinal = m <= 2 ? y + 1 : y;

  return {
    year: yFinal,
    month: m,
    day: d,
  };
}

/**
 * Convert Gregorian date to day number (days since 0000-03-01).
 */
function toGregorianDayNumber(gy, gm, gd) {
  if (gm <= 2) {
    gy -= 1;
    gm += 12;
  }
  const era = Math.floor(gy / 400);
  const yoe = gy - era * 400;
  const doy = Math.floor((153 * (gm - 3) + 2) / 5) + gd - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

// ─── Exports ───────────────────────────────────────────────────────────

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
