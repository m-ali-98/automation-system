'use client';

import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { jdate } from '../../../lib/format';
import { useToast } from '../../../app/_providers/toast';
import { Empty, ErrorBox, Loading, PageHead, Sheet } from '../../../components/ui';

export default function NotificationsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoader(async () => items(await api('GET', '/notifications?limit=100')), []);

  async function readAll() {
    try {
      await api('POST', '/notifications/read-all', {});
      toast('همه اعلان‌ها خوانده شد.', 'success');
      reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  const unread = data ? data.filter(n => !(n.is_read || n.read)).length : 0;

  return (
    <>
      <PageHead kicker="اعلان‌ها" title="اعلان‌ها" subtitle={data ? `${unread} اعلان خوانده‌نشده` : ''}
        actions={<button className="btn btn-secondary" disabled={!unread} onClick={readAll}>علامت‌گذاری همه به‌عنوان خوانده‌شده</button>} />
      {loading && !data && <Loading rows={4} />}
      {error && <ErrorBox error={error} />}
      {data && (data.length === 0
        ? <Empty title="اعلانی وجود ندارد." />
        : <Sheet>
            <div className="notice-list">
              {data.map(n => {
                const read = n.is_read || n.read;
                return (
                  <div className={`notice ${read ? '' : 'unread'}`} key={n.id}>
                    <div className="notice-main">
                      <div className="notice-title">{n.title}</div>
                      <div className="small muted">{n.message || n.body || ''}</div>
                    </div>
                    <div className="small muted">{jdate(n.created_at, true)}</div>
                  </div>
                );
              })}
            </div>
          </Sheet>)}
    </>
  );
}
