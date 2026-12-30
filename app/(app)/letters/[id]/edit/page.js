'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '../../../../../lib/api';
import { useLoader } from '../../../../../lib/hooks';
import LetterForm from '../../../../../components/LetterForm';
import { Empty, ErrorBox, Loading } from '../../../../../components/ui';

export default function EditLetterPage() {
  const { id } = useParams();
  const { data, error, loading } = useLoader(() => api('GET', `/letters/${id}`).then(r => r.letter), [id]);

  if (loading && !data) return <Loading rows={6} />;
  if (error) return <ErrorBox error={error} />;
  if (data.status !== 'draft') {
    return (
      <Empty
        title="این مکاتبه قابل ویرایش نیست"
        text="فقط پیش‌نویس‌ها ویرایش می‌شوند. وضعیت فعلی مکاتبه را در صفحه جزئیات ببینید."
        action={<Link className="btn btn-ghost" href={`/letters/${id}`}>بازگشت به مکاتبه</Link>}
      />
    );
  }
  return <LetterForm letter={data} />;
}
