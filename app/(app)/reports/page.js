'use client';

import { useState } from 'react';
import { api, download } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { label, STATUS, TYPE } from '../../../lib/labels';
import { toFa, faNum } from '../../../lib/format';
import { useToast } from '../../../app/_providers/toast';
import { Empty, ErrorBox, Loading, PageHead, StatCards, Sheet, KV } from '../../../components/ui';

export default function ReportsPage() {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const { data, error, loading } = useLoader(async () => {
    const [m, scope] = await Promise.all([api('GET', '/dashboard/management'), api('GET', '/reports/correspondence')]);
    return { m, scope };
  }, []);

  async function exportCsv() {
    setExporting(true);
    try {
      await download('/reports/correspondence/export?format=csv', 'correspondence-report.csv');
    } catch (err) { toast(err.message, 'error'); }
    finally { setExporting(false); }
  }

  return (
    <>
      <PageHead kicker="تحلیل" title="گزارش‌های عملیاتی" subtitle="وضعیت کلی مکاتبات سازمان"
        actions={<button className="btn btn-secondary" disabled={exporting} onClick={exportCsv}>{exporting ? 'در حال دریافت…' : 'خروجی CSV'}</button>} />
      {loading && !data && <Loading rows={4} />}
      {error && <ErrorBox error={error} />}
      {data && (() => {
        const { m, scope } = data;
        const byStatus = m.byStatus || {};
        const byType = m.byType || {};
        return (
          <>
            {scope.truncated && <div className="alert alert-warning" style={{ marginBottom: 16 }}>بیش از حد مجاز مکاتبه وجود دارد؛ فیلترهای بیشتری اعمال کنید.</div>}
            <StatCards cards={[
              { label: 'کل مکاتبات', value: scope.total },
              { label: 'نرخ تکمیل (٪)', value: m.completionRate },
              { label: 'میانگین زمان پاسخ (ساعت)', value: m.avgResponseHours },
              { label: 'مکاتبات تکمیل‌شده', value: m.completedCount },
              { label: 'مکاتبات سررسیدگذشته', value: scope.overdue },
            ]} />
            <div style={{ height: 20 }} />
            <div className="split-2">
              <Sheet title="بر اساس وضعیت">
                {Object.keys(byStatus).length
                  ? <KV items={Object.entries(byStatus).map(([k, v]) => [label(STATUS, k), faNum(v)])} />
                  : <Empty title="داده‌ای وجود ندارد." />}
              </Sheet>
              <Sheet title="بر اساس نوع">
                {Object.keys(byType).length
                  ? <KV items={Object.entries(byType).map(([k, v]) => [label(TYPE, k), faNum(v)])} />
                  : <Empty title="داده‌ای وجود ندارد." />}
              </Sheet>
            </div>
          </>
        );
      })()}
    </>
  );
}
