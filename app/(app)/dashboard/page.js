'use client';

import Link from 'next/link';
import { useAuth } from '../../_providers/auth';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { faNum, jdateLong } from '../../../lib/format';
import { ErrorBox, Empty, Loading, LetterTable, Sheet, StatCards } from '../../../components/ui';
import { InboxRow } from '../../../components/InboxRow';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error, loading } = useLoader(() => api('GET', '/dashboard'), []);
  const name = user?.firstName || user?.username;

  return (
    <>
      <header className="brief">
        <div>
          <div className="brief-greet">خوش آمدید، {name}</div>
          <div className="brief-date">{jdateLong(new Date().toISOString())}</div>
        </div>
        <Link href="/letters/new" className="btn btn-primary">+ مکاتبه جدید</Link>
      </header>

      <ErrorBox error={error} />
      {loading && !data && <Loading rows={6} />}
      {data && <DashboardBody data={data} />}
    </>
  );
}

function DashboardBody({ data }) {
  const c = data.counts || {};
  const rs = data.roleStats || {};
  const inbox = items({ items: data.inboxItems || [] });

  const cards = [
    { label: 'پیش‌نویس‌های من', value: c.myDrafts ?? 0, accent: 'var(--ochre)' },
    { label: 'کارتابل', value: (c.pendingApprovals || 0) + (c.pendingSignatures || 0), accent: 'var(--blue)' },
    { label: 'وظایف باز', value: c.pendingTasks ?? 0, accent: 'var(--green)' },
    { label: 'وظایف سررسیدگذشته', value: c.overdueTasks ?? 0, accent: 'var(--verm)' },
    { label: 'در انتظار پاسخ', value: c.awaitingResponse ?? 0, accent: 'var(--plum)' },
    { label: 'اعلان خوانده‌نشده', value: c.unreadNotifications ?? 0, accent: 'var(--ink)' },
  ].map(card => ({ ...card, display: faNum(card.value) }));

  if (rs.completionRate !== undefined) {
    cards.push({ label: 'نرخ تکمیل', value: rs.completionRate, display: `${faNum(rs.completionRate)}٪`, accent: 'var(--green)' });
    cards.push({ label: 'میانگین تأیید (ساعت)', value: rs.avgApprovalHours, display: faNum(rs.avgApprovalHours ?? 0), accent: 'var(--ink-2)' });
  }

  return (
    <>
      <StatCards cards={cards} />

      <div className="dash-grid">
        <Sheet title="آخرین مکاتبات" actions={<Link className="btn btn-ghost btn-sm" href="/correspondence">همه</Link>} flush>
          <LetterTable letters={(data.recentLetters || []).slice(0, 8)} />
        </Sheet>

        <Sheet title="کارتابل" actions={<Link className="btn btn-ghost btn-sm" href="/inbox">مشاهده</Link>} flush>
          {inbox.length === 0
            ? <Empty title="کارتابل خالی است" />
            : <div className="inbox-list">{inbox.slice(0, 8).map(it => <InboxRow key={it.id || it.itemId} item={it} />)}</div>}
        </Sheet>
      </div>
    </>
  );
}
