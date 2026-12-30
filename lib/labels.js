// Persian labels shared by every screen. Keys match the API values exactly.

export const TYPE = {
  incoming: 'وارده', outgoing: 'صادره', internal: 'داخلی',
  memo: 'یادداشت', circular: 'بخشنامه', announcement: 'ابلاغیه',
};

export const STATUS = {
  draft: 'پیش‌نویس', submitted: 'در انتظار تأیید', approved: 'تأییدشده', registered: 'شماره‌گذاری‌شده',
  dispatched: 'ارسال‌شده', responded: 'پاسخ داده‌شده', archived: 'بایگانی‌شده', cancelled: 'لغوشده',
};

export const PRIORITY = { low: 'کم', normal: 'عادی', high: 'مهم', urgent: 'فوری' };
export const CONFIDENTIALITY = { normal: 'عادی', confidential: 'محرمانه', restricted: 'محدود' };

export const ROLE = {
  superadmin: 'مدیر ارشد سامانه', admin: 'مدیر سامانه', secretariat: 'دبیرخانه', executive: 'مدیر عالی',
  manager: 'مدیر بخش', employee: 'کارمند', archivist: 'بایگانی‌دار', auditor: 'حسابرس',
};

export const TASK_STATUS = { pending: 'در انتظار', in_progress: 'در حال انجام', completed: 'انجام‌شده', cancelled: 'لغوشده' };
export const TASK_TYPE = { action: 'اقدام', approval: 'تأیید', signature: 'امضا', review: 'بررسی', referral: 'ارجاع' };
export const REFERRAL_TYPE = [['refer', 'ارجاع برای اقدام'], ['review', 'بررسی'], ['approve', 'تأیید'], ['sign', 'امضا'], ['dispatch', 'ارسال']];
export const DISPATCH_METHOD = [['hand', 'دستی'], ['post', 'پست'], ['electronic', 'الکترونیکی'], ['courier', 'پیک']];

export const AUDIT_ACTION = {
  LETTER_CREATED: 'ایجاد مکاتبه', LETTER_UPDATED: 'ویرایش مکاتبه', LETTER_SUBMITTED: 'ارسال برای تأیید',
  LETTER_APPROVED: 'تأیید مکاتبه', LETTER_REJECTED: 'رد مکاتبه', LETTER_RETURNED: 'بازگشت برای اصلاح',
  LETTER_REGISTERED: 'شماره‌گذاری و ثبت', LETTER_DISPATCHED: 'ارسال مکاتبه', LETTER_RESPONDED: 'ثبت پاسخ',
  LETTER_ARCHIVED: 'بایگانی مکاتبه', LETTER_CANCELLED: 'لغو مکاتبه', LETTER_REFERRED: 'ارجاع مکاتبه',
  NUMBER_ALLOCATED: 'تخصیص شماره', NUMBER_OVERRIDDEN: 'تغییر دستی شماره',
};

export const SIG_RESULT = {
  valid: 'معتبر؛ محتوا پس از امضا تغییر نکرده',
  appearance_only: 'نمایشی؛ بدون تأیید رمزنگاری',
  content_changed: 'محتوا پس از امضا تغییر کرده است',
  invalid: 'امضای نامعتبر',
  revoked: 'امضا باطل شده است',
};

/** Variables a template or the editor can insert. `{{key}}` in template HTML maps to these. */
export const LETTER_VARIABLES = [
  { key: 'organization_name', label: 'نام سازمان', group: 'سازمان' },
  { key: 'letter_number', label: 'شماره مکاتبه', group: 'مکاتبه' },
  { key: 'letter_date', label: 'تاریخ نامه', group: 'مکاتبه' },
  { key: 'subject', label: 'موضوع', group: 'مکاتبه' },
  { key: 'attachments_count', label: 'تعداد پیوست', group: 'مکاتبه' },
  { key: 'recipient_name', label: 'نام گیرنده', group: 'گیرنده' },
  { key: 'recipient_position', label: 'سمت گیرنده', group: 'گیرنده' },
  { key: 'sender_name', label: 'نام فرستنده', group: 'فرستنده' },
  { key: 'sender_position', label: 'سمت فرستنده', group: 'فرستنده' },
];

export const LETTER_TABS = [
  ['summary', 'خلاصه'], ['body', 'متن مکاتبه'], ['attachments', 'پیوست‌ها'],
  ['signatures', 'امضاها'], ['workflow', 'گردش کار'], ['history', 'تاریخچه'],
];

export const BRANCHES = [['br-main', 'شعبه اصلی'], ['br-north', 'شعبه شمال']];
export const DEPARTMENTS = [
  ['dep-secret', 'دبیرخانه'], ['dep-finance', 'مدیریت مالی'], ['dep-legal', 'امور حقوقی'],
  ['dep-hr', 'منابع انسانی'], ['dep-tech', 'فناوری اطلاعات'], ['dep-sales', 'فروش و بازاریابی'],
];

export const label = (map, key) => map[key] || 'نامشخص';

export const SIG_TYPE = { visual: 'تصویری', cryptographic: 'رمزنگاری' };
