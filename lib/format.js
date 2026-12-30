// Display helpers: Persian digits, Jalali dates in Tehran time, file sizes.

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
import { jalaliFromDate } from './jalali';

const TZ = 'Asia/Tehran';

/** Converts ASCII digits to Persian digits. */
export function toFa(value) {
  return String(value ?? '').replace(/[0-9]/g, d => PERSIAN_DIGITS[d]);
}

/** Formats a number with Persian digits and thousands separators. */
export function faNum(n) {
  return toFa(Number(n || 0).toLocaleString('en-US'));
}

const pad = n => String(n).padStart(2, '0');

/** "۱۴۰۵/۱۰/۰۹" for a UTC timestamp; add time with withTime. */
export function jdate(iso, withTime = false) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const j = jalaliFromDate(d);
  let s = `${j.year}/${pad(j.month)}/${pad(j.day)}`;
  if (withTime) {
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    s += ` ${time}`;
  }
  return toFa(s);
}

/** Jalali long form, e.g. "پنجشنبه ۹ دی ۱۴۰۵". */
export function jdateLong(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const j = jalaliFromDate(d);
  const names = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  return toFa(`${j.day} ${names[j.month - 1]} ${j.year}`);
}

/** Human-readable file size in Persian digits. */
export function sizeText(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return toFa(`${n} بایت`);
  if (n < 1024 * 1024) return toFa(`${(n / 1024).toFixed(1)} کیلوبایت`);
  return toFa(`${(n / 1024 / 1024).toFixed(1)} مگابایت`);
}

/** Reads a File as base64 (without the data: prefix). */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('خواندن فایل انجام نشد.'));
    reader.readAsDataURL(file);
  });
}
