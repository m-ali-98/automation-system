'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, items } from '../lib/api';
import { CONFIDENTIALITY, PRIORITY, TEMPLATE_VARS, TYPE } from '../lib/labels';
import { jdate, toFa } from '../lib/format';
import { sanitizeHtml } from '../lib/sanitize';
import { useLoader } from '../lib/hooks';
import { useToast } from '../app/_providers/toast';
import { Field, PageHead, Sheet } from './ui';

const TOOLS = [
  ['bold', 'ضخیم'], ['italic', 'مورب'], ['underline', 'زیرخط'], ['|'],
  ['justifyRight', 'راست‌چین'], ['justifyCenter', 'وسط‌چین'], ['justifyLeft', 'چپ‌چین'], ['|'],
  ['insertUnorderedList', 'فهرست'], ['insertOrderedList', 'فهرست شماره‌دار'], ['|'],
  ['undo', 'بازگردانی'], ['redo', 'انجام مجدد'],
];

export default function LetterForm({ letter }) {
  const isEdit = !!letter;
  const router = useRouter();
  const toast = useToast();
  const editorRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [v, setV] = useState(() => ({
    type: letter?.type || 'outgoing',
    priority: letter?.priority || 'normal',
    confidentiality: letter?.confidentiality || 'normal',
    subject_fa: letter?.subject_fa || '',
    sender_name: letter?.sender_name || '',
    sender_position: letter?.sender_position || '',
    recipient_name: letter?.recipient_name || '',
    recipient_position: letter?.recipient_position || '',
    cc: letter?.cc || '',
  }));

  const templates = useLoader(() => api('GET', '/templates?limit=100').then(r => items(r).filter(t => t.active !== 0 && t.is_active !== 0)), []);

  // The editor is uncontrolled: React sets its content once, then the user owns it.
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = sanitizeHtml(letter?.body_fa || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letter?.id]);

  const set = (name, value) => setV(s => ({ ...s, [name]: value }));

  function command(cmd) {
    editorRef.current?.focus();
    document.execCommand(cmd, false, null);
  }

  function insertVariable(token) {
    editorRef.current?.focus();
    document.execCommand('insertText', false, token);
  }

  async function applyTemplate(id) {
    const editor = editorRef.current;
    if (!editor || !id) return;
    const hasText = editor.textContent.trim().length > 0;
    if (hasText && !window.confirm('متن فعلی با متن قالب جایگزین می‌شود. ادامه می‌دهید؟')) return;
    const marker = '%%BODY%%';
    const prevBody = editor.innerHTML;
    try {
      const r = await api('POST', `/templates/${encodeURIComponent(id)}/render`, { variables: {
        organization_name: 'سازمان',
        letter_number: '',
        letter_date: jdate(new Date().toISOString()),
        recipient_name: v.recipient_name.trim(),
        recipient_position: v.recipient_position.trim(),
        subject: v.subject_fa.trim(),
        body: marker,
        sender_name: v.sender_name.trim(),
        sender_position: v.sender_position.trim(),
        signature_block: '',
        attachments_count: toFa(0),
      } });
      const rendered = r.rendered || {};
      if (!v.subject_fa.trim() && rendered.subject) set('subject_fa', rendered.subject.trim());
      const html = String(rendered.content || '').split('\n').map(line => {
        const t = line.trim();
        if (t === marker) return marker;
        return t ? `<p>${escapeHtml(t)}</p>` : '<p><br></p>';
      }).join('');
      editor.innerHTML = html.includes(marker) ? html.replace(marker, prevBody) : html + prevBody;
      toast('متن قالب درج شد.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!v.subject_fa.trim()) { toast('موضوع مکاتبه الزامی است.', 'error'); return; }
    const payload = {};
    for (const [k, val] of Object.entries(v)) {
      if (isEdit && k === 'type') continue;
      const text = String(val ?? '').trim();
      if (text) payload[k] = text;
    }
    payload.body_fa = editorRef.current?.innerHTML || '';
    setSaving(true);
    try {
      if (isEdit) {
        await api('PUT', `/letters/${letter.id}`, payload);
        toast('پیش‌نویس ذخیره شد.', 'success');
        router.push(`/letters/${letter.id}`);
      } else {
        const created = await api('POST', '/letters', payload);
        const id = created.letter.id;
        toast('پیش‌نویس ایجاد شد.', 'success');
        router.push(`/letters/${id}`);
      }
    } catch (err) {
      toast(err.message, 'error');
      setSaving(false);
    }
  }

  return (
    <>
      <PageHead
        kicker={isEdit ? 'ویرایش' : 'ثبت مکاتبه'}
        title={isEdit ? 'ویرایش پیش‌نویس' : 'مکاتبه جدید'}
        subtitle="پیش‌نویس با همین ذخیره می‌شود؛ ارسال برای تأیید جداگانه انجام می‌شود."
      />

      <form onSubmit={submit} className="stack">
        <Sheet title="مشخصات">
          <div className="grid-form">
            <Field field={{ name: 'type', label: 'نوع مکاتبه', type: 'select', options: Object.entries(TYPE), disabled: isEdit }} value={v.type} onChange={x => set('type', x)} />
            <Field field={{ name: 'priority', label: 'اولویت', type: 'select', options: Object.entries(PRIORITY) }} value={v.priority} onChange={x => set('priority', x)} />
            <Field field={{ name: 'confidentiality', label: 'طبقه‌بندی', type: 'select', options: Object.entries(CONFIDENTIALITY) }} value={v.confidentiality} onChange={x => set('confidentiality', x)} />
            <Field field={{ name: 'subject_fa', label: 'موضوع', required: true, span2: true }} value={v.subject_fa} onChange={x => set('subject_fa', x)} />
            <Field field={{ name: 'sender_name', label: 'فرستنده' }} value={v.sender_name} onChange={x => set('sender_name', x)} />
            <Field field={{ name: 'sender_position', label: 'سمت فرستنده' }} value={v.sender_position} onChange={x => set('sender_position', x)} />
            <Field field={{ name: 'recipient_name', label: 'گیرنده' }} value={v.recipient_name} onChange={x => set('recipient_name', x)} />
            <Field field={{ name: 'recipient_position', label: 'سمت گیرنده' }} value={v.recipient_position} onChange={x => set('recipient_position', x)} />
            <Field field={{ name: 'cc', label: 'رونوشت به' }} value={v.cc} onChange={x => set('cc', x)} />
          </div>
        </Sheet>

        <Sheet
          title="متن مکاتبه"
          actions={<>
            <select className="select" style={{ width: 'auto', minWidth: 170 }} aria-label="درج از قالب" defaultValue=""
              onChange={e => { applyTemplate(e.target.value); e.target.value = ''; }}>
              <option value="">درج از قالب…</option>
              {(templates.data || []).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select className="select" style={{ width: 'auto', minWidth: 170 }} aria-label="درج متغیر" defaultValue=""
              onChange={e => { if (e.target.value) insertVariable(e.target.value); e.target.value = ''; }}>
              <option value="">درج متغیر قالب…</option>
              {TEMPLATE_VARS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </>}
        >
          <div className="toolbar" role="toolbar" aria-label="ابزار متن" style={{ marginBottom: 12, gap: 6 }}>
            {TOOLS.map((tool, i) => tool[0] === '|'
              ? <span key={`s${i}`} style={{ width: 1, height: 24, background: 'var(--rule)' }} aria-hidden="true" />
              : <button key={tool[0]} type="button" className="btn btn-ghost btn-xs" onMouseDown={e => e.preventDefault()} onClick={() => command(tool[0])}>{tool[1]}</button>)}
          </div>
          <div ref={editorRef} className="textarea letter-body" contentEditable suppressContentEditableWarning dir="rtl" lang="fa"
            aria-label="متن مکاتبه" style={{ minHeight: 320, padding: '18px 22px', background: '#fffefb', lineHeight: 2 }} />
        </Sheet>

        <div className="row">
          <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'در حال ذخیره…' : 'ذخیره پیش‌نویس'}</button>
          <button className="btn btn-ghost" type="button" onClick={() => router.push(isEdit ? `/letters/${letter.id}` : '/correspondence')}>انصراف</button>
        </div>
      </form>
    </>
  );
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
