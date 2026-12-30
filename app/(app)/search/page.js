'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { Empty, ErrorBox, LetterTable, Loading, PageHead, Sheet } from '../../../components/ui';

export default function SearchPage() {
  return <Suspense fallback={<Loading rows={4} />}><Results /></Suspense>;
}

function Results() {
  const q = (useSearchParams().get('q') || '').trim();
  const { data, error, loading } = useLoader(async () => {
    if (!q) return [];
    return items(await api('POST', '/search', { query: q, limit: 100 }));
  }, [q]);

  return (
    <>
      <PageHead kicker="جست‌وجو" title="نتایج جست‌وجو" subtitle={q ? `عبارت: «${q}»` : 'عبارتی وارد نشده است.'} />
      {!q && <Empty title="برای جست‌وجو عبارتی در نوار بالا وارد کنید." />}
      {q && loading && !data && <Loading rows={4} />}
      {error && <ErrorBox error={error} />}
      {q && data && (data.length === 0
        ? <Empty title="نتیجه‌ای یافت نشد" text="عبارت دیگری امتحان کنید یا املای آن را بررسی کنید." />
        : <Sheet flush><LetterTable letters={data} /></Sheet>)}
    </>
  );
}
