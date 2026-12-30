'use client';

import Link from 'next/link';
import { useAuth } from '../../_providers/auth';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { jdateLong, faNum, jdate } from '../../../lib/format';
import { ErrorBox, Empty, Loading, LetterTable, Sheet, StatCards } from '../../../components/ui';
import { InboxRow } from '../../../components/InboxRow';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error, loading } = useLoader(() => api('GET', '/dashboard').then(r => r), []);
  const now = new Date().toISOString();
  const name = user?.firstName || user?.username;

  return (
    <>
      <div className="greeting">
        <div>
          <h2>خوش آمدید، {name}</h2>
          <p>امروز {jdateLong(now)} است. کارهای در انتظار شما در زیر آمده است.</p>
        </div>
        <Link href="/letters/new" className="btn btn-gold">مکاتبه جدید</Link>
      </div>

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
    { label: 'پیش‌نویس‌های من', value: c.myDrafts ?? 0 },
    { label: 'موارد کارتابل', value: (c.pendingApprovals || 0) + (c.pendingSignatures || 0), hint: 'تأیید و امضا' },
    { label: 'وظایف در انتظار', value: c.pendingTasks ?? 0 },
    { label: 'وظایف سررسیدگذشته', value: c.overdueTasks ?? 0, accent: 'var(--oxblood)' },
    { label: 'در انتظار پاسخ', value: c.awaitingResponse ?? 0 },
    { label: 'اعلان‌های خوانده‌نشده', value: c.unreadNotifications ?? 0 },
  ].map(card => ({ ...card, display: faNum(card.value) }));

  return (
    <>
      <StatCards cards={cards} />

      {rs.completionRate !== undefined && (
        <div className="stats" style={{ marginBottom: 22 }}>
          <div className="stat" style={{ '--accent': 'var(--olive)' }}>
            <div className="stat-label">نرخ تکمیل مکاتبات</div>
            <div className="stat-value">{faNum(rs.completionRate)}٪</div>
          </div>
          <div className="stat" style={{ '--accent': 'var(--teal)' }}>
            <div className="stat-label">میانگین زمان تأیید (ساعت)</div>
            <div className="stat-value">{faNum(rs.avgApprovalHours)}</div>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.35fr) minmax(0,1fr)', gap: 18 }}>
        <Sheet title="آخرین مکاتبات" actions={<Link className="btn btn-ghost btn-sm" href="/correspondence">همه مکاتبات</Link>} flush>
          <LetterTable letters={(data.recentLetters || []).slice(0, 8)} />
        </Sheet>

        <Sheet title="کارتابل من" actions={<Link className="btn btn-ghost btn-sm" href="/inbox">مشاهده کارتابل</Link>} flush>
          {inbox.length === 0
            ? <Empty title="کارتابل خالی است" text="در حال حاضر موردی برای اقدام ندارید." />
            : inbox.slice(0, 8).map(it => <InboxRow key={it.id || it.itemId} item={it} />)}
        </Sheet>
      </div>
    </>
  );
}
