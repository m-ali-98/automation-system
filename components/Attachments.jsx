'use client';

import { useState } from 'react';
import { api, download, items } from '../lib/api';
import { fileToBase64, jdate, sizeText, toFa } from '../lib/format';
import { useLoader } from '../lib/hooks';
import { useToast } from '../app/_providers/toast';
import { useAuth } from '../app/_providers/auth';
import { Empty, ErrorBox, FormDialog, Loading, Sheet } from './ui';

export const ATT_CATEGORY = { primary: 'سند اصلی', scan: 'اسکن مکاتبه', supporting: 'پیوست', supplementary: 'مستندات تکمیلی' };
const ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.txt';
const MAX_BYTES = 10 * 1024 * 1024;
const EDITABLE = ['draft', 'submitted', 'approved'];

export default function Attachments({ letter }) {
  const toast = useToast();
  const { can } = useAuth();
  const { data, error, loading, reload } = useLoader(
    () => api('GET', `/letters/${letter.id}/attachments`).then(items),
    [letter.id, letter.status],
  );
  const [category, setCategory] = useState('supporting');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [versionsOf, setVersionsOf] = useState(null);

  const editable = EDITABLE.includes(letter.status) && can('letter:update');

  async function upload() {
    if (!file) { toast('فایلی انتخاب کنید.', 'error'); return; }
    if (file.size > MAX_BYTES) { toast('حجم فایل بیش از ۱۰ مگابایت است.', 'error'); return; }
    setBusy(true);
    try {
      const contentBase64 = await fileToBase64(file);
      await api('POST', `/letters/${letter.id}/attachments`, { filename: file.name, contentBase64, category });
      toast('پیوست بارگذاری شد.', 'success');
      setFile(null);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {editable ? (
        <Sheet title="بارگذاری پیوست">
          <div className="toolbar">
            <select className="select" value={category} onChange={e => setCategory(e.target.value)} aria-label="دسته پیوست">
              {Object.entries(ATT_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input className="input" type="file" accept={ACCEPT} style={{ flex: 1, minWidth: 220 }}
              onChange={e => setFile(e.target.files?.[0] || null)} aria-label="فایل پیوست" />
            <button className="btn btn-primary" type="button" onClick={upload} disabled={busy || !file}>
              {busy ? 'در حال بارگذاری…' : 'بارگذاری'}
            </button>
          </div>
          <div className="field-hint" style={{ marginTop: 10 }}>انواع مجاز: PDF، Word، تصویر و متن ساده. حداکثر ۱۰ مگابایت.</div>
        </Sheet>
      ) : (
        <div className="alert alert-info">این مکاتبه شماره‌گذاری شده و پیوست‌های آن قفل است.</div>
      )}

      <ErrorBox error={error} />
      {loading && !data ? <Loading /> : (
        <Sheet flush title="فهرست پیوست‌ها">
          {(data || []).length === 0 ? <Empty title="پیوستی ثبت نشده" text="فایل‌های مرتبط با این مکاتبه اینجا نمایش داده می‌شوند." /> : (
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>نام فایل</th><th>دسته</th><th>نسخه</th><th>حجم</th><th>بارگذاری‌کننده</th><th>زمان</th><th></th></tr></thead>
                <tbody>
                  {data.map(a => (
                    <tr key={a.id}>
                      <td><div className="subject">{a.filename}</div></td>
                      <td>{ATT_CATEGORY[a.category] || a.category}</td>
                      <td className="num">{toFa(a.version)}</td>
                      <td className="meta">{sizeText(a.file_size)}</td>
                      <td className="meta">{a.uploader_name || '—'}</td>
                      <td className="meta">{jdate(a.uploaded_at, true)}</td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end' }}>
                          <button className="btn btn-ghost btn-xs" type="button" onClick={() => download(`/attachments/${a.id}/download`, a.filename).catch(e => toast(e.message, 'error'))}>دریافت</button>
                          <button className="btn btn-ghost btn-xs" type="button" onClick={() => setVersionsOf(a)}>نسخه‌ها</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Sheet>
      )}

      {versionsOf && (
        <VersionsDialog attachment={versionsOf} editable={editable} onClose={() => setVersionsOf(null)} onChanged={reload} />
      )}
    </div>
  );
}

function VersionsDialog({ attachment, editable, onClose, onChanged }) {
  const toast = useToast();
  const { data, error, loading, reload } = useLoader(
    () => api('GET', `/attachments/${attachment.id}/versions`).then(items),
    [attachment.id],
  );
  const [adding, setAdding] = useState(false);

  async function addVersion(values) {
    const file = values.file;
    if (!file) throw new Error('فایل را انتخاب کنید.');
    const contentBase64 = await fileToBase64(file);
    await api('POST', `/attachments/${attachment.id}/versions`, { filename: file.name, contentBase64 });
    toast('نسخه جدید ثبت شد.', 'success');
    setAdding(false);
    reload();
    onChanged();
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="نسخه‌های پیوست" style={{ width: 'min(680px,100%)' }}>
        <div className="dialog-head">
          <div className="dialog-title">نسخه‌های «{attachment.filename}»</div>
        </div>
        <div className="dialog-body" style={{ padding: 0 }}>
          <ErrorBox error={error} />
          {loading && !data ? <div style={{ padding: 20 }}><Loading rows={3} /></div> : (
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>نسخه</th><th>نام فایل</th><th>حجم</th><th>زمان</th><th></th></tr></thead>
                <tbody>
                  {(data || []).map(v => (
                    <tr key={v.id}>
                      <td className="num">{toFa(v.version)}</td>
                      <td>{v.filename}</td>
                      <td className="meta">{sizeText(v.file_size)}</td>
                      <td className="meta">{jdate(v.created_at, true)}</td>
                      <td>
                        <button className="btn btn-ghost btn-xs" type="button"
                          onClick={() => download(`/attachments/${attachment.id}/download?version=${v.version}`, v.filename).catch(e => toast(e.message, 'error'))}>
                          دریافت
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="dialog-foot">
          {editable && <button className="btn btn-primary" type="button" onClick={() => setAdding(true)}>ثبت نسخه جدید</button>}
          <button className="btn btn-ghost" type="button" onClick={onClose}>بستن</button>
        </div>
      </div>
      {adding && (
        <FormDialog title="نسخه جدید" submitLabel="ثبت نسخه" onClose={() => setAdding(false)}
          fields={[{ name: 'file', label: 'فایل', type: 'file', required: true }]}
          onSubmit={addVersion} />
      )}
    </div>
  );
}
