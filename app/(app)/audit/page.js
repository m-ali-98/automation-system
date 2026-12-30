'use client';

import { useMemo, useState } from 'react';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { AUDIT_ACTION, label, ROLE } from '../../../lib/labels';
import { jdate } from '../../../lib/format';
import { Empty, ErrorBox, Loading, PageHead, Sheet } from '../../../components/ui';

export default function AuditPage() {
  const [q, setQ] = useState('');
  const { data, error, loading } = useLoader(async () => items(await api('GET', '/audit?limit=200')), []);
  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim();
    return needle ? data.filter(x => JSON.stringify(x).includes(needle)) : data;
  }, [data, q]);

  return (
    <>
      <PageHead kicker="امنیت و نظارت" title="گزارش ممیزی" subtitle="رویدادهای ثبت‌شده غیرقابل ویرایش هستند" />
      <div className="search-field" style={{ marginBottom: 16, maxWidth: 420 }}>
        <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="جست‌وجو در رویدادها…" aria-label="جست‌وجو در رویدادها" />
      </div>
      {loading && !data && <Loading rows={6} />}
      {error && <ErrorBox error={error} />}
      {data && (rows.length === 0
        ? <Empty title="رویدادی یافت نشد" />
        : <Sheet flush>
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>زمان</th><th>رویداد</th><th>نوع موجودیت</th><th>کاربر</th><th>نقش</th></tr></thead>
                <tbody>
                  {rows.map((e, i) => (
                    <tr key={e.id || i}>
                      <td className="meta">{jdate(e.created_at, true)}</td>
                      <td className="subject">{AUDIT_ACTION[e.action] || 'رویداد سامانه'}</td>
                      <td>{e.entity_type === 'letter' ? 'مکاتبه' : e.entity_type || '—'}</td>
                      <td>{e.actor_name || e.actor_id || '—'}</td>
                      <td>{label(ROLE, e.actor_role)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Sheet>)}
    </>
  );
}
