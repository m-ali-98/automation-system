'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, download, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { STATUS, TYPE } from '../../../lib/labels';
import { faNum } from '../../../lib/format';
import { useToast } from '../../_providers/toast';
import { ErrorBox, LetterTable, Loading, PageHead, Sheet } from '../../../components/ui';

export default function CorrespondencePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Correspondence />
    </Suspense>
  );
}

function Correspondence() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const filters = {
    search: params.get('search') || '',
    type: params.get('type') || '',
    status: params.get('status') || '',
  };
  const [draft, setDraft] = useState(filters);

  const key = JSON.stringify(filters);
  const { data, error, loading } = useLoader(() => {
    const q = new URLSearchParams({ limit: '100' });
    Object.entries(filters).forEach(([k, v]) => v && q.set(k, v));
    return api('GET', '/letters?' + q.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function apply(e) {
    e.preventDefault();
    const p = new URLSearchParams();
    Object.entries(draft).forEach(([k, v]) => v && p.set(k, v.trim()));
    router.push('/correspondence' + (p.toString() ? `?${p}` : ''));
  }

  async function exportCsv() {
    try {
      await download('/reports/correspondence/export?format=csv', 'correspondence.csv');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const list = data ? items(data) : [];
  return (
    <>
      <PageHead
        kicker="دفتر مکاتبات"
        title="مکاتبات"
        subtitle={data ? `${faNum(data.total ?? list.length)} مکاتبه` : 'در حال بارگذاری…'}
        actions={<>
          <button className="btn btn-ghost" type="button" onClick={exportCsv}>خروجی CSV</button>
          <Link className="btn btn-primary" href="/letters/new">مکاتبه جدید</Link>
        </>}
      />

      <form className="sheet" style={{ padding: 16, marginBottom: 18 }} onSubmit={apply} role="search">
        <div className="toolbar">
          <input className="input" style={{ flex: 1, minWidth: 240 }} placeholder="جست‌وجو در موضوع و متن…"
            value={draft.search} onChange={e => setDraft({ ...draft, search: e.target.value })} aria-label="جست‌وجو" />
          <select className="select" value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value })} aria-label="نوع">
            <option value="">همه انواع</option>
            {Object.entries(TYPE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <select className="select" value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value })} aria-label="وضعیت">
            <option value="">همه وضعیت‌ها</option>
            {Object.entries(STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <button className="btn btn-primary" type="submit">اعمال فیلتر</button>
        </div>
      </form>

      <ErrorBox error={error} />
      {loading && !data
        ? <Loading rows={6} />
        : <Sheet flush><LetterTable letters={list} /></Sheet>}
    </>
  );
}
