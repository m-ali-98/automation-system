'use client';

import { useState } from 'react';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { label, TYPE } from '../../../lib/labels';
import { useToast } from '../../../app/_providers/toast';
import { Empty, ErrorBox, FormDialog, Loading, PageHead, Pill, Sheet } from '../../../components/ui';

const DEFAULT_CONTENT = '{{organization_name}}\nشماره: {{letter_number}}\nتاریخ: {{letter_date}}\nگیرنده: {{recipient_name}}\n\n{{body}}\n\n{{signature_block}}';

export default function TemplatesPage() {
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useLoader(async () => items(await api('GET', '/templates?limit=100')), []);

  async function run(path, message) {
    try { await api('POST', path, {}); toast(message, 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHead kicker="قالب‌ها" title="قالب‌های مکاتبه" subtitle="قالب‌ها با متغیرهای سازمانی پر می‌شوند"
        actions={<button className="btn btn-primary" onClick={() => setCreating(true)}>قالب جدید</button>} />
      {loading && !data && <Loading rows={4} />}
      {error && <ErrorBox error={error} />}
      {data && (data.length === 0
        ? <Empty title="قالبی ثبت نشده است" text="یک قالب بسازید تا در ویرایشگر مکاتبه قابل درج باشد." />
        : <div className="card-grid">
            {data.map(t => {
              const state = t.published ? ['teal', 'منتشرشده'] : t.active === 0 ? ['', 'غیرفعال'] : ['gold', 'پیش‌نویس'];
              return (
                <Sheet key={t.id}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <Pill tone={state[0]}>{state[1]}</Pill>
                    <span className="small muted">{label(TYPE, t.type)}</span>
                  </div>
                  <h3 className="wf-name">{t.name}</h3>
                  <div className="small muted num" dir="ltr" style={{ textAlign: 'right' }}>{t.code}</div>
                  <div className="row" style={{ marginTop: 16, gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => run(`/templates/${encodeURIComponent(t.id)}/duplicate`, 'رونوشت قالب ایجاد شد.')}>رونوشت</button>
                    {!t.published && <button className="btn btn-success btn-sm" onClick={() => run(`/templates/${encodeURIComponent(t.id)}/publish`, 'قالب منتشر شد.')}>انتشار</button>}
                    {t.active !== 0 && <button className="btn btn-ghost btn-sm" onClick={() => run(`/templates/${encodeURIComponent(t.id)}/deactivate`, 'قالب غیرفعال شد.')}>غیرفعال‌سازی</button>}
                  </div>
                </Sheet>
              );
            })}
          </div>
      )}

      {creating && (
        <FormDialog title="ایجاد قالب" submitLabel="ایجاد قالب" onClose={() => setCreating(false)}
          fields={[
            { name: 'name', label: 'نام قالب', required: true },
            { name: 'code', label: 'کد قالب (انگلیسی)', required: true, ltr: true, hint: 'مثال: TPL-LETTER-01' },
            { name: 'type', label: 'نوع مکاتبه', type: 'select', options: Object.entries(TYPE) },
            { name: 'description', label: 'توضیحات', type: 'textarea' },
            { name: 'subject', label: 'موضوع پیش‌فرض', hint: 'می‌تواند شامل {{subject}} باشد.' },
            { name: 'content', label: 'متن قالب', type: 'textarea', required: true, value: DEFAULT_CONTENT, hint: 'متغیرها به صورت {{نام_متغیر}} درج می‌شوند.' },
          ]}
          onSubmit={async v => {
            await api('POST', '/templates', v);
            toast('قالب ایجاد شد.', 'success');
            setCreating(false);
            reload();
          }} />
      )}
    </>
  );
}
