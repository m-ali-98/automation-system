'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, items } from '../lib/api';
import { DISPATCH_METHOD, REFERRAL_TYPE } from '../lib/labels';
import { useToast } from '../app/_providers/toast';
import { useAuth } from '../app/_providers/auth';
import { FormDialog } from './ui';

/**
 * Actions available for a letter, by status and permission. Each action calls the
 * lifecycle endpoint and then asks the page to reload.
 */
export default function LetterActions({ letter, onChanged }) {
  const { can } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  const id = letter.id;
  const status = letter.status;
  const actions = [];

  const add = (key, text, tone = 'ghost', perm) => {
    if (perm && !can(perm)) return;
    actions.push({ key, text, tone });
  };

  if (status === 'draft') {
    add('edit', 'ویرایش', 'ghost', 'letter:update');
    add('submit', 'ارسال برای تأیید', 'primary', 'letter:submit');
    add('cancel', 'لغو', 'danger', 'letter:cancel');
  }
  if (status === 'submitted') {
    add('approve', 'تأیید', 'gold', 'letter:approve');
    add('return', 'بازگشت برای اصلاح', 'ghost', 'letter:approve');
    add('reject', 'رد', 'danger', 'letter:reject');
  }
  if (status === 'approved') add('register', 'شماره‌گذاری و ثبت', 'primary', 'letter:register');
  if (status === 'registered') add('dispatch', 'ثبت ارسال', 'primary', 'letter:dispatch');
  if (status === 'dispatched') add('respond', 'ثبت پاسخ', 'ghost', 'letter:response');
  if (status === 'responded') add('archive', 'بایگانی', 'primary', 'letter:archive');
  if (!['archived', 'cancelled'].includes(status)) add('refer', 'ارجاع', 'ghost', 'letter:refer');

  const done = (msg) => {
    toast(msg, 'success');
    setDialog(null);
    setBusy(false);
    onChanged();
  };

  async function openRefer() {
    try {
      const users = items(await api('GET', '/users?limit=200'));
      setDialog({ kind: 'refer', users });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function handle(key) {
    switch (key) {
      case 'edit': router.push(`/letters/${id}/edit`); return;
      case 'submit':
        setBusy(true);
        api('POST', `/letters/${id}/submit`, {})
          .then(() => done('مکاتبه برای تأیید ارسال شد.'))
          .catch(err => { setBusy(false); toast(err.message, 'error'); });
        return;
      case 'refer': openRefer(); return;
      default: setDialog({ kind: key });
    }
  }

  const runWithDialog = (promiseFn, msg) => async values => {
    await promiseFn(values);
    done(msg);
  };

  return (
    <>
      <div className="action-bar">
        <Link className="btn btn-ghost" href={`/letters/${id}/print`}>چاپ و PDF</Link>
        {actions.map(a => (
          <button key={a.key} type="button" disabled={busy}
            className={`btn ${a.tone === 'primary' ? 'btn-primary' : a.tone === 'gold' ? 'btn-gold' : a.tone === 'danger' ? 'btn-danger' : 'btn-ghost'}`}
            onClick={() => handle(a.key)}>
            {a.text}
          </button>
        ))}
      </div>

      {dialog?.kind === 'approve' && (
        <FormDialog title="تأیید مکاتبه" submitLabel="تأیید" onClose={() => setDialog(null)}
          fields={[{ name: 'comment', label: 'یادداشت تأیید', type: 'textarea' }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/approve`, { comment: v.comment }), 'مکاتبه تأیید شد.')} />
      )}
      {dialog?.kind === 'reject' && (
        <FormDialog title="رد مکاتبه" submitLabel="ثبت رد" danger onClose={() => setDialog(null)}
          fields={[{ name: 'reason', label: 'دلیل رد', type: 'textarea', required: true }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/reject`, { reason: v.reason }), 'مکاتبه رد شد.')} />
      )}
      {dialog?.kind === 'return' && (
        <FormDialog title="بازگشت برای اصلاح" submitLabel="بازگشت" onClose={() => setDialog(null)}
          fields={[{ name: 'reason', label: 'توضیح اصلاح', type: 'textarea', required: true }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/return`, { reason: v.reason }), 'مکاتبه برای اصلاح بازگشت.')} />
      )}
      {dialog?.kind === 'cancel' && (
        <FormDialog title="لغو مکاتبه" submitLabel="لغو مکاتبه" danger onClose={() => setDialog(null)}
          fields={[{ name: 'reason', label: 'دلیل لغو', type: 'textarea', required: true }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/cancel`, { reason: v.reason, authority: 'secretariat' }), 'مکاتبه لغو شد.')} />
      )}
      {dialog?.kind === 'register' && (
        <FormDialog title="شماره‌گذاری و ثبت" submitLabel="ثبت و شماره‌گذاری" onClose={() => setDialog(null)}
          intro="شماره مکاتبه از دنباله دفتر انتخاب‌شده تخصیص می‌یابد و پس از آن موضوع و متن قفل می‌شود."
          fields={[{
            name: 'registerType', label: 'دفتر ثبت', type: 'select',
            value: ['incoming', 'outgoing', 'internal'].includes(letter.type) ? letter.type : 'outgoing',
            options: [['incoming', 'وارده'], ['outgoing', 'صادره'], ['internal', 'داخلی']],
          }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/register`, { registerType: v.registerType }), 'شماره مکاتبه تخصیص یافت.')} />
      )}
      {dialog?.kind === 'dispatch' && (
        <FormDialog title="ثبت ارسال" submitLabel="ثبت ارسال" onClose={() => setDialog(null)}
          fields={[
            { name: 'method', label: 'روش ارسال', type: 'select', options: DISPATCH_METHOD },
            { name: 'evidence', label: 'شماره رهگیری یا مدرک', ltr: true },
          ]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/dispatch`, { method: v.method || 'hand', evidence: v.evidence }), 'ارسال ثبت شد.')} />
      )}
      {dialog?.kind === 'respond' && (
        <FormDialog title="ثبت پاسخ" submitLabel="ثبت پاسخ" onClose={() => setDialog(null)}
          fields={[{ name: 'responseLetterId', label: 'شناسه مکاتبه پاسخ (اختیاری)', ltr: true }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/respond`, { responseLetterId: v.responseLetterId || undefined }), 'پاسخ ثبت شد.')} />
      )}
      {dialog?.kind === 'archive' && (
        <FormDialog title="بایگانی مکاتبه" submitLabel="بایگانی" onClose={() => setDialog(null)}
          fields={[{ name: 'archiveRef', label: 'شماره بایگانی', required: true, ltr: true }]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/archive`, { archiveRef: v.archiveRef }), 'مکاتبه بایگانی شد.')} />
      )}
      {dialog?.kind === 'refer' && (
        <FormDialog title="ارجاع مکاتبه" submitLabel="ارجاع" onClose={() => setDialog(null)}
          fields={[
            { name: 'toUserId', label: 'ارجاع به', type: 'select', required: true, placeholder: 'انتخاب کنید',
              options: dialog.users.map(u => [u.id, `${u.firstName || ''} ${u.lastName || ''} (${u.username})`.trim()]) },
            { name: 'type', label: 'نوع ارجاع', type: 'select', options: REFERRAL_TYPE },
            { name: 'deadlineAt', label: 'مهلت (اختیاری)', type: 'datetime-local', ltr: true },
            { name: 'note', label: 'یادداشت', type: 'textarea' },
          ]}
          onSubmit={runWithDialog(v => api('POST', `/letters/${id}/refer`, {
            toUserId: v.toUserId, type: v.type || 'refer', note: v.note || undefined,
            deadlineAt: v.deadlineAt ? new Date(v.deadlineAt).toISOString() : undefined,
          }), 'مکاتبه ارجاع شد.')} />
      )}
    </>
  );
}
