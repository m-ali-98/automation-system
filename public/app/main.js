/* ═══════════════════════════════════════════════════════════════════
   سامانه مکاتبات اداری — برنامه سمت کاربر (SPA)
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const API = '/api';
  const TOKEN_KEY = 'acs.token';
  const USER_KEY = 'acs.user';
  const TZ = 'Asia/Tehran';

  const state = { user: null, usersCache: null };

  // ─── Labels ────────────────────────────────────────────────────────
  const TYPE = { incoming: 'وارده', outgoing: 'صادره', internal: 'داخلی', memo: 'یادداشت', circular: 'بخشنامه', announcement: 'ابلاغیه' };
  const STATUS = {
    draft: 'پیش‌نویس', submitted: 'ارسال‌شده برای تأیید', approved: 'تأییدشده', registered: 'شماره‌گذاری‌شده',
    dispatched: 'ارسال‌شده', responded: 'پاسخ داده‌شده', archived: 'بایگانی‌شده', cancelled: 'لغوشده'
  };
  const PRIORITY = { low: 'کم', normal: 'عادی', high: 'مهم', urgent: 'فوری' };
  const CONF = { normal: 'عادی', confidential: 'محرمانه', restricted: 'محدود' };
  const ROLE = {
    superadmin: 'مدیر ارشد سامانه', admin: 'مدیر سامانه', secretariat: 'دبیرخانه', executive: 'مدیر عالی',
    manager: 'مدیر بخش', employee: 'کارمند', archivist: 'بایگانی‌دار', auditor: 'حسابرس'
  };
  const TASK_STATUS = { pending: 'در انتظار', in_progress: 'در حال انجام', completed: 'انجام‌شده', cancelled: 'لغوشده' };
  const TASK_TYPE = { action: 'اقدام', approval: 'تأیید', signature: 'امضا', review: 'بررسی', referral: 'ارجاع' };
  const AUDIT_ACTION = {
    LETTER_CREATED: 'ایجاد مکاتبه', LETTER_UPDATED: 'ویرایش مکاتبه', LETTER_SUBMITTED: 'ارسال برای تأیید',
    LETTER_APPROVED: 'تأیید مکاتبه', LETTER_REJECTED: 'رد مکاتبه', LETTER_RETURNED: 'بازگشت برای اصلاح',
    LETTER_REGISTERED: 'شماره‌گذاری و ثبت', LETTER_DISPATCHED: 'ارسال مکاتبه', LETTER_RESPONDED: 'ثبت پاسخ',
    LETTER_ARCHIVED: 'بایگانی مکاتبه', LETTER_CANCELLED: 'لغو مکاتبه', LETTER_REFERRED: 'ارجاع مکاتبه',
    NUMBER_ALLOCATED: 'تخصیص شماره', NUMBER_OVERRIDDEN: 'تغییر دستی شماره'
  };
  const TITLES = {
    dashboard: 'داشبورد', correspondence: 'مکاتبات', letter: 'جزئیات مکاتبه', new: 'مکاتبه جدید', edit: 'ویرایش مکاتبه',
    inbox: 'کارتابل', tasks: 'وظایف', archive: 'بایگانی', workflow: 'گردش کار', templates: 'قالب‌ها',
    numbering: 'شماره‌گذاری', users: 'کاربران و نقش‌ها', reports: 'گزارش‌ها', audit: 'ممیزی', notifications: 'اعلان‌ها', search: 'جست‌وجو'
  };

  // ─── Helpers ───────────────────────────────────────────────────────
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toFa = s => String(s ?? '').replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const faNum = n => toFa(Number(n || 0).toLocaleString('en-US'));
  const label = (map, key) => map[key] || 'نامشخص';

  // تاریخ شمسی بر اساس منطقه زمانی تهران
  function jdate(iso, withTime = false) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    const g = t => parts.find(p => p.type === t).value;
    if (!window.jalaliUtils) return toFa(`${g('year')}/${g('month')}/${g('day')}`);
    const j = window.jalaliUtils.toJalali(+g('year'), +g('month'), +g('day'));
    let s = `${j.year}/${String(j.month).padStart(2, '0')}/${String(j.day).padStart(2, '0')}`;
    if (withTime) s += ` ${String((+g('hour')) % 24).padStart(2, '0')}:${g('minute')}`;
    return toFa(s);
  }

  function badge(status) {
    return `<span class="badge badge-${esc(status)}">${esc(label(STATUS, status))}</span>`;
  }
  function emptyState(text) {
    return `<div class="empty-state"><div class="empty-state-title">موردی یافت نشد</div><div class="empty-state-text">${esc(text)}</div></div>`;
  }
  function items(d) {
    if (!d) return [];
    if (Array.isArray(d)) return d;
    return d.items || d.rows || [];
  }
  function sanitizeHtml(html) {
    return String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
      .replace(/\son\w+\s*=\s*'[^']*'/gi, '');
  }

  // ─── API ───────────────────────────────────────────────────────────
  const AUTH_FAIL_CODES = ['MISSING_TOKEN', 'INVALID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND', 'NOT_LOGGED_IN'];
  let memoryToken = null;
  let ending = false;

  function getToken() {
    if (memoryToken) return memoryToken;
    try { return localStorage.getItem(TOKEN_KEY); } catch (_) { return null; }
  }
  function setToken(t) {
    memoryToken = t;
    try { localStorage.setItem(TOKEN_KEY, t); } catch (_) { /* storage blocked: memory copy is enough for this page */ }
  }
  function clearToken() {
    memoryToken = null;
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch (_) { /* ignore */ }
  }

  class ApiError extends Error {
    constructor(message, code, status) { super(message); this.code = code; this.status = status; }
  }

  function apiRaw(method, path, body) {
    const headers = { Accept: 'application/json' };
    const token = getToken();
    if (token) {
      headers.Authorization = 'Bearer ' + token;
      headers['X-Access-Token'] = token; // fallback for proxies that drop Authorization
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  }

  async function api(method, path, body) {
    const res = await apiRaw(method, path, body);
    let json = {};
    try { json = await res.json(); } catch (_) { json = {}; }
    if (!res.ok || json.success === false) {
      const err = new ApiError(json.message || 'خطا در انجام عملیات', json.code || json.error, res.status);
      if (res.status === 401 && path !== '/auth/login' && AUTH_FAIL_CODES.includes(err.code)) {
        sessionEnded(err.message);
      }
      throw err;
    }
    return json.data !== undefined ? json.data : json;
  }

  async function fileRequest(path) {
    const res = await apiRaw('GET', path);
    if (!res.ok) {
      let m = 'خطا در دریافت فایل';
      try { m = (await res.json()).message || m; } catch (_) { /* binary or empty */ }
      throw new ApiError(m, null, res.status);
    }
    return res;
  }

  async function downloadFile(path, filename) {
    const res = await fileRequest(path);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  async function imageObjectUrl(path) {
    try {
      const res = await apiRaw('GET', path);
      if (!res.ok) return null;
      return URL.createObjectURL(await res.blob());
    } catch (_) { return null; }
  }

  // ─── Toast / Modal ─────────────────────────────────────────────────
  function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.innerHTML = `<div class="toast-content"><div class="toast-message">${esc(message)}</div></div>`;
    $('#toastContainer').appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  function openModal(title, html) {
    const c = $('#modalContainer');
    c.innerHTML = `
      <div class="modal-overlay">
        <div class="modal modal-wide">
          <div class="modal-header">
            <div class="modal-title">${esc(title)}</div>
            <button class="modal-close" type="button" data-close>×</button>
          </div>
          <div class="modal-body">${html}</div>
        </div>
      </div>`;
    const close = () => { c.innerHTML = ''; };
    $$('[data-close]', c).forEach(b => { b.onclick = close; });
    c.querySelector('.modal-overlay').addEventListener('click', e => { if (e.target.classList.contains('modal-overlay')) close(); });
    return close;
  }

  function fieldHtml(f) {
    const id = 'f_' + f.name;
    const req = f.required ? ' required' : '';
    let input;
    if (f.type === 'select') {
      input = `<select class="form-select" name="${f.name}" id="${id}"${req}>${(f.options || []).map(o =>
        `<option value="${esc(o[0])}" ${String(o[0]) === String(f.value ?? '') ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea class="form-textarea" rows="${f.rows || 4}" name="${f.name}" id="${id}"${req}>${esc(f.value || '')}</textarea>`;
    } else {
      input = `<input class="form-input" type="${f.type || 'text'}" name="${f.name}" id="${id}" value="${esc(f.value || '')}"${req}>`;
    }
    return `<div class="form-group"><label class="form-label" for="${id}">${esc(f.label)}${f.required ? ' <span class="required">*</span>' : ''}</label>${input}${f.hint ? `<div class="form-hint">${esc(f.hint)}</div>` : ''}</div>`;
  }

  // فرم عمومی در پنجره: fields = [{name,label,type,options,required,value}]
  function formModal(title, fields, submitLabel, onSubmit) {
    const html = `<form id="mForm">${fields.map(fieldHtml).join('')}
      <div style="display:flex;gap:var(--space-2);margin-top:var(--space-4);">
        <button class="btn btn-primary" type="submit">${esc(submitLabel)}</button>
        <button class="btn btn-ghost" type="button" data-close>انصراف</button>
      </div></form>`;
    const close = openModal(title, html);
    $('#mForm').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const values = {};
      for (const f of fields) {
        const raw = fd.get(f.name);
        const val = raw === null ? '' : String(raw).trim();
        if (f.required && !val) { toast(`فیلد «${f.label}» الزامی است.`, 'error'); return; }
        values[f.name] = val === '' ? undefined : val;
      }
      try {
        await onSubmit(values);
        close();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return close;
  }

  async function getUsers() {
    if (!state.usersCache) {
      try { state.usersCache = items(await api('GET', '/users?limit=200')); }
      catch (_) { state.usersCache = []; }
    }
    return state.usersCache;
  }

  // ─── Auth ──────────────────────────────────────────────────────────
  function showLogin(reason) {
    $('#loginPage').style.display = '';
    $('#app').style.display = 'none';
    const err = $('#loginError');
    if (reason) { err.textContent = reason; err.style.display = ''; }
    else { err.textContent = ''; err.style.display = 'none'; }
  }

  // Called only when the server rejects the session token. Shows the reason on the login screen.
  function sessionEnded(reason) {
    if (ending) return;
    ending = true;
    clearToken();
    state.user = null;
    state.usersCache = null;
    showLogin(reason || 'نشست شما پایان یافت. لطفاً دوباره وارد شوید.');
    setTimeout(() => { ending = false; }, 500);
  }

  function can(perm) {
    const u = state.user;
    if (!u) return false;
    if (u.roleName === 'superadmin') return true;
    const perms = u.permissions || [];
    return perms.includes('*') || perms.includes(perm);
  }

  function applyNav() {
    $$('.nav-item[data-perm]').forEach(a => {
      a.style.display = can(a.dataset.perm) ? '' : 'none';
    });
  }

  function showApp() {
    $('#loginPage').style.display = 'none';
    $('#app').style.display = '';
    const u = state.user;
    const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username;
    $('#userName').textContent = name;
    $('#userRole').textContent = label(ROLE, u.roleName) + (u.departmentName ? ' — ' + u.departmentName : '');
    $('#userAvatar').textContent = (u.firstName || u.username || 'ک').charAt(0);
    applyNav();
  }

  function logout() {
    clearToken();
    state.user = null;
    state.usersCache = null;
    showLogin();
  }

  async function login(username, password) {
    const data = await api('POST', '/auth/login', { username, password });
    setToken(data.tokens.accessToken);
    // Verify the token against an authenticated endpoint before entering the app.
    // If it fails, the reason is shown on the login screen instead of a silent logout.
    const me = await api('GET', '/auth/me');
    state.user = me.user;
    try { localStorage.setItem(USER_KEY, JSON.stringify(me.user)); } catch (_) { /* ignore */ }
    showApp();
  }

  function updateBadges(c) {
    const set = (id, n) => {
      const el = $('#' + id);
      el.textContent = n > 0 ? faNum(n) : '';
      el.style.display = n > 0 ? '' : 'none';
    };
    const approvals = (c.pendingApprovals || 0) + (c.pendingSignatures || 0);
    set('corrCount', c.myDrafts || 0);
    set('inboxCount', approvals);
    set('taskCount', c.pendingTasks || 0);
    const nb = $('#notifBadge');
    nb.textContent = c.unreadNotifications > 0 ? faNum(c.unreadNotifications) : '';
    nb.style.display = c.unreadNotifications > 0 ? '' : 'none';
  }

  // ─── Shared views ──────────────────────────────────────────────────
  function letterTable(list) {
    if (!list.length) return emptyState('هیچ مکاتبه‌ای با این مشخصات وجود ندارد.');
    return `<div class="table-wrapper"><table class="table">
      <thead><tr><th>شماره</th><th>نوع</th><th>موضوع</th><th>فرستنده ← گیرنده</th><th>وضعیت</th><th>تاریخ ایجاد</th></tr></thead>
      <tbody>${list.map(l => `
        <tr data-go="#/letter/${esc(l.id)}" style="cursor:pointer;">
          <td>${toFa(esc(l.letter_number || '—'))}</td>
          <td>${esc(label(TYPE, l.type))}</td>
          <td><strong>${esc(l.subject_fa)}</strong></td>
          <td>${esc(l.sender_name || '—')} ← ${esc(l.recipient_name || '—')}</td>
          <td>${badge(l.status)}</td>
          <td>${jdate(l.created_at)}</td>
        </tr>`).join('')}</tbody></table></div>`;
  }

  function statCards(cards) {
    return `<div class="grid grid-3 mb-6">${cards.map(c => `
      <div class="stat-card"><div class="stat-label">${esc(c.label)}</div>
      <div class="stat-value">${faNum(c.value)}</div>
      ${c.hint ? `<div class="stat-change">${esc(c.hint)}</div>` : ''}</div>`).join('')}</div>`;
  }

  function pageHead(title, subtitle, actionsHtml = '') {
    return `<div class="section-header">
      <div><div class="section-title">${esc(title)}</div>${subtitle ? `<div class="section-subtitle">${esc(subtitle)}</div>` : ''}</div>
      <div style="display:flex;gap:var(--space-2);">${actionsHtml}</div></div>`;
  }

  function view(html) { $('#pageContent').innerHTML = html; }

  // ─── Pages: dashboard ──────────────────────────────────────────────
  async function pageDashboard() {
    const d = await api('GET', '/dashboard');
    const c = d.counts || {};
    updateBadges(c);
    const rs = d.roleStats || {};
    const cards = [
      { label: 'پیش‌نویس‌های من', value: c.myDrafts },
      { label: 'موارد کارتابل', value: (c.pendingApprovals || 0) + (c.pendingSignatures || 0) },
      { label: 'وظایف در انتظار', value: c.pendingTasks },
      { label: 'وظایف سررسیدگذشته', value: c.overdueTasks },
      { label: 'در انتظار پاسخ', value: c.awaitingResponse },
      { label: 'اعلان‌های خوانده‌نشده', value: c.unreadNotifications }
    ];
    const inbox = items({ items: d.inboxItems || [] });
    view(`
      ${pageHead('داشبورد', `خوش آمدید، ${state.user.firstName || state.user.username}`)}
      ${statCards(cards)}
      ${rs.completionRate !== undefined ? `<div class="grid grid-2 mb-6">
        <div class="stat-card"><div class="stat-label">نرخ تکمیل مکاتبات</div><div class="stat-value">${faNum(rs.completionRate)}٪</div></div>
        <div class="stat-card"><div class="stat-label">میانگین زمان تأیید (ساعت)</div><div class="stat-value">${faNum(rs.avgApprovalHours)}</div></div>
      </div>` : ''}
      <div class="grid grid-2">
        <div class="card"><div class="card-header"><div class="card-title">آخرین مکاتبات</div>
          <a class="btn btn-ghost btn-sm" href="#/correspondence">مشاهده همه</a></div>
          <div class="card-body">${letterTable((d.recentLetters || []).slice(0, 8))}</div></div>
        <div class="card"><div class="card-header"><div class="card-title">کارتابل من</div>
          <a class="btn btn-ghost btn-sm" href="#/inbox">مشاهده کارتابل</a></div>
          <div class="card-body">${inboxList(inbox.slice(0, 8))}</div></div>
      </div>`);
  }

  function inboxList(list) {
    if (!list.length) return emptyState('کارتابل شما خالی است.');
    return `<div>${list.map(it => `
      <div class="kv-row" style="padding:var(--space-3) 0;border-bottom:1px solid var(--gray-200);display:flex;justify-content:space-between;gap:var(--space-3);">
        <div><div style="font-weight:600;">${esc(it.title)}</div>
          <div class="text-sm text-gray-500">${esc(it.type === 'referral' ? 'ارجاعیه' : it.type === 'task' ? 'وظیفه' : 'گردش کار')} · مهلت: ${jdate(it.deadline_at || it.deadlineAt)}</div></div>
        ${it.letterId || it.letter_id ? `<button class="btn btn-ghost btn-sm" data-go="#/letter/${esc(it.letterId || it.letter_id)}">مشاهده</button>` : ''}
      </div>`).join('')}</div>`;
  }

  // ─── Pages: correspondence list ────────────────────────────────────
  async function pageCorrespondence(_args, qs) {
    const filters = {
      search: qs.get('search') || '',
      type: qs.get('type') || '',
      status: qs.get('status') || ''
    };
    const params = new URLSearchParams({ limit: '100' });
    Object.entries(filters).forEach(([k, v]) => v && params.set(k, v));
    const d = await api('GET', '/letters?' + params.toString());
    const list = items(d);
    const typeOpts = [['', 'همه انواع'], ...Object.entries(TYPE)];
    const statusOpts = [['', 'همه وضعیت‌ها'], ...Object.entries(STATUS)];
    view(`
      ${pageHead('مکاتبات', `${faNum(d.total ?? list.length)} مکاتبه`,
        `<button class="btn btn-secondary" type="button" data-csv>خروجی CSV</button><a class="btn btn-primary" href="#/new">مکاتبه جدید</a>`)}
      <div class="filter-bar mb-4" style="display:flex;gap:var(--space-2);flex-wrap:wrap;">
        <input class="form-input" id="fSearch" placeholder="جست‌وجو در موضوع و متن..." value="${esc(filters.search)}" style="flex:1;min-width:220px;">
        <select class="form-select" id="fType" style="width:auto;">${typeOpts.map(o => `<option value="${o[0]}" ${o[0] === filters.type ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>
        <select class="form-select" id="fStatus" style="width:auto;">${statusOpts.map(o => `<option value="${o[0]}" ${o[0] === filters.status ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>
        <button class="btn btn-secondary" id="fApply">اعمال فیلتر</button>
      </div>
      <div class="card"><div class="card-body" style="padding:0;">${letterTable(list)}</div></div>`);
    $('#fApply').onclick = () => {
      const p = new URLSearchParams();
      const s = $('#fSearch').value.trim(), t = $('#fType').value, st = $('#fStatus').value;
      if (s) p.set('search', s); if (t) p.set('type', t); if (st) p.set('status', st);
      location.hash = '#/correspondence' + (p.toString() ? '?' + p.toString() : '');
    };
  }

  // ─── Pages: letter detail ──────────────────────────────────────────
  const LETTER_TABS = [['summary', 'خلاصه'], ['body', 'متن مکاتبه'], ['attachments', 'پیوست‌ها'], ['signatures', 'امضاها'], ['workflow', 'گردش کار'], ['history', 'تاریخچه']];

  async function pageLetter([id, tab = 'summary']) {
    if (tab === 'print') return pagePrint(id);
    const d = await api('GET', '/letters/' + encodeURIComponent(id));
    const l = d.letter;
    const trail = d.auditTrail || [];
    let wf = null;
    try { wf = (await api('GET', '/workflows/instance/' + encodeURIComponent(id))).instance; } catch (_) { wf = null; }

    const actions = letterActions(l);
    let body = '';
    if (tab === 'summary') {
      body = `<div class="grid grid-2">
        <div class="card"><div class="card-header"><div class="card-title">مشخصات</div></div><div class="card-body">
          ${kv('شماره مکاتبه', toFa(l.letter_number || 'شماره‌گذاری نشده'))}
          ${kv('نوع', label(TYPE, l.type))}
          ${kv('اولویت', label(PRIORITY, l.priority))}
          ${kv('طبقه‌بندی', label(CONF, l.confidentiality))}
          ${kv('تاریخ نامه', jdate(l.letter_date))}
          ${kv('ایجادکننده', l.creator_name || '—')}
          ${kv('تاریخ ایجاد', jdate(l.created_at, true))}
        </div></div>
        <div class="card"><div class="card-header"><div class="card-title">طرفین</div></div><div class="card-body">
          ${kv('فرستنده', l.sender_name || '—')}
          ${kv('سمت فرستنده', l.sender_position || '—')}
          ${kv('واحد فرستنده', l.sender_dept_name || '—')}
          ${kv('گیرنده', l.recipient_name || '—')}
          ${kv('سمت گیرنده', l.recipient_position || '—')}
          ${kv('واحد گیرنده', l.recipient_dept_name || '—')}
          ${kv('رونوشت', l.cc || '—')}
        </div></div>
      </div>`;
    } else if (tab === 'body') {
      body = `<div class="card"><div class="card-body letter-body" dir="rtl">${sanitizeHtml(l.body_fa) || '<p>متنی ثبت نشده است.</p>'}</div></div>`;
    } else if (tab === 'workflow') {
      const steps = (wf && wf.steps) || [];
      body = wf && steps.length
        ? `<div class="table-wrapper"><table class="table"><thead><tr><th>مرحله</th><th>نوع</th><th>مسئول</th><th>وضعیت</th></tr></thead><tbody>
          ${steps.map(s => `<tr><td>${esc(s.name || s.step_name)}</td><td>${esc(label(TASK_TYPE, s.step_type || s.type) )}</td><td>${esc(s.assignee_name || '—')}</td><td>${esc(label(TASK_STATUS, s.status))}</td></tr>`).join('')}
          </tbody></table></div>`
        : emptyState('این مکاتبه گردش کار فعالی ندارد.');
    } else if (tab === 'attachments') {
      body = await attachmentsHtml(l);
    } else if (tab === 'signatures') {
      body = await signaturesHtml(l);
    } else {
      body = trail.length
        ? `<div class="card"><div class="card-body">${trail.map(e => `
          <div style="padding:var(--space-2) 0;border-bottom:1px solid var(--gray-200);display:flex;justify-content:space-between;">
            <span>${esc(AUDIT_ACTION[e.action] || 'رویداد سامانه')}</span>
            <span class="text-sm text-gray-500">${jdate(e.created_at, true)}</span></div>`).join('')}</div></div>`
        : emptyState('تاریخچه‌ای ثبت نشده است.');
    }

    view(`
      <div class="card mb-4"><div class="card-body">
        <div style="display:flex;justify-content:space-between;gap:var(--space-4);flex-wrap:wrap;">
          <div>
            <div style="display:flex;gap:var(--space-2);align-items:center;margin-bottom:var(--space-2);">
              ${badge(l.status)}<span class="text-sm text-gray-500">${esc(label(TYPE, l.type))}</span>
              <span class="text-sm text-gray-500">${toFa(esc(l.letter_number || ''))}</span></div>
            <div class="letter-subject" style="font-size:var(--font-size-xl);font-weight:700;">${esc(l.subject_fa)}</div>
          </div>
          <div id="letterActions" style="display:flex;gap:var(--space-2);flex-wrap:wrap;align-items:flex-start;">${actions}</div>
        </div></div></div>
      <div class="tabs mb-4">${LETTER_TABS.map(([k, t]) =>
        `<a class="tab ${k === tab ? 'active' : ''}" href="#/letter/${esc(id)}/${k}">${esc(t)}</a>`).join('')}</div>
      ${body}`);

    bindLetterActions(l);
    bindLetterTabs(l);
  }

  function kv(k, v) {
    return `<div class="kv-row" style="display:flex;justify-content:space-between;gap:var(--space-3);padding:var(--space-2) 0;border-bottom:1px solid var(--gray-100);">
      <span class="kv-label text-gray-500">${esc(k)}</span><span class="kv-value">${esc(v)}</span></div>`;
  }

  function letterActions(l) {
    const b = (act, text, cls = 'btn-secondary') => `<button class="btn ${cls} btn-sm" data-act="${act}">${esc(text)}</button>`;
    const parts = [b('print', 'چاپ / PDF')];
    switch (l.status) {
      case 'draft':
        parts.push(b('edit', 'ویرایش'), b('submit', 'ارسال برای تأیید', 'btn-primary'), b('cancel', 'لغو', 'btn-danger')); break;
      case 'submitted':
        parts.push(b('approve', 'تأیید', 'btn-success'), b('return', 'بازگشت برای اصلاح'), b('reject', 'رد', 'btn-danger')); break;
      case 'approved':
        parts.push(b('register', 'شماره‌گذاری و ثبت', 'btn-primary')); break;
      case 'registered':
        parts.push(b('dispatch', 'ثبت ارسال', 'btn-primary')); break;
      case 'dispatched':
        parts.push(b('respond', 'ثبت پاسخ')); break;
      case 'responded':
        parts.push(b('archive', 'بایگانی', 'btn-primary')); break;
      default: break;
    }
    if (!['archived', 'cancelled'].includes(l.status)) parts.push(b('refer', 'ارجاع'));
    return parts.join('');
  }

  function bindLetterActions(l) {
    const id = l.id;
    const run = async (fn, okMsg) => {
      try { await fn(); toast(okMsg, 'success'); location.hash = `#/letter/${id}`; route(); }
      catch (e) { toast(e.message, 'error'); }
    };
    const box = $('#letterActions');
    if (!box) return;
    box.addEventListener('click', async e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'print') { location.hash = `#/letter/${id}/print`; return; }
      if (act === 'edit') { location.hash = `#/edit/${id}`; return; }
      if (act === 'submit') return run(() => api('POST', `/letters/${id}/submit`, {}), 'مکاتبه برای تأیید ارسال شد.');
      if (act === 'approve') return formModal('تأیید مکاتبه', [{ name: 'comment', label: 'یادداشت تأیید', type: 'textarea' }], 'تأیید',
        v => api('POST', `/letters/${id}/approve`, { comment: v.comment }).then(() => { toast('مکاتبه تأیید شد.', 'success'); route(); }));
      if (act === 'reject') return formModal('رد مکاتبه', [{ name: 'reason', label: 'دلیل رد', type: 'textarea', required: true }], 'ثبت رد',
        v => api('POST', `/letters/${id}/reject`, { reason: v.reason }).then(() => { toast('مکاتبه رد شد.', 'success'); route(); }));
      if (act === 'return') return formModal('بازگشت برای اصلاح', [{ name: 'reason', label: 'توضیح اصلاح', type: 'textarea', required: true }], 'بازگشت',
        v => api('POST', `/letters/${id}/return`, { reason: v.reason }).then(() => { toast('مکاتبه برای اصلاح بازگشت.', 'success'); route(); }));
      if (act === 'cancel') return formModal('لغو مکاتبه', [{ name: 'reason', label: 'دلیل لغو', type: 'textarea', required: true }], 'لغو مکاتبه',
        v => api('POST', `/letters/${id}/cancel`, { reason: v.reason, authority: 'secretariat' }).then(() => { toast('مکاتبه لغو شد.', 'success'); route(); }));
      if (act === 'register') return formModal('شماره‌گذاری و ثبت', [
        { name: 'registerType', label: 'دفتر ثبت', type: 'select', value: l.type, options: [['incoming', 'وارده'], ['outgoing', 'صادره'], ['internal', 'داخلی']] }
      ], 'ثبت و شماره‌گذاری', v => api('POST', `/letters/${id}/register`, { registerType: v.registerType }).then(() => { toast('شماره مکاتبه تخصیص یافت.', 'success'); route(); }));
      if (act === 'dispatch') return formModal('ثبت ارسال', [
        { name: 'method', label: 'روش ارسال', type: 'select', options: [['hand', 'دستی'], ['post', 'پست'], ['electronic', 'الکترونیکی'], ['courier', 'پیک']] },
        { name: 'evidence', label: 'شماره رهگیری یا مدرک', type: 'text' }
      ], 'ثبت ارسال', v => api('POST', `/letters/${id}/dispatch`, { method: v.method || 'hand', evidence: v.evidence }).then(() => { toast('ارسال ثبت شد.', 'success'); route(); }));
      if (act === 'respond') return formModal('ثبت پاسخ', [
        { name: 'responseLetterId', label: 'شناسه مکاتبه پاسخ (اختیاری)', type: 'text' }
      ], 'ثبت پاسخ', v => api('POST', `/letters/${id}/respond`, { responseLetterId: v.responseLetterId }).then(() => { toast('پاسخ ثبت شد.', 'success'); route(); }));
      if (act === 'archive') return formModal('بایگانی مکاتبه', [
        { name: 'archiveRef', label: 'شماره بایگانی', type: 'text', required: true }
      ], 'بایگانی', v => api('POST', `/letters/${id}/archive`, { archiveRef: v.archiveRef }).then(() => { toast('مکاتبه بایگانی شد.', 'success'); route(); }));
      if (act === 'refer') {
        const users = await getUsers();
        return formModal('ارجاع مکاتبه', [
          { name: 'toUserId', label: 'ارجاع به', type: 'select', required: true, options: users.map(u => [u.id, `${u.firstName || ''} ${u.lastName || ''} (${u.username})`.trim()]) },
          { name: 'type', label: 'نوع ارجاع', type: 'select', options: [['refer', 'ارجاع برای اقدام'], ['review', 'بررسی'], ['approve', 'تأیید'], ['sign', 'امضا'], ['dispatch', 'ارسال']] },
          { name: 'deadlineAt', label: 'مهلت (اختیاری)', type: 'datetime-local' },
          { name: 'note', label: 'یادداشت', type: 'textarea' }
        ], 'ارجاع', v => api('POST', `/letters/${id}/refer`, {
          toUserId: v.toUserId, type: v.type || 'refer', note: v.note,
          deadlineAt: v.deadlineAt ? new Date(v.deadlineAt).toISOString() : undefined
        }).then(() => { toast('مکاتبه ارجاع شد.', 'success'); route(); }));
      }
    });
  }

  // ─── Pages: RTL letter editor (create / edit) ──────────────────────
  const TEMPLATE_VARS = [
    ['{{organization_name}}', 'نام سازمان'], ['{{letter_number}}', 'شماره مکاتبه'], ['{{letter_date}}', 'تاریخ نامه'],
    ['{{recipient_name}}', 'نام گیرنده'], ['{{subject}}', 'موضوع'], ['{{sender_name}}', 'نام فرستنده'],
    ['{{signature_block}}', 'بلوک امضا'], ['{{attachments_count}}', 'تعداد پیوست']
  ];

  async function pageNewLetter() { return renderEditor(null); }
  async function pageEditLetter([id]) {
    const d = await api('GET', '/letters/' + encodeURIComponent(id));
    return renderEditor(d.letter);
  }

  function renderEditor(l) {
    const isEdit = !!l;
    const v = k => (l && l[k]) || '';
    view(`
      ${pageHead(isEdit ? 'ویرایش پیش‌نویس' : 'مکاتبه جدید', 'پیش‌نویس با همین ذخیره می‌شود؛ ارسال برای تأیید جداگانه انجام می‌شود.')}
      <form id="letterForm">
        <div class="card mb-4"><div class="card-header"><div class="card-title">مشخصات</div></div><div class="card-body">
          <div class="grid grid-3">
            <div class="form-group"><label class="form-label" for="lType">نوع مکاتبه <span class="required">*</span></label>
              <select class="form-select" id="lType" name="type" ${isEdit ? 'disabled' : ''}>
                ${Object.entries(TYPE).map(([k, t]) => `<option value="${k}" ${(l ? l.type : 'outgoing') === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select></div>
            <div class="form-group"><label class="form-label" for="lPriority">اولویت</label>
              <select class="form-select" id="lPriority" name="priority">
                ${Object.entries(PRIORITY).map(([k, t]) => `<option value="${k}" ${(l ? l.priority : 'normal') === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select></div>
            <div class="form-group"><label class="form-label" for="lConf">طبقه‌بندی</label>
              <select class="form-select" id="lConf" name="confidentiality">
                ${Object.entries(CONF).map(([k, t]) => `<option value="${k}" ${(l ? l.confidentiality : 'normal') === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select></div>
            <div class="form-group" style="grid-column:span 3;"><label class="form-label" for="lSubject">موضوع <span class="required">*</span></label>
              <input class="form-input" id="lSubject" name="subject_fa" value="${esc(v('subject_fa'))}" required></div>
            <div class="form-group"><label class="form-label" for="lSender">فرستنده</label>
              <input class="form-input" id="lSender" name="sender_name" value="${esc(v('sender_name'))}"></div>
            <div class="form-group"><label class="form-label" for="lSenderPos">سمت فرستنده</label>
              <input class="form-input" id="lSenderPos" name="sender_position" value="${esc(v('sender_position'))}"></div>
            <div class="form-group"><label class="form-label" for="lRecipient">گیرنده</label>
              <input class="form-input" id="lRecipient" name="recipient_name" value="${esc(v('recipient_name'))}"></div>
            <div class="form-group"><label class="form-label" for="lRecipientPos">سمت گیرنده</label>
              <input class="form-input" id="lRecipientPos" name="recipient_position" value="${esc(v('recipient_position'))}"></div>
            <div class="form-group"><label class="form-label" for="lCc">رونوشت به</label>
              <input class="form-input" id="lCc" name="cc" value="${esc(v('cc'))}"></div>
          </div>
        </div></div>

        <div class="card mb-4"><div class="card-header"><div class="card-title">متن مکاتبه</div>
          <select class="form-select" id="tplPick" style="width:auto;"><option value="">درج از قالب…</option></select>
          <select class="form-select" id="varPick" style="width:auto;">
            <option value="">درج متغیر قالب…</option>
            ${TEMPLATE_VARS.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('')}
          </select></div>
          <div class="card-body">
            <div class="editor-toolbar" id="editorToolbar">
              <button type="button" class="toolbar-btn" data-cmd="bold"><strong>ب</strong></button>
              <button type="button" class="toolbar-btn" data-cmd="italic"><em>ایتالیک</em></button>
              <button type="button" class="toolbar-btn" data-cmd="underline"><u>زیرخط</u></button>
              <span class="toolbar-separator"></span>
              <button type="button" class="toolbar-btn" data-cmd="justifyRight">راست‌چین</button>
              <button type="button" class="toolbar-btn" data-cmd="justifyCenter">وسط‌چین</button>
              <button type="button" class="toolbar-btn" data-cmd="justifyLeft">چپ‌چین</button>
              <span class="toolbar-separator"></span>
              <button type="button" class="toolbar-btn" data-cmd="insertUnorderedList">فهرست</button>
              <button type="button" class="toolbar-btn" data-cmd="insertOrderedList">فهرست شماره‌دار</button>
              <button type="button" class="toolbar-btn" data-cmd="undo">بازگردانی</button>
              <button type="button" class="toolbar-btn" data-cmd="redo">انجام مجدد</button>
            </div>
            <div id="letterEditor" class="editor-content letter-editor" contenteditable="true" dir="rtl" lang="fa" style="min-height:320px;padding:var(--space-4);border:1px solid var(--gray-300);border-radius:var(--radius-md);">${sanitizeHtml(v('body_fa')) || '<p></p>'}</div>
          </div></div>

        <div style="display:flex;gap:var(--space-2);">
          <button class="btn btn-primary" type="submit">ذخیره پیش‌نویس</button>
          <a class="btn btn-ghost" href="#/correspondence">انصراف</a>
        </div>
      </form>`);

    const editor = $('#letterEditor');
    $('#editorToolbar').addEventListener('click', e => {
      const b = e.target.closest('[data-cmd]');
      if (!b) return;
      editor.focus();
      document.execCommand(b.dataset.cmd, false, null);
    });
    bindTemplatePicker(editor);
    $('#varPick').addEventListener('change', e => {
      if (!e.target.value) return;
      editor.focus();
      document.execCommand('insertText', false, e.target.value);
      e.target.value = '';
    });

    $('#letterForm').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {};
      for (const [k, val] of fd.entries()) payload[k] = String(val).trim() || undefined;
      if (!payload.subject_fa) { toast('موضوع مکاتبه الزامی است.', 'error'); return; }
      payload.body_fa = editor.innerHTML;
      try {
        if (isEdit) {
          await api('PUT', '/letters/' + encodeURIComponent(l.id), payload);
          toast('پیش‌نویس ذخیره شد.', 'success');
          location.hash = '#/letter/' + l.id;
        } else {
          const created = await api('POST', '/letters', payload);
          const letter = created.letter || created;
          toast('پیش‌نویس ایجاد شد.', 'success');
          location.hash = '#/letter/' + letter.id;
        }
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  // ─── Pages: inbox & tasks ──────────────────────────────────────────
  async function pageTasks() {
    const d = await api('GET', '/tasks?limit=100');
    const list = items(d);
    view(`
      ${pageHead('وظایف', 'وظایف ارجاع‌شده و پیگیری‌ها', `<button class="btn btn-primary" id="newTask">وظیفه جدید</button>`)}
      <div class="card"><div class="card-body" style="padding:0;">
        ${list.length ? `<div class="table-wrapper"><table class="table">
          <thead><tr><th>عنوان</th><th>مسئول</th><th>نوع</th><th>مهلت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${list.map(t => `<tr>
            <td>${esc(t.title)}</td><td>${esc(t.assignee_name || '—')}</td><td>${esc(label(TASK_TYPE, t.type))}</td>
            <td>${jdate(t.deadline_at)}</td>
            <td>${esc(label(TASK_STATUS, t.status))}</td>
            <td style="display:flex;gap:var(--space-2);">
              ${['pending', 'in_progress'].includes(t.status) ? `<button class="btn btn-success btn-xs" data-task-done="${esc(t.id)}">تکمیل</button>
              <button class="btn btn-ghost btn-xs" data-task-cancel="${esc(t.id)}">لغو</button>` : ''}
              ${t.letter_id ? `<button class="btn btn-ghost btn-xs" data-go="#/letter/${esc(t.letter_id)}">مکاتبه</button>` : ''}
            </td></tr>`).join('')}</tbody></table></div>`
          : emptyState('وظیفه‌ای ثبت نشده است.')}
      </div></div>`);

    $('#newTask').onclick = async () => {
      const users = await getUsers();
      formModal('وظیفه جدید', [
        { name: 'title', label: 'عنوان', required: true },
        { name: 'assignedTo', label: 'مسئول', type: 'select', required: true, options: users.map(u => [u.id, `${u.firstName || ''} ${u.lastName || ''}`.trim()]) },
        { name: 'letterId', label: 'شناسه مکاتبه (اختیاری)' },
        { name: 'deadlineAt', label: 'مهلت', type: 'datetime-local' },
        { name: 'description', label: 'توضیحات', type: 'textarea' }
      ], 'ایجاد وظیفه', v => api('POST', '/tasks', {
        title: v.title, assignedTo: v.assignedTo, letterId: v.letterId, description: v.description,
        type: 'action', deadlineAt: v.deadlineAt ? new Date(v.deadlineAt).toISOString() : undefined
      }).then(() => { toast('وظیفه ایجاد شد.', 'success'); route(); }));
    };
    $('#pageContent').onclick = async e => {
      const done = e.target.closest('[data-task-done]');
      const cancel = e.target.closest('[data-task-cancel]');
      try {
        if (done) { await api('POST', `/tasks/${encodeURIComponent(done.dataset.taskDone)}/complete`, {}); toast('وظیفه تکمیل شد.', 'success'); route(); }
        if (cancel) { await api('POST', `/tasks/${encodeURIComponent(cancel.dataset.taskCancel)}/cancel`, {}); toast('وظیفه لغو شد.', 'success'); route(); }
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  // ─── Pages: archive, search, notifications ─────────────────────────
  async function pageArchive() {
    const d = await api('GET', '/archive?limit=100');
    view(`${pageHead('بایگانی', 'مکاتبات بایگانی‌شده')}
      <div class="card"><div class="card-body" style="padding:0;">${letterTable(items(d))}</div></div>`);
  }

  async function pageSearch(_a, qs) {
    const q = qs.get('q') || '';
    let list = [];
    if (q) {
      const d = await api('POST', '/search', { query: q, limit: 100 });
      list = items(d);
    }
    view(`${pageHead('نتایج جست‌وجو', q ? `عبارت: «${q}»` : 'عبارتی وارد نشده است.')}
      <div class="card"><div class="card-body" style="padding:0;">${q ? letterTable(list) : emptyState('برای جست‌وجو عبارتی در نوار بالا وارد کنید.')}</div></div>`);
  }

  async function pageNotifications() {
    const d = await api('GET', '/notifications?limit=100');
    const list = items(d);
    view(`${pageHead('اعلان‌ها', '', `<button class="btn btn-secondary" id="readAll">علامت‌گذاری همه به‌عنوان خوانده‌شده</button>`)}
      <div class="card"><div class="card-body">
        ${list.length ? list.map(n => `
          <div style="display:flex;justify-content:space-between;gap:var(--space-3);padding:var(--space-3) 0;border-bottom:1px solid var(--gray-200);">
            <div><div style="font-weight:${n.is_read || n.read ? 400 : 700};">${esc(n.title)}</div>
              <div class="text-sm text-gray-500">${esc(n.message || n.body || '')}</div></div>
            <div class="text-sm text-gray-500">${jdate(n.created_at, true)}</div>
          </div>`).join('') : emptyState('اعلانی وجود ندارد.')}
      </div></div>`);
    $('#readAll').onclick = async () => {
      try { await api('POST', '/notifications/read-all', {}); toast('همه اعلان‌ها خوانده شد.', 'success'); route(); }
      catch (err) { toast(err.message, 'error'); }
    };
  }

  // ─── Pages: workflow & templates ───────────────────────────────────
  async function pageWorkflow() {
    const d = await api('GET', '/workflows');
    const defs = d.definitions || items(d);
    view(`${pageHead('گردش کار', 'تعریف مراحل تأیید و امضا؛ نسخه‌های منتشرشده تغییرناپذیرند', `<button class="btn btn-primary" id="newWf">گردش کار جدید</button>`)}
      <div class="card"><div class="card-body" style="padding:0;">
        ${defs.length ? `<div class="table-wrapper"><table class="table">
          <thead><tr><th>نام</th><th>نوع مکاتبه</th><th>نسخه</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${defs.map(w => `<tr>
            <td>${esc(w.name)}</td><td>${esc(label(TYPE, w.type))}</td>
            <td>${toFa(w.version ?? 1)}</td>
            <td>${w.status === 'published' ? 'منتشرشده' : w.status === 'inactive' ? 'غیرفعال' : 'پیش‌نویس'}</td>
            <td style="display:flex;gap:var(--space-2);">
              ${w.status !== 'published' ? `<button class="btn btn-success btn-xs" data-wf-publish="${esc(w.id)}">انتشار</button>` : ''}
              ${w.status === 'published' ? `<button class="btn btn-ghost btn-xs" data-wf-deact="${esc(w.id)}">غیرفعال‌سازی</button>` : ''}
            </td></tr>`).join('')}</tbody></table></div>`
          : emptyState('گردش کاری تعریف نشده است.')}
      </div></div>`);

    $('#newWf').onclick = () => formModal('گردش کار جدید', [
      { name: 'name', label: 'نام گردش کار', required: true },
      { name: 'code', label: 'کد یکتا (انگلیسی)', required: true, hint: 'مثال: WF-OUT-APPROVAL' },
      { name: 'type', label: 'نوع مکاتبه', type: 'select', options: Object.entries(TYPE) },
      { name: 'steps', label: 'مراحل (JSON)', type: 'textarea', rows: 6, required: true,
        value: JSON.stringify([{ name: 'بررسی مدیر بخش', type: 'approval', assignedRole: 'role-manager' }, { name: 'امضای مدیر عالی', type: 'signature', assignedRole: 'role-executive' }], null, 2),
        hint: 'هر مرحله شامل نام، نوع (approval/signature) و نقش مسئول است.' }
    ], 'ایجاد پیش‌نویس', v => {
      let steps;
      try { steps = JSON.parse(v.steps); } catch (_) { throw new Error('ساختار مراحل معتبر نیست.'); }
      return api('POST', '/workflows', { name: v.name, code: v.code, type: v.type, steps })
        .then(() => { toast('گردش کار ایجاد شد.', 'success'); route(); });
    });

    $('#pageContent').onclick = async e => {
      const p = e.target.closest('[data-wf-publish]');
      const x = e.target.closest('[data-wf-deact]');
      try {
        if (p) { await api('POST', `/workflows/${encodeURIComponent(p.dataset.wfPublish)}/publish`, {}); toast('گردش کار منتشر شد.', 'success'); route(); }
        if (x) { await api('POST', `/workflows/${encodeURIComponent(x.dataset.wfDeact)}/deactivate`, {}); toast('گردش کار غیرفعال شد.', 'success'); route(); }
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  async function pageTemplates() {
    const d = await api('GET', '/templates?limit=100');
    const list = items(d);
    view(`${pageHead('قالب‌های مکاتبه', 'قالب‌ها با متغیرهای سازمانی پر می‌شوند', `<button class="btn btn-primary" id="newTpl">قالب جدید</button>`)}
      <div class="card"><div class="card-body" style="padding:0;">
        ${list.length ? `<div class="table-wrapper"><table class="table">
          <thead><tr><th>نام</th><th>کد</th><th>نوع</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${list.map(t => `<tr>
            <td>${esc(t.name)}</td><td>${toFa(esc(t.code || ''))}</td><td>${esc(label(TYPE, t.type))}</td>
            <td>${t.published ? 'منتشرشده' : t.active === 0 ? 'غیرفعال' : 'پیش‌نویس'}</td>
            <td style="display:flex;gap:var(--space-2);">
              <button class="btn btn-ghost btn-xs" data-tpl-dup="${esc(t.id)}">رونوشت</button>
              ${!t.published ? `<button class="btn btn-success btn-xs" data-tpl-pub="${esc(t.id)}">انتشار</button>` : ''}
              ${t.active !== 0 ? `<button class="btn btn-ghost btn-xs" data-tpl-deact="${esc(t.id)}">غیرفعال‌سازی</button>` : ''}
            </td></tr>`).join('')}</tbody></table></div>`
          : emptyState('قالبی ثبت نشده است.')}
      </div></div>`);

    $('#newTpl').onclick = () => formModal('قالب جدید', [
      { name: 'name', label: 'نام قالب', required: true },
      { name: 'code', label: 'کد قالب (انگلیسی)', required: true, hint: 'مثال: TPL-LETTER-01' },
      { name: 'type', label: 'نوع مکاتبه', type: 'select', options: Object.entries(TYPE) },
      { name: 'description', label: 'توضیحات', type: 'textarea' },
      { name: 'subject', label: 'موضوع پیش‌فرض', hint: 'می‌تواند شامل {{subject}} باشد.' },
      { name: 'content', label: 'متن قالب', type: 'textarea', rows: 8, required: true,
        value: '{{organization_name}}\nشماره: {{letter_number}}\nتاریخ: {{letter_date}}\nگیرنده: {{recipient_name}}\n\n{{body}}\n\n{{signature_block}}',
        hint: 'متغیرها به صورت {{نام_متغیر}} درج می‌شوند.' }
    ], 'ایجاد قالب', v => api('POST', '/templates', v).then(() => { toast('قالب ایجاد شد.', 'success'); route(); }));

    $('#pageContent').onclick = async e => {
      const b = e.target.closest('[data-tpl-dup],[data-tpl-pub],[data-tpl-deact]');
      if (!b) return;
      const ds = b.dataset;
      try {
        if (ds.tplDup) await api('POST', `/templates/${encodeURIComponent(ds.tplDup)}/duplicate`, {});
        if (ds.tplPub) await api('POST', `/templates/${encodeURIComponent(ds.tplPub)}/publish`, {});
        if (ds.tplDeact) await api('POST', `/templates/${encodeURIComponent(ds.tplDeact)}/deactivate`, {});
        toast('عملیات انجام شد.', 'success'); route();
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  // ─── Pages: numbering ──────────────────────────────────────────────
  async function pageNumbering() {
    const d = await api('GET', '/numbering');
    const seqs = d.sequences || items(d);
    view(`${pageHead('شماره‌گذاری', 'دنباله‌های تراکنشی؛ شماره‌ها بدون تکرار تخصیص می‌یابند', `<button class="btn btn-primary" id="newSeq">دنباله جدید</button>`)}
      <div class="card"><div class="card-body" style="padding:0;">
        ${seqs.length ? `<div class="table-wrapper"><table class="table">
          <thead><tr><th>نام</th><th>نوع</th><th>پیشوند</th><th>آخرین شماره</th><th>عملیات</th></tr></thead>
          <tbody>${seqs.map(s => `<tr>
            <td>${esc(s.name)}</td><td>${esc(label(TYPE, s.type))}</td><td>${toFa(esc(s.prefix || ''))}</td>
            <td>${toFa(s.current_value ?? s.currentValue ?? 0)}</td>
            <td style="display:flex;gap:var(--space-2);">
              <button class="btn btn-primary btn-xs" data-seq-alloc="${esc(s.id)}">تخصیص شماره</button>
              <button class="btn btn-ghost btn-xs" data-seq-over="${esc(s.id)}">تنظیم دستی</button>
            </td></tr>`).join('')}</tbody></table></div>`
          : emptyState('دنباله‌ای تعریف نشده است.')}
      </div></div>`);

    $('#newSeq').onclick = () => formModal('دنباله شماره‌گذاری جدید', [
      { name: 'name', label: 'نام', required: true },
      { name: 'type', label: 'نوع دفتر', type: 'select', options: [['incoming', 'وارده'], ['outgoing', 'صادره'], ['internal', 'داخلی'], ['department', 'واحد']] },
      { name: 'prefix', label: 'پیشوند', required: true },
      { name: 'padding', label: 'تعداد رقم', type: 'number', value: '6' }
    ], 'ایجاد', v => api('POST', '/numbering', { ...v, padding: Number(v.padding || 6), yearFormat: 'solar', annualReset: true })
      .then(() => { toast('دنباله ایجاد شد.', 'success'); route(); }));

    $('#pageContent').onclick = e => {
      const a = e.target.closest('[data-seq-alloc]');
      const o = e.target.closest('[data-seq-over]');
      if (a) {
        api('POST', `/numbering/${encodeURIComponent(a.dataset.seqAlloc)}/allocate`, {})
          .then(r => { toast('شماره تخصیص یافت: ' + toFa(r.number?.number || r.number?.formatted || JSON.stringify(r.number)), 'success'); route(); })
          .catch(err => toast(err.message, 'error'));
      }
      if (o) {
        formModal('تنظیم دستی شماره', [
          { name: 'newNumber', label: 'شماره جدید', type: 'number', required: true },
          { name: 'reason', label: 'دلیل تغییر', type: 'textarea', required: true }
        ], 'ثبت تغییر', v => api('POST', `/numbering/${encodeURIComponent(o.dataset.seqOver)}/override`, { newNumber: Number(v.newNumber), reason: v.reason })
          .then(() => { toast('شماره به‌صورت دستی تنظیم شد.', 'success'); route(); }));
      }
    };
  }

  // ─── Pages: users ──────────────────────────────────────────────────
  async function pageUsers() {
    const [d, rd] = await Promise.all([api('GET', '/users?limit=200'), api('GET', '/users/roles')]);
    const list = items(d);
    const roles = rd.roles || items(rd);
    state.usersCache = list;
    view(`${pageHead('کاربران و نقش‌ها', `${faNum(list.length)} کاربر`, `<button class="btn btn-primary" id="newUser">کاربر جدید</button>`)}
      <div class="card mb-4"><div class="card-body" style="padding:0;">
        ${list.length ? `<div class="table-wrapper"><table class="table">
          <thead><tr><th>نام کاربری</th><th>نام</th><th>نقش</th><th>واحد</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${list.map(u => `<tr>
            <td>${toFa(esc(u.username))}</td><td>${esc((u.firstName || '') + ' ' + (u.lastName || ''))}</td>
            <td>${esc(label(ROLE, u.roleName))}</td><td>${esc(u.departmentName || '—')}</td>
            <td>${u.isActive === 0 || u.is_active === 0 ? 'غیرفعال' : 'فعال'}</td>
            <td>${u.roleName === 'superadmin' ? '' : `<button class="btn btn-danger btn-xs" data-user-off="${esc(u.id)}">غیرفعال‌سازی</button>`}</td>
          </tr>`).join('')}</tbody></table></div>` : emptyState('کاربری ثبت نشده است.')}
      </div></div>
      <div class="card"><div class="card-header"><div class="card-title">نقش‌ها</div></div><div class="card-body" style="padding:0;">
        <div class="table-wrapper"><table class="table"><thead><tr><th>نقش</th><th>توضیح</th></tr></thead>
        <tbody>${roles.map(r => `<tr><td>${esc(label(ROLE, r.name))}</td><td>${esc(r.description || '')}</td></tr>`).join('')}</tbody></table></div>
      </div></div>`);

    $('#newUser').onclick = () => formModal('کاربر جدید', [
      { name: 'username', label: 'نام کاربری', required: true },
      { name: 'password', label: 'رمز عبور اولیه', type: 'password', required: true },
      { name: 'firstName', label: 'نام', required: true },
      { name: 'lastName', label: 'نام خانوادگی', required: true },
      { name: 'roleId', label: 'نقش', type: 'select', required: true, options: roles.map(r => [r.id, label(ROLE, r.name)]) },
      { name: 'branchId', label: 'شعبه', type: 'select', required: true, options: [['br-main', 'شعبه اصلی'], ['br-north', 'شعبه شمال']] },
      { name: 'departmentId', label: 'واحد', type: 'select', required: true, options: [
        ['dep-secret', 'دبیرخانه'], ['dep-finance', 'مدیریت مالی'], ['dep-legal', 'امور حقوقی'],
        ['dep-hr', 'منابع انسانی'], ['dep-tech', 'فناوری اطلاعات'], ['dep-sales', 'فروش و بازاریابی']] }
    ], 'ایجاد کاربر', v => api('POST', '/users', v).then(() => { toast('کاربر ایجاد شد.', 'success'); route(); }));

    $('#pageContent').onclick = async e => {
      const b = e.target.closest('[data-user-off]');
      if (!b) return;
      try { await api('DELETE', `/users/${encodeURIComponent(b.dataset.userOff)}`); toast('کاربر غیرفعال شد.', 'success'); route(); }
      catch (err) { toast(err.message, 'error'); }
    };
  }

  // ─── Pages: reports & audit ────────────────────────────────────────
  async function pageReports() {
    const [d, scope] = await Promise.all([
      api('GET', '/dashboard/management'),
      api('GET', '/reports/correspondence'),
    ]);
    const byStatus = d.byStatus || {};
    const byType = d.byType || {};
    view(`${pageHead('گزارش‌های عملیاتی', 'وضعیت کلی مکاتبات سازمان',
      `<button class="btn btn-secondary" type="button" data-report-csv>خروجی CSV</button>`)}
      ${statCards([
        { label: 'کل مکاتبات', value: scope.total },
        { label: 'نرخ تکمیل (٪)', value: d.completionRate },
        { label: 'میانگین زمان پاسخ (ساعت)', value: d.avgResponseHours },
        { label: 'مکاتبات تکمیل‌شده', value: d.completedCount },
        { label: 'مکاتبات سررسیدگذشته', value: scope.overdue }
      ])}
      ${scope.truncated ? `<div class="alert alert-warning mb-4">بیش از حد مجاز مکاتبه وجود دارد؛ فیلترهای بیشتری اعمال کنید.</div>` : ''}
      <div class="grid grid-2">
        <div class="card"><div class="card-header"><div class="card-title">بر اساس وضعیت</div></div><div class="card-body">
          ${Object.keys(byStatus).length ? Object.entries(byStatus).map(([k, v]) => kv(label(STATUS, k), faNum(v))).join('') : emptyState('داده‌ای وجود ندارد.')}
        </div></div>
        <div class="card"><div class="card-header"><div class="card-title">بر اساس نوع</div></div><div class="card-body">
          ${Object.keys(byType).length ? Object.entries(byType).map(([k, v]) => kv(label(TYPE, k), faNum(v))).join('') : emptyState('داده‌ای وجود ندارد.')}
        </div></div>
      </div>`);
  }

  // Authorized report download. Goes through apiRaw so the Bearer token is sent.
  async function downloadReport(path, filename) {
    const res = await apiRaw('GET', path);
    if (!res.ok) {
      let msg = 'دریافت فایل انجام نشد.';
      try { msg = (await res.json()).message || msg; } catch (_) { /* keep default */ }
      throw new Error(msg);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  async function pageAudit() {
    const d = await api('GET', '/audit?limit=200');
    const list = items(d);
    view(`${pageHead('گزارش ممیزی', 'رویدادهای ثبت‌شده غیرقابل ویرایش هستند')}
      <div class="filter-bar mb-4"><input class="form-input" id="auditFilter" placeholder="جست‌وجو در رویدادها..."></div>
      <div class="card"><div class="card-body" style="padding:0;"><div class="table-wrapper" id="auditTable">${auditRows(list)}</div></div></div>`);
    $('#auditFilter').addEventListener('input', e => {
      const q = e.target.value.trim();
      $('#auditTable').innerHTML = auditRows(q ? list.filter(x => JSON.stringify(x).includes(q)) : list);
    });
  }
  function auditRows(list) {
    if (!list.length) return emptyState('رویدادی ثبت نشده است.');
    return `<table class="table"><thead><tr><th>زمان</th><th>رویداد</th><th>نوع موجودیت</th><th>کاربر</th><th>نقش</th></tr></thead>
      <tbody>${list.map(e => `<tr>
        <td>${jdate(e.created_at, true)}</td>
        <td>${esc(AUDIT_ACTION[e.action] || 'رویداد سامانه')}</td>
        <td>${esc(e.entity_type === 'letter' ? 'مکاتبه' : e.entity_type || '—')}</td>
        <td>${esc(e.actor_name || e.actor_id || '—')}</td>
        <td>${esc(label(ROLE, e.actor_role))}</td></tr>`).join('')}</tbody></table>`;
  }

  // ─── Documents, signatures, print and export ───────────────────────
  const ATT_CATEGORY = { primary: 'سند اصلی', scan: 'اسکن مکاتبه', supporting: 'پیوست', supplementary: 'مستندات تکمیلی' };
  const SIG_TYPE = { visual: 'تصویری (نمایشی)', cryptographic: 'رمزنگاری (Ed25519)' };
  const SIG_RESULT = {
    valid: 'معتبر؛ محتوا پس از امضا تغییر نکرده',
    appearance_only: 'نمایشی؛ بدون تأیید رمزنگاری',
    content_changed: 'محتوا پس از امضا تغییر کرده است',
    invalid: 'امضای نامعتبر',
    revoked: 'لغوشده',
  };
  const MAX_UPLOAD = 10 * 1024 * 1024;
  const ATT_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.txt';
  const SIGNABLE = ['approved', 'registered'];
  let pendingVersionFor = null;

  function sizeText(bytes) {
    const n = Number(bytes) || 0;
    return n >= 1048576 ? toFa((n / 1048576).toFixed(1)) + ' مگابایت' : toFa(Math.max(1, Math.round(n / 1024))) + ' کیلوبایت';
  }
  function readAsBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',').pop());
      r.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
      r.readAsDataURL(file);
    });
  }
  function checkFile(file) {
    if (!file) throw new Error('فایلی انتخاب نشده است.');
    if (file.size > MAX_UPLOAD) throw new Error('حجم فایل بیش از ۱۰ مگابایت است.');
  }

  async function attachmentsHtml(l) {
    const list = items(await api('GET', `/letters/${encodeURIComponent(l.id)}/attachments`));
    const editable = ['draft', 'submitted', 'approved'].includes(l.status);
    const upload = editable
      ? `<div class="card mb-4"><div class="card-header"><div class="card-title">بارگذاری پیوست</div></div><div class="card-body">
          <div class="grid grid-2">
            <div class="form-group"><label class="form-label" for="attCat">دسته پیوست</label>
              <select class="form-select" id="attCat">${Object.entries(ATT_CATEGORY).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
            <div class="form-group"><label class="form-label" for="attFile">فایل</label>
              <input class="form-input" type="file" id="attFile" accept="${ATT_ACCEPT}">
              <div class="form-hint">PDF، Word، تصویر یا متن ساده تا ۱۰ مگابایت. نوع فایل از روی محتوای واقعی آن بررسی می‌شود.</div></div>
          </div>
          <button class="btn btn-primary" type="button" data-att-upload>بارگذاری</button>
        </div></div>`
      : `<div class="card mb-4"><div class="card-body text-sm text-gray-500">این مکاتبه شماره‌گذاری شده و پیوست‌های آن قفل است.</div></div>`;
    const rows = list.map(a => `<tr>
        <td>${esc(a.filename)}</td>
        <td>${esc(ATT_CATEGORY[a.category] || a.category)}</td>
        <td>${toFa(a.version)}</td>
        <td>${sizeText(a.file_size)}</td>
        <td>${esc(a.uploader_name || '—')}</td>
        <td>${jdate(a.uploaded_at, true)}</td>
        <td dir="ltr" class="text-sm" title="SHA-256">${esc((a.checksum || '').slice(0, 12))}…</td>
        <td style="display:flex;gap:var(--space-2);flex-wrap:wrap;">
          <button class="btn btn-ghost btn-xs" type="button" data-att-download="${esc(a.id)}" data-name="${esc(a.filename)}">دریافت</button>
          <button class="btn btn-ghost btn-xs" type="button" data-att-versions="${esc(a.id)}">نسخه‌ها</button>
          ${editable ? `<button class="btn btn-secondary btn-xs" type="button" data-att-newver="${esc(a.id)}">نسخه جدید</button>` : ''}
        </td></tr>`).join('');
    return `${upload}
      <div class="card"><div class="card-body" style="padding:0;">
        ${list.length ? `<div class="table-wrapper"><table class="table"><thead><tr>
          <th>نام فایل</th><th>دسته</th><th>نسخه</th><th>حجم</th><th>بارگذارکننده</th><th>تاریخ</th><th>اثرانگشت</th><th>عملیات</th>
          </tr></thead><tbody>${rows}</tbody></table></div>` : emptyState('پیوستی برای این مکاتبه ثبت نشده است.')}
      </div></div>
      <input type="file" id="attVersionFile" accept="${ATT_ACCEPT}" style="display:none;">`;
  }

  async function signaturesHtml(l) {
    const [sigs, prof] = await Promise.all([
      api('GET', `/letters/${encodeURIComponent(l.id)}/signatures`),
      api('GET', '/signatures/profile').catch(() => ({ profile: null })),
    ]);
    const list = items(sigs);
    const hasProfile = !!(prof && prof.profile);
    const img = hasProfile ? await imageObjectUrl('/signatures/profile/image') : null;
    const canSign = can('letter:sign');
    const signable = SIGNABLE.includes(l.status);

    const profileCard = `<div class="card mb-4"><div class="card-header"><div class="card-title">تصویر امضای من</div></div><div class="card-body">
        <div style="display:flex;gap:var(--space-4);align-items:center;flex-wrap:wrap;">
          <div style="width:220px;height:90px;border:1px dashed var(--gray-300);border-radius:var(--radius-md);display:flex;align-items:center;justify-content:center;background:#fff;">
            ${img ? `<img src="${img}" alt="تصویر امضا" style="max-width:200px;max-height:80px;">` : '<span class="text-sm text-gray-500">تصویری ثبت نشده است</span>'}
          </div>
          <div style="flex:1;min-width:240px;">
            <input class="form-input" type="file" id="sigFile" accept=".png,.jpg,.jpeg,.webp">
            <div class="form-hint">تصویر PNG، JPG یا WEBP تا ۲ مگابایت. تصویر امضا فقط جنبه نمایشی دارد و تأیید رمزنگاری نیست.</div>
            <button class="btn btn-secondary btn-sm" type="button" data-profile-save style="margin-top:var(--space-2);">ذخیره تصویر امضا</button>
          </div>
        </div></div></div>`;

    const rows = list.map(s => `<tr>
        <td>${esc(s.signer_name || '—')}</td>
        <td>${esc(SIG_TYPE[s.signature_type] || s.signature_type)}</td>
        <td>${jdate(s.signed_at, true)}</td>
        <td dir="ltr" class="text-sm">${esc((s.content_hash || '').slice(0, 12))}…</td>
        <td>${s.revoked ? 'لغوشده' : 'فعال'}</td></tr>`).join('');

    const actions = `<div style="display:flex;gap:var(--space-2);flex-wrap:wrap;align-items:center;">
        ${canSign && signable ? `
          <button class="btn btn-secondary btn-sm" type="button" data-sign="visual" ${hasProfile ? '' : 'disabled title="ابتدا تصویر امضا را ذخیره کنید"'}>ثبت امضای تصویری</button>
          <button class="btn btn-primary btn-sm" type="button" data-sign="cryptographic">ثبت امضای رمزنگاری‌شده</button>` : ''}
        <button class="btn btn-ghost btn-sm" type="button" data-verify>بررسی یکپارچگی</button>
      </div>
      ${!signable ? `<div class="text-sm text-gray-500" style="margin-top:var(--space-2);">امضا فقط در وضعیت «تأییدشده» یا «شماره‌گذاری‌شده» امکان‌پذیر است.</div>` : ''}
      ${canSign ? '' : `<div class="text-sm text-gray-500" style="margin-top:var(--space-2);">دسترسی امضا برای نقش شما فعال نیست؛ امکان مشاهده و بررسی وجود دارد.</div>`}`;

    return `${profileCard}
      <div class="card mb-4"><div class="card-header"><div class="card-title">امضاهای این مکاتبه</div></div><div class="card-body">
        ${actions}
        <div style="margin-top:var(--space-4);">
          ${list.length ? `<div class="table-wrapper"><table class="table"><thead><tr><th>امضاکننده</th><th>نوع</th><th>زمان</th><th>نسخه (اثرانگشت)</th><th>وضعیت</th></tr></thead><tbody>${rows}</tbody></table></div>`
            : emptyState('هنوز امضایی ثبت نشده است.')}
        </div>
        <div id="verifyResult" style="margin-top:var(--space-4);"></div>
      </div></div>`;
  }

  function bindLetterTabs(l) {
    const pc = $('#pageContent');
    pc.onclick = async e => {
      const t = e.target;
      const btn = sel => t.closest(sel);
      try {
        if (btn('[data-att-upload]')) {
          const file = $('#attFile').files[0];
          checkFile(file);
          const contentBase64 = await readAsBase64(file);
          await api('POST', `/letters/${encodeURIComponent(l.id)}/attachments`, { filename: file.name, contentBase64, category: $('#attCat').value });
          toast('پیوست بارگذاری شد.', 'success'); route(); return;
        }
        const dl = btn('[data-att-download]');
        if (dl) return downloadFile(`/attachments/${dl.dataset.attDownload}/download`, dl.dataset.name);
        const vr = btn('[data-att-versions]');
        if (vr) return showVersions(vr.dataset.attVersions);
        const nv = btn('[data-att-newver]');
        if (nv) { pendingVersionFor = nv.dataset.attNewver; $('#attVersionFile').click(); return; }
        const sg = btn('[data-sign]');
        if (sg) {
          const type = sg.dataset.sign;
          if (type === 'cryptographic' && !window.confirm('امضای رمزنگاری‌شده برای نسخه فعلی ثبت می‌شود و با تغییر محتوا نامعتبر می‌گردد. ادامه می‌دهید؟')) return;
          await api('POST', `/letters/${encodeURIComponent(l.id)}/signatures`, { type });
          toast('امضا ثبت شد.', 'success'); route(); return;
        }
        if (btn('[data-verify]')) return verifyNow(l);
        if (btn('[data-profile-save]')) {
          const file = $('#sigFile').files[0];
          checkFile(file);
          const contentBase64 = await readAsBase64(file);
          await api('PUT', '/signatures/profile', { contentBase64 });
          toast('تصویر امضا ذخیره شد.', 'success'); route(); return;
        }
      } catch (err) { toast(err.message, 'error'); }
    };
    pc.onchange = async e => {
      if (e.target.id === 'attVersionFile' && e.target.files[0] && pendingVersionFor) {
        const file = e.target.files[0];
        const attId = pendingVersionFor;
        pendingVersionFor = null;
        e.target.value = '';
        try {
          checkFile(file);
          const contentBase64 = await readAsBase64(file);
          await api('POST', `/attachments/${encodeURIComponent(attId)}/versions`, { filename: file.name, contentBase64 });
          toast('نسخه جدید ثبت شد.', 'success'); route();
        } catch (err) { toast(err.message, 'error'); }
      }
    };
  }

  async function showVersions(attId) {
    const list = items(await api('GET', `/attachments/${encodeURIComponent(attId)}/versions`));
    openModal('نسخه‌های پیوست', `<div class="table-wrapper"><table class="table">
      <thead><tr><th>نسخه</th><th>نام فایل</th><th>حجم</th><th>بارگذارکننده</th><th>تاریخ</th><th>دریافت</th></tr></thead>
      <tbody>${list.map(v => `<tr><td>${toFa(v.version)}</td><td>${esc(v.filename)}</td><td>${sizeText(v.file_size)}</td>
        <td>${esc(v.uploader_name || '—')}</td><td>${jdate(v.created_at, true)}</td>
        <td><button class="btn btn-ghost btn-xs" type="button" data-ver-dl="${esc(attId)}" data-ver="${v.version}" data-name="${esc(v.filename)}">دریافت</button></td></tr>`).join('')}</tbody></table></div>`);
    $('#modalContainer').onclick = e => {
      const b = e.target.closest('[data-ver-dl]');
      if (b) downloadFile(`/attachments/${b.dataset.verDl}/download?version=${b.dataset.ver}`, b.dataset.name).catch(err => toast(err.message, 'error'));
    };
  }

  async function verifyNow(l) {
    const d = await api('POST', `/letters/${encodeURIComponent(l.id)}/signatures/verify`, {});
    const box = $('#verifyResult');
    if (!box) return;
    const sigs = d.signatures || [];
    box.innerHTML = `<div class="text-sm" style="margin-bottom:var(--space-2);">کلید بررسی: <span dir="ltr">${esc(d.publicKeyId || '')}</span> · الگوریتم: Ed25519</div>
      ${sigs.length ? `<div class="table-wrapper"><table class="table"><thead><tr><th>نوع</th><th>امضاکننده</th><th>نتیجه</th></tr></thead><tbody>
        ${sigs.map(s => `<tr><td>${esc(SIG_TYPE[s.signature_type] || s.signature_type)}</td><td>${esc(s.signer_name || '—')}</td>
        <td>${esc(SIG_RESULT[s.result] || s.result)}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="text-sm text-gray-500">امضایی برای بررسی وجود ندارد.</div>'}
      <div class="text-sm text-gray-500" style="margin-top:var(--space-2);">امضای تصویری فقط نمایشی است و در بررسی رمزنگاری لحاظ نمی‌شود.</div>`;
  }

  // Print-ready A4 sheet. Browser "Save as PDF" produces the PDF; Persian shaping is handled by the browser.
  async function pagePrint(id) {
    const l = (await api('GET', `/letters/${encodeURIComponent(id)}`)).letter;
    const sigs = items(await api('GET', `/letters/${encodeURIComponent(id)}/signatures`));
    const ver = await api('POST', `/letters/${encodeURIComponent(id)}/signatures/verify`, {}).catch(() => ({ signatures: [] }));
    const result = {};
    (ver.signatures || []).forEach(s => { result[s.id] = s.result; });
    const atts = items(await api('GET', `/letters/${encodeURIComponent(id)}/attachments`));
    const imgs = {};
    for (const s of sigs) {
      if (s.signature_type === 'visual' && !(s.signer_id in imgs)) imgs[s.signer_id] = await imageObjectUrl(`/signatures/users/${s.signer_id}/image`);
    }
    view(`
      <div class="no-print" style="display:flex;gap:var(--space-2);margin-bottom:var(--space-4);">
        <button class="btn btn-primary" type="button" onclick="window.print()">چاپ یا ذخیره به‌صورت PDF</button>
        <a class="btn btn-ghost" href="#/letter/${esc(id)}">بازگشت</a>
      </div>
      <article class="print-sheet" dir="rtl">
        <header class="print-head">
          <div class="print-org">سازمان</div>
          <div class="print-meta">
            <div>شماره: ${toFa(esc(l.letter_number || 'شماره‌گذاری نشده'))}</div>
            <div>تاریخ: ${jdate(l.letter_date || l.created_at)}</div>
          </div>
        </header>
        <div class="print-title">${esc(label(TYPE, l.type))}</div>
        <table class="print-table">
          <tr><th>گیرنده</th><td>${esc(l.recipient_name || '—')} ${l.recipient_position ? '— ' + esc(l.recipient_position) : ''}</td></tr>
          <tr><th>موضوع</th><td>${esc(l.subject_fa)}</td></tr>
        </table>
        <div class="print-body">${sanitizeHtml(l.body_fa)}</div>
        <section class="print-sigs">
          ${sigs.length ? sigs.map(s => `<div class="print-sig">
              <div class="print-sig-name">${esc(s.signer_name || '—')}</div>
              ${s.signer_position ? `<div class="text-sm">${esc(s.signer_position)}</div>` : ''}
              ${s.signature_type === 'visual' && imgs[s.signer_id] ? `<img src="${imgs[s.signer_id]}" alt="امضا">` : ''}
              <div class="text-sm">${esc(SIG_TYPE[s.signature_type] || '')}</div>
              <div class="text-sm">${jdate(s.signed_at, true)}</div>
              <div class="text-sm">${esc(SIG_RESULT[result[s.id]] || '')}</div>
              ${s.key_id ? `<div class="text-sm" dir="ltr">Key: ${esc(s.key_id)}</div>` : ''}
            </div>`).join('') : '<div class="text-sm">امضایی ثبت نشده است.</div>'}
        </section>
        ${atts.length ? `<section class="print-atts"><div class="print-atts-title">پیوست‌ها (${toFa(atts.length)})</div>
          <ol>${atts.map(a => `<li>${esc(a.filename)} — نسخه ${toFa(a.version)} — ${esc((a.checksum || '').slice(0, 16))}…</li>`).join('')}</ol></section>` : ''}
        <footer class="print-foot">سند چاپ‌شده از سامانه مکاتبات اداری — ${jdate(new Date().toISOString(), true)}</footer>
      </article>`);
  }

  // Template picker inside the editor. Renders server-side, keeps the current body in place of {{body}}.
  async function bindTemplatePicker(editor) {
    const sel = $('#tplPick');
    if (!sel) return;
    try {
      const list = items(await api('GET', '/templates?limit=100')).filter(t => t.active !== 0 && t.is_active !== 0);
      sel.innerHTML = '<option value="">درج از قالب…</option>' + list.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
    } catch (_) {
      sel.innerHTML = '<option value="">قالب‌ها در دسترس نیستند</option>';
    }
    sel.onchange = async () => {
      const id = sel.value;
      sel.value = '';
      if (!id) return;
      const hasText = editor.textContent.trim().length > 0;
      if (hasText && !window.confirm('متن فعلی با متن قالب جایگزین می‌شود. ادامه می‌دهید؟')) return;
      const marker = '%%BODY%%';
      const prevBody = editor.innerHTML;
      try {
        const r = await api('POST', `/templates/${encodeURIComponent(id)}/render`, { variables: {
          organization_name: 'سازمان',
          letter_number: '',
          letter_date: jdate(new Date().toISOString()),
          recipient_name: $('#lRecipient').value.trim(),
          recipient_position: $('#lRecipientPos').value.trim(),
          subject: $('#lSubject').value.trim(),
          body: marker,
          sender_name: $('#lSender').value.trim(),
          sender_position: $('#lSenderPos').value.trim(),
          signature_block: '',
          attachments_count: '۰',
        } });
        const lines = String(r.rendered || '').split('\n');
        let html = lines.map(line => {
          const t = line.trim();
          if (t === marker) return marker;
          return t ? `<p>${esc(t)}</p>` : '<p><br></p>';
        }).join('');
        html = html.includes(marker) ? html.replace(marker, prevBody) : html + prevBody;
        editor.innerHTML = html;
        toast('متن قالب درج شد.', 'success');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  // Inbox sections (kept client-side on top of the inbox and letter list endpoints).
  const INBOX_TABS = [['all', 'همه'], ['referrals', 'ارجاعات'], ['approvals', 'تأیید و امضا'], ['tasks', 'وظایف'], ['drafts', 'پیش‌نویس‌ها'], ['pending', 'در انتظار تأیید']];

  async function pageInbox(_a, qs) {
    const tab = qs.get('tab') || 'all';
    const tabs = `<div class="tabs mb-4">${INBOX_TABS.map(([k, t]) => `<a class="tab ${k === tab ? 'active' : ''}" href="#/inbox?tab=${k}">${esc(t)}</a>`).join('')}</div>`;
    let body;
    if (tab === 'drafts' || tab === 'pending') {
      const status = tab === 'drafts' ? 'draft' : 'submitted';
      const d = await api('GET', `/letters?status=${status}&limit=100`);
      body = `<div class="card"><div class="card-body" style="padding:0;">${letterTable(items(d))}</div></div>`;
    } else {
      const list = items(await api('GET', '/inbox'));
      const kind = it => (it.type === 'referral' ? 'referrals' : it.type === 'task' ? 'tasks' : 'approvals');
      const shown = tab === 'all' ? list : list.filter(it => kind(it) === tab);
      body = `<div class="card"><div class="card-body" id="inboxBody">${inboxRows(shown)}</div></div>`;
    }
    view(`${pageHead('کارتابل', 'ارجاعیه‌ها، تأییدها، امضاها و وظایف شما')}${tabs}${body}`);
    const ib = $('#inboxBody');
    if (ib) ib.onclick = async e => {
      const b = e.target.closest('[data-complete]');
      if (!b) return;
      try {
        await api('POST', `/inbox/${encodeURIComponent(b.dataset.complete)}/complete`, {});
        toast('مورد کارتابل انجام شد.', 'success'); route();
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function inboxRows(list) {
    if (!list.length) return emptyState('موردی در این بخش وجود ندارد.');
    return list.map(it => {
      const id = it.id || it.itemId;
      const lid = it.letterId || it.letter_id || (it.letter && it.letter.id);
      const kindLabel = it.type === 'referral' ? 'ارجاعیه' : it.type === 'task' ? 'وظیفه' : 'گردش کار';
      return `<div style="display:flex;justify-content:space-between;gap:var(--space-3);padding:var(--space-3) 0;border-bottom:1px solid var(--gray-200);align-items:center;flex-wrap:wrap;">
        <div><div style="font-weight:600;">${esc(it.title)}</div>
          <div class="text-sm text-gray-500">${esc(kindLabel)} · مهلت: ${jdate(it.deadline_at || it.deadlineAt)}</div></div>
        <div style="display:flex;gap:var(--space-2);">
          ${lid ? `<button class="btn btn-ghost btn-sm" type="button" data-go="#/letter/${esc(lid)}">مشاهده مکاتبه</button>` : ''}
          <button class="btn btn-success btn-sm" type="button" data-complete="${esc(id)}">انجام شد</button>
        </div></div>`;
    }).join('');
  }

  // CSV export (UTF-8 with BOM so Excel and LibreOffice display Persian correctly).
  async function exportCsv() {
    const d = await api('GET', '/letters?limit=500');
    const rows = [['شماره', 'نوع', 'موضوع', 'فرستنده', 'گیرنده', 'وضعیت', 'تاریخ ایجاد']];
    items(d).forEach(l => rows.push([
      l.letter_number || '', label(TYPE, l.type), l.subject_fa, l.sender_name || '', l.recipient_name || '',
      label(STATUS, l.status), jdate(l.created_at),
    ]));
    const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'correspondence.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  // ─── Router ────────────────────────────────────────────────────────
  const ROUTES = {
    dashboard: pageDashboard, correspondence: pageCorrespondence, letter: pageLetter,
    new: pageNewLetter, edit: pageEditLetter, inbox: pageInbox, tasks: pageTasks,
    archive: pageArchive, workflow: pageWorkflow, templates: pageTemplates,
    numbering: pageNumbering, users: pageUsers, reports: pageReports, audit: pageAudit,
    notifications: pageNotifications, search: pageSearch
  };

  async function route() {
    if (!state.user) return;
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathPart, query = ''] = raw.split('?');
    const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
    const name = parts[0] || 'dashboard';
    const fn = ROUTES[name] || pageDashboard;
    $$('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.route === name));
    $('#pageTitle').textContent = TITLES[name] || 'داشبورد';
    $('#sidebar').classList.remove('open');
    $('#pageContent').onclick = null;
    $('#pageContent').onchange = null;
    view(`<div class="empty-state"><div class="empty-state-text">در حال بارگذاری...</div></div>`);
    try {
      await fn(parts.slice(1), new URLSearchParams(query));
    } catch (e) {
      view(`<div class="empty-state"><div class="empty-state-title">خطا</div><div class="empty-state-text">${esc(e.message)}</div></div>`);
    }
  }

  // ─── Boot ──────────────────────────────────────────────────────────
  function bindGlobal() {
    document.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (go) { location.hash = go.dataset.go; return; }
      if (e.target.closest('[data-csv]')) exportCsv().catch(err => toast(err.message, 'error'));
      if (e.target.closest('[data-report-csv]')) downloadReport('/reports/correspondence/export?format=csv', 'correspondence-report.csv').catch(err => toast(err.message, 'error'));
    });
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const u = $('#loginUsername').value.trim();
      const p = $('#loginPassword').value;
      const err = $('#loginError');
      err.style.display = 'none';
      if (!u || !p) { err.textContent = 'نام کاربری و رمز عبور را وارد کنید.'; err.style.display = ''; return; }
      try {
        await login(u, p);
        if (!location.hash) location.hash = '#/dashboard';
        route();
      } catch (ex) {
        err.textContent = ex.message || 'ورود ناموفق بود.';
        err.style.display = '';
      }
    });
    $('#logoutBtn').onclick = logout;
    $('#notifBtn').onclick = () => { location.hash = '#/notifications'; };
    $('#globalSearch').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const q = e.target.value.trim();
        if (q) location.hash = '#/search?q=' + encodeURIComponent(q);
      }
    });
    $('#mobileMenuBtn').onclick = () => $('#sidebar').classList.toggle('open');
    window.addEventListener('hashchange', route);
  }

  async function boot() {
    bindGlobal();
    if (!getToken()) return showLogin();
    try {
      const me = await api('GET', '/auth/me');
      state.user = me.user;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        showLogin('خطا در اتصال به سرور: ' + e.message);
      }
      return;
    }
    showApp();
    if (!location.hash) location.hash = '#/dashboard';
    route();
  }

  window.app = { route, toast, api, logout };
  document.addEventListener('DOMContentLoaded', boot);
})();
