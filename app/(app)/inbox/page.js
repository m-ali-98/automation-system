'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { jdate } from '../../../lib/format';
import { label, TYPE, STATUS } from '../../../lib/labels';
import { useToast } from '../../../app/_providers/toast';
import { Empty, ErrorBox, Loading, PageHead, Sheet, TabBar, Pill, LetterTable } from '../../../components/ui';

const TABS = [['all', 'همه'], ['referrals', 'ارجاعات'], ['approvals', 'تأیید و امضا'], ['tasks', 'وظایف'], ['drafts', 'پیش‌نویس‌ها'], ['pending', 'در انتظار تأیید']];

export default function InboxPage() {
  return <Suspense fallback={<Loading rows={5} />}><Inbox /></Suspense>;
}

function kindOf(it) {
  return it.type === 'referral' ? 'referrals' : it.type === 'task' ? 'tasks' : 'approvals';
}

function Inbox() {
  const tab = useSearchParams().get('tab') || 'all';
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const { data, error, loading, reload } = useLoader(async () => {
    if (tab === 'drafts' || tab === 'pending') {
      const status = tab === 'drafts' ? 'draft' : 'submitted';
      return { letters: items(await api('GET', `/letters?status=${status}&limit=100`)) };
    }
    const list = items(await api('GET', '/inbox'));
    return { list: tab === 'all' ? list : list.filter(it => kindOf(it) === tab) };
  }, [tab]);

  async function complete(id) {
    setBusy(id);
    try {
      await api('POST', `/inbox/${encodeURIComponent(id)}/complete`, {});
      toast('مورد کارتابل انجام شد.', 'success');
      reload();
    } catch (err) { toast(err.message, 'error'); }
    finally { setBusy(null); }
  }

  const isLetterTab = tab === 'drafts' || tab === 'pending';

  return (
    <>
      <PageHead kicker="کارتابل" title="کارتابل شما" subtitle="ارجاعیه‌ها، تأییدها، امضاها و وظایف در انتظار اقدام" />
      <TabBar tabs={TABS} active={tab} hrefFor={k => `/inbox?tab=${k}`} />
      {loading && !data && <Loading rows={4} />}
      {error && <ErrorBox error={error} />}
      {data && isLetterTab && (
        <Sheet flush><LetterTable letters={data.letters} /></Sheet>
      )}
      {data && !isLetterTab && (
        data.list.length === 0
          ? <Empty title="موردی در این بخش نیست" text="وقتی ارجاع یا درخواست تازه‌ای برای شما ثبت شود، اینجا نمایش داده می‌شود." />
          : <Sheet>
              <div className="inbox-list">
                {data.list.map(it => {
                  const id = it.id || it.itemId;
                  const lid = it.letterId || it.letter_id || it.letter?.id;
                  const kind = it.type === 'referral' ? 'ارجاعیه' : it.type === 'task' ? 'وظیفه' : 'گردش کار';
                  return (
                    <div className="item" key={id}>
                      <div className={`item-icon ${it.type === 'referral' ? 'ref' : it.type === 'task' ? 'task' : ''}`} aria-hidden="true">{kind.slice(0, 1)}</div>
                      <div className="item-main">
                        <div className="item-title">{it.title}</div>
                        <div className="small muted">{kind} · مهلت: {jdate(it.deadline_at || it.deadlineAt)}</div>
                      </div>
                      <div className="row">
                        {lid && <Link className="btn btn-ghost btn-sm" href={`/letters/${lid}`}>مشاهده مکاتبه</Link>}
                        <button className="btn btn-primary btn-sm" disabled={busy === id} onClick={() => complete(id)}>انجام شد</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Sheet>
      )}
    </>
  );
}
