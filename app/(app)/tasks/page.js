'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { jdate } from '../../../lib/format';
import { label, TASK_STATUS, TASK_TYPE } from '../../../lib/labels';
import { useToast } from '../../../app/_providers/toast';
import { Confirm, Empty, ErrorBox, FormDialog, Loading, PageHead, Pill, Sheet } from '../../../components/ui';

const OPEN = ['pending', 'in_progress'];

export default function TasksPage() {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const { data, error, loading, reload } = useLoader(async () => {
    const [tasks, users] = await Promise.all([
      api('GET', '/tasks?limit=100'),
      api('GET', '/users?limit=200').catch(() => []),
    ]);
    return { tasks: items(tasks), users: items(users) };
  }, []);

  async function act(path, message) {
    try {
      await api('POST', path, {});
      toast(message, 'success');
      setDialog(null);
      reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  const userOptions = (data?.users || []).map(u => [u.id, `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username]);

  return (
    <>
      <PageHead kicker="پیگیری" title="وظایف" subtitle="وظایف ارجاع‌شده و پیگیری‌ها"
        actions={<button className="btn btn-primary" onClick={() => setDialog({ kind: 'new' })}>وظیفه جدید</button>} />
      {loading && !data && <Loading rows={5} />}
      {error && <ErrorBox error={error} />}
      {data && (data.tasks.length === 0
        ? <Empty title="وظیفه‌ای ثبت نشده است" text="با دکمه «وظیفه جدید» اولین وظیفه را برای همکاران خود ثبت کنید." />
        : <Sheet flush>
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>عنوان</th><th>مسئول</th><th>نوع</th><th>مهلت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                <tbody>
                  {data.tasks.map(t => (
                    <tr key={t.id}>
                      <td className="subject">{t.title}</td>
                      <td>{t.assignee_name || '—'}</td>
                      <td>{label(TASK_TYPE, t.type)}</td>
                      <td>{jdate(t.deadline_at)}</td>
                      <td><Pill tone={t.status === 'completed' ? 'teal' : t.status === 'cancelled' ? '' : 'gold'}>{label(TASK_STATUS, t.status)}</Pill></td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          {OPEN.includes(t.status) && <>
                            <button className="btn btn-success btn-xs" onClick={() => act(`/tasks/${encodeURIComponent(t.id)}/complete`, 'وظیفه تکمیل شد.')}>تکمیل</button>
                            <button className="btn btn-ghost btn-xs" onClick={() => setDialog({ kind: 'cancel', task: t })}>لغو</button>
                          </>}
                          {t.letter_id && <Link className="btn btn-ghost btn-xs" href={`/letters/${t.letter_id}`}>مکاتبه</Link>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Sheet>
      )}

      {dialog?.kind === 'new' && (
        <FormDialog title="وظیفه جدید" submitLabel="ایجاد وظیفه" onClose={() => setDialog(null)}
          fields={[
            { name: 'title', label: 'عنوان', required: true },
            { name: 'assignedTo', label: 'مسئول', type: 'select', required: true, placeholder: true, options: userOptions },
            { name: 'letterId', label: 'شناسه مکاتبه (اختیاری)', ltr: true },
            { name: 'deadlineAt', label: 'مهلت', type: 'datetime-local', ltr: true },
            { name: 'description', label: 'توضیحات', type: 'textarea' },
          ]}
          onSubmit={async v => {
            const body = { title: v.title.trim(), assignedTo: v.assignedTo, type: 'action' };
            if (v.letterId?.trim()) body.letterId = v.letterId.trim();
            if (v.deadlineAt) body.deadlineAt = new Date(v.deadlineAt).toISOString();
            if (v.description?.trim()) body.description = v.description.trim();
            await api('POST', '/tasks', body);
            toast('وظیفه ایجاد شد.', 'success');
            setDialog(null);
            reload();
          }} />
      )}
      {dialog?.kind === 'cancel' && (
        <Confirm title="لغو وظیفه" text={`وظیفه «${dialog.task.title}» لغو شود؟`} confirmLabel="لغو وظیفه" danger
          onClose={() => setDialog(null)}
          onConfirm={() => act(`/tasks/${encodeURIComponent(dialog.task.id)}/cancel`, 'وظیفه لغو شد.')} />
      )}
    </>
  );
}
