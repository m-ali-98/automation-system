'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, items } from '../lib/api';
import { CONFIDENTIALITY, LETTER_VARIABLES, PRIORITY, TYPE } from '../lib/labels';
import { jdate, toFa } from '../lib/format';
import { useLoader } from '../lib/hooks';
import { useToast } from '../app/_providers/toast';
import { Field, PageHead, Sheet } from './ui';
import RichEditor from './RichEditor';
import TemplatePicker from './TemplatePicker';
import Icon from './Icon';
import { subjectFromTemplate } from '../lib/template';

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
  const [initialBody] = useState(() => letter?.body_fa || '');

  const [picker, setPicker] = useState(false);
  const templates = useLoader(() => api('GET', '/templates?limit=100').then(r => items(r).filter(t => t.is_active !== 0 && t.is_published !== 0)), []);

  const set = (name, value) => setV(s => ({ ...s, [name]: value }));

  // Current value of every variable, computed from the form so chips stay live.
  const values = {
    organization_name: 'سازمان',
    letter_number: letter?.letter_number || '',
    letter_date: jdate(letter?.letter_date || new Date().toISOString()),
    subject: v.subject_fa.trim(),
    attachments_count: toFa(letter?.attachments?.length ?? 0),
    recipient_name: v.recipient_name.trim(),
    recipient_position: v.recipient_position.trim(),
    sender_name: v.sender_name.trim(),
    sender_position: v.sender_position.trim(),
  };
  const variables = LETTER_VARIABLES.map(def => ({ ...def, value: values[def.key] || '' }));
  const varMap = Object.fromEntries(variables.map(x => [x.key, x]));

  function applyTemplate(tpl, mode) {
    const editor = editorRef.current;
    if (!editor) return;
    if (mode === 'replace' && !editor.isEmpty() && !window.confirm('متن فعلی با قالب جایگزین می‌شود. ادامه می‌دهید؟')) return;
    editor.insertTemplate(tpl.content || '', mode);
    let subjectSet = false;
    if (!v.subject_fa.trim() && tpl.subject) {
      const subject = subjectFromTemplate(tpl.subject, varMap);
      if (subject) { set('subject_fa', subject); subjectSet = true; }
    }
    setPicker(false);
    toast(subjectSet ? 'قالب درج شد و موضوع تنظیم شد.' : 'قالب درج شد.', 'success');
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
    payload.body_fa = editorRef.current?.getHTML() || '';
    setSaving(true);
    try {
      if (isEdit) {
        await api('PUT', `/letters/${letter.id}`, payload);
        toast('پیش‌نویس ذخیره شد.', 'success');
        router.push(`/letters/${letter.id}`);
      } else {
        const created = await api('POST', '/letters', payload);
        toast('پیش‌نویس ایجاد شد.', 'success');
        router.push(`/letters/${created.letter.id}`);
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
          actions={
            <button type="button" className="btn btn-sm" onClick={() => setPicker(true)}>
              <Icon name="template" size={15} /> قالب‌ها
            </button>
          }
        >
          <RichEditor ref={editorRef} initialHTML={initialBody} variables={variables} />
        </Sheet>

        {picker && (
          <TemplatePicker
            templates={templates.data}
            loading={templates.loading}
            error={templates.error}
            vars={variables}
            onPick={applyTemplate}
            onClose={() => setPicker(false)}
          />
        )}

        <div className="row">
          <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'در حال ذخیره…' : 'ذخیره پیش‌نویس'}</button>
          <button className="btn btn-ghost" type="button" onClick={() => router.push(isEdit ? `/letters/${letter.id}` : '/correspondence')}>انصراف</button>
        </div>
      </form>
    </>
  );
}
