'use client';

import { useState } from 'react';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { label, TYPE } from '../../../lib/labels';
import { toFa } from '../../../lib/format';
import { useToast } from '../../../app/_providers/toast';
import { Empty, ErrorBox, FormDialog, Loading, PageHead, Pill, Sheet } from '../../../components/ui';

const STEPS_EXAMPLE = JSON.stringify([
  { name: 'بررسی مدیر بخش', type: 'approval', assignedRole: 'role-manager' },
  { name: 'امضای مدیر عالی', type: 'signature', assignedRole: 'role-executive' },
], null, 2);

const STATE_LABEL = { published: 'منتشرشده', inactive: 'غیرفعال' };

export default function WorkflowPage() {
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useLoader(async () => {
    const d = await api('GET', '/workflows');
    return d.definitions || items(d);
  }, []);

  async function run(path, message) {
    try { await api('POST', path, {}); toast(message, 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHead kicker="فرایند" title="گردش کار" subtitle="تعریف مراحل تأیید و امضا؛ نسخه‌های منتشرشده تغییرناپذیرند"
        actions={<button className="btn btn-primary" onClick={() => setCreating(true)}>گردش کار جدید</button>} />
      {loading && !data && <Loading rows={3} />}
      {error && <ErrorBox error={error} />}
      {data && (data.length === 0
        ? <Empty title="گردش کاری تعریف نشده است" text="مراحل تأیید و امضا را برای هر نوع مکاتبه تعریف کنید." />
        : <div className="card-grid">
            {data.map(w => (
              <Sheet key={w.id}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <Pill tone={w.status === 'published' ? 'teal' : w.status === 'inactive' ? '' : 'gold'}>{STATE_LABEL[w.status] || 'پیش‌نویس'}</Pill>
                  <span className="small muted">نسخه {toFa(w.version ?? 1)}</span>
                </div>
                <h3 className="wf-name">{w.name}</h3>
                <div className="small muted">{label(TYPE, w.type)}</div>
                <div className="row" style={{ marginTop: 16, gap: 8 }}>
                  {w.status !== 'published' && <button className="btn btn-success btn-sm" onClick={() => run(`/workflows/${encodeURIComponent(w.id)}/publish`, 'گردش کار منتشر شد.')}>انتشار</button>}
                  {w.status === 'published' && <button className="btn btn-ghost btn-sm" onClick={() => run(`/workflows/${encodeURIComponent(w.id)}/deactivate`, 'گردش کار غیرفعال شد.')}>غیرفعال‌سازی</button>}
                </div>
              </Sheet>
            ))}
          </div>
      )}

      {creating && (
        <FormDialog title="گردش کار جدید" submitLabel="ایجاد" onClose={() => setCreating(false)}
          fields={[
            { name: 'name', label: 'نام گردش کار', required: true },
            { name: 'code', label: 'کد یکتا (انگلیسی)', required: true, ltr: true, hint: 'مثال: WF-OUT-APPROVAL' },
            { name: 'type', label: 'نوع مکاتبه', type: 'select', options: Object.entries(TYPE) },
            { name: 'steps', label: 'مراحل (JSON)', type: 'textarea', required: true, ltr: true, value: STEPS_EXAMPLE },
          ]}
          onSubmit={async v => {
            let steps;
            try { steps = JSON.parse(v.steps); } catch (_) { throw new Error('ساختار مراحل معتبر نیست.'); }
            await api('POST', '/workflows', { name: v.name.trim(), code: v.code.trim(), type: v.type, steps });
            toast('گردش کار ایجاد شد.', 'success');
            setCreating(false);
            reload();
          }} />
      )}
    </>
  );
}
