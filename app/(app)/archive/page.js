'use client';

import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { Empty, ErrorBox, LetterTable, Loading, PageHead, Sheet } from '../../../components/ui';

export default function ArchivePage() {
  const { data, error, loading } = useLoader(async () => items(await api('GET', '/archive?limit=100')), []);
  return (
    <>
      <PageHead kicker="آرشیو" title="بایگانی" subtitle="مکاتبات بایگانی‌شده" />
      {loading && !data && <Loading rows={4} />}
      {error && <ErrorBox error={error} />}
      {data && (data.length === 0
        ? <Empty title="مکاتبه‌ای بایگانی نشده است" />
        : <Sheet flush><LetterTable letters={data} /></Sheet>)}
    </>
  );
}
