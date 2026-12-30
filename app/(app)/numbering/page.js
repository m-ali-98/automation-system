'use client';

import { useState } from 'react';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { label, TYPE } from '../../../lib/labels';
import { toFa } from '../../../lib/format';
import { useToast } from '../../../app/_providers/toast';
import { Empty, ErrorBox, FormDialog, Loading, PageHead, Sheet } from '../../../components/ui';

export default function NumberingPage() {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const { data, error, loading, reload } = useLoader(async () => {
    const d = await api('GET', '/numbering');
    return d.sequences || items(d);
  }, []);

  async function allocate(s) {
    try {
      const r = await api('POST', `/numbering/${encodeURIComponent(s.id)}/allocate`, {});
      const num = r.number?.number ?? r.number?.formatted ?? JSON.stringify(r.number);
      toast(`شماره تخصیص یافت: ${toFa(num)}`, 'success');
      reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHead kicker="شماره‌گذاری" title="شماره‌گذاری" subtitle="دنباله‌های تراکنشی؛ شماره‌ها بدون تکرار تخصیص می‌یابند"
        actions={<button className="btn btn-primary" onClick={() => setDialog({ kind: 'new' })}>دنباله جدید</button>} />
      {loading && !data && <Loading rows={3} />}
      {error && <ErrorBox error={error} />}
      {data && (data.length === 0
        ? <Empty title="دنباله‌ای تعریف نشده است" text="برای هر دفتر ثبت، یک دنباله شماره‌گذاری بسازید." />
        : <Sheet flush>
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>نام</th><th>نوع</th><th>پیشوند</th><th>آخرین شماره</th><th>عملیات</th></tr></thead>
                <tbody>
                  {data.map(s => (
                    <tr key={s.id}>
                      <td className="subject">{s.name}</td>
                      <td>{label(TYPE, s.type)}</td>
                      <td className="num" dir="ltr">{s.prefix || '—'}</td>
                      <td className="num">{toFa(s.current_value ?? s.currentValue ?? 0)}</td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn btn-primary btn-xs" onClick={() => allocate(s)}>تخصیص شماره</button>
                          <button className="btn btn-ghost btn-xs" onClick={() => setDialog({ kind: 'override', seq: s })}>تنظیم دستی</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Sheet>
      )}

      {dialog?.kind === 'new' && (
        <FormDialog title="دنباله جدید" submitLabel="ایجاد" onClose={() => setDialog(null)}
          fields={[
            { name: 'name', label: 'نام', required: true },
            { name: 'type', label: 'نوع دفتر', type: 'select', options: [['incoming', 'وارده'], ['outgoing', 'صادره'], ['internal', 'داخلی'], ['department', 'واحد']] },
            { name: 'prefix', label: 'پیشوند', required: true, ltr: true },
            { name: 'padding', label: 'تعداد رقم', type: 'number', value: '6', ltr: true },
          ]}
          onSubmit={async v => {
            await api('POST', '/numbering', { ...v, padding: Number(v.padding || 6), yearFormat: 'solar', annualReset: true });
            toast('دنباله ایجاد شد.', 'success');
            setDialog(null);
            reload();
          }} />
      )}
      {dialog?.kind === 'override' && (
        <FormDialog title="تنظیم دستی شماره" submitLabel="ثبت تغییر" danger onClose={() => setDialog(null)}
          intro={`دنباله: ${dialog.seq.name}. این تغییر در گزارش ممیزی ثبت می‌شود.`}
          fields={[
            { name: 'newNumber', label: 'شماره جدید', type: 'number', required: true, ltr: true },
            { name: 'reason', label: 'دلیل تغییر', type: 'textarea', required: true },
          ]}
          onSubmit={async v => {
            await api('POST', `/numbering/${encodeURIComponent(dialog.seq.id)}/override`, { newNumber: Number(v.newNumber), reason: v.reason });
            toast('شماره به‌صورت دستی تنظیم شد.', 'success');
            setDialog(null);
            reload();
          }} />
      )}
    </>
  );
}
