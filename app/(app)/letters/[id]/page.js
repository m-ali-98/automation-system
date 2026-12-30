'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { api, items } from '../../../../lib/api';
import { useLoader } from '../../../../lib/hooks';
import { AUDIT_ACTION, LETTER_TABS, PRIORITY, CONFIDENTIALITY, TASK_STATUS, TASK_TYPE, TYPE, label } from '../../../../lib/labels';
import { jdate, toFa } from '../../../../lib/format';
import { sanitizeHtml } from '../../../../lib/sanitize';
import { Empty, ErrorBox, KV, Loading, Pill, Sheet, StatusStamp, TabBar } from '../../../../components/ui';
import LetterActions from '../../../../components/LetterActions';
import Attachments from '../../../../components/Attachments';
import Signatures from '../../../../components/Signatures';

export default function LetterPage() {
  return (
    <Suspense fallback={<Loading rows={5} />}>
      <LetterDetail />
    </Suspense>
  );
}

function LetterDetail() {
  const { id } = useParams();
  const search = useSearchParams();
  const tab = search.get('tab') || 'summary';

  const { data, error, loading, reload } = useLoader(async () => {
    const d = await api('GET', `/letters/${id}`);
    let instance = null;
    try { instance = (await api('GET', `/workflows/instance/${id}`)).instance; } catch (_) { instance = null; }
    return { letter: d.letter, trail: d.auditTrail || [], instance };
  }, [id]);

  if (loading && !data) return <Loading rows={6} />;
  if (error) return <ErrorBox error={error} />;
  const { letter: l } = data;

  return (
    <>
      <section className="letter-hero">
        <div>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div className="stack" style={{ gap: 10 }}>
              <div className="row">
                <StatusStamp status={l.status} />
                <Pill>{label(TYPE, l.type)}</Pill>
                {l.letter_number && <Pill tone="gold"><span className="num">{toFa(l.letter_number)}</span></Pill>}
              </div>
              <h1 className="letter-subject">{l.subject_fa}</h1>
              <div className="letter-meta">
                <span>فرستنده: <b>{l.sender_name || '—'}</b></span>
                <span>گیرنده: <b>{l.recipient_name || '—'}</b></span>
                <span>تاریخ ایجاد: <b>{jdate(l.created_at)}</b></span>
              </div>
            </div>
            <div style={{ maxWidth: 560 }}>
              <LetterActions letter={l} onChanged={reload} />
            </div>
          </div>
        </div>
      </section>

      <div style={{ height: 20 }} />
      <TabBar tabs={LETTER_TABS} active={tab} hrefFor={k => `/letters/${id}?tab=${k}`} />

      {tab === 'summary' && <Summary letter={l} />}
      {tab === 'body' && (
        <Sheet>
          <div className="letter-body" dir="rtl" dangerouslySetInnerHTML={{ __html: sanitizeHtml(l.body_fa) || '<p class="muted">متنی ثبت نشده است.</p>' }} />
        </Sheet>
      )}
      {tab === 'attachments' && <Attachments letter={l} />}
      {tab === 'signatures' && <Signatures letter={l} />}
      {tab === 'workflow' && <Workflow instance={data.instance} />}
      {tab === 'history' && <History trail={data.trail} />}
    </>
  );
}

function Summary({ letter: l }) {
  return (
    <div className="grid-2" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18 }}>
      <Sheet title="مشخصات">
        <KV items={[
          ['شماره مکاتبه', l.letter_number ? toFa(l.letter_number) : 'شماره‌گذاری نشده'],
          ['نوع', label(TYPE, l.type)],
          ['اولویت', label(PRIORITY, l.priority)],
          ['طبقه‌بندی', label(CONFIDENTIALITY, l.confidentiality)],
          ['تاریخ نامه', jdate(l.letter_date)],
          ['ایجادکننده', l.creator_name],
          ['تاریخ ایجاد', jdate(l.created_at, true)],
        ]} />
      </Sheet>
      <Sheet title="طرفین">
        <KV items={[
          ['فرستنده', l.sender_name],
          ['سمت فرستنده', l.sender_position],
          ['واحد فرستنده', l.sender_dept_name],
          ['گیرنده', l.recipient_name],
          ['سمت گیرنده', l.recipient_position],
          ['واحد گیرنده', l.recipient_dept_name],
          ['رونوشت', l.cc],
        ]} />
      </Sheet>
    </div>
  );
}

function Workflow({ instance }) {
  const steps = instance?.steps || [];
  if (!steps.length) return <Empty title="گردش کار فعالی نیست" text="برای این مکاتبه مرحله‌ای ثبت نشده است." />;
  return (
    <Sheet flush>
      <div className="table-scroll">
        <table className="ledger">
          <thead><tr><th>مرحله</th><th>نوع</th><th>مسئول</th><th>وضعیت</th></tr></thead>
          <tbody>
            {steps.map((s, i) => (
              <tr key={s.id || i}>
                <td className="subject">{s.step_name}</td>
                <td>{s.step_type === 'signature' ? 'امضا' : 'تأیید'}</td>
                <td className="meta">{s.assigned_role || s.assigned_to || '—'}</td>
                <td>{label(TASK_STATUS, s.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Sheet>
  );
}

function History({ trail }) {
  if (!trail.length) return <Empty title="تاریخچه‌ای ثبت نشده" />;
  return (
    <Sheet title="تاریخچه مکاتبه">
      <ol className="timeline">
        {trail.map((e, i) => (
          <li key={e.id || i}>
            <div className="t-title">{AUDIT_ACTION[e.action] || 'رویداد سامانه'}</div>
            <div className="t-time">{jdate(e.created_at, true)}</div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
