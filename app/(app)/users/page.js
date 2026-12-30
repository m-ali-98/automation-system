'use client';

import { useState } from 'react';
import { api, items } from '../../../lib/api';
import { useLoader } from '../../../lib/hooks';
import { label, ROLE } from '../../../lib/labels';
import { toFa, faNum } from '../../../lib/format';
import { useToast } from '../../../app/_providers/toast';
import { Confirm, Empty, ErrorBox, FormDialog, Loading, PageHead, Pill, Sheet } from '../../../components/ui';

const BRANCHES = [['br-main', 'شعبه اصلی'], ['br-north', 'شعبه شمال']];
const DEPARTMENTS = [
  ['dep-secret', 'دبیرخانه'], ['dep-finance', 'مدیریت مالی'], ['dep-legal', 'امور حقوقی'],
  ['dep-hr', 'منابع انسانی'], ['dep-tech', 'فناوری اطلاعات'], ['dep-sales', 'فروش و بازاریابی'],
];

export default function UsersPage() {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const { data, error, loading, reload } = useLoader(async () => {
    const [d, rd] = await Promise.all([api('GET', '/users?limit=200'), api('GET', '/users/roles')]);
    return { users: items(d), roles: rd.roles || items(rd) };
  }, []);

  return (
    <>
      <PageHead kicker="مدیریت دسترسی" title="کاربران و نقش‌ها"
        subtitle={data ? `${faNum(data.users.length)} کاربر` : ''}
        actions={<button className="btn btn-primary" onClick={() => setDialog({ kind: 'new' })}>کاربر جدید</button>} />
      {loading && !data && <Loading rows={5} />}
      {error && <ErrorBox error={error} />}
      {data && (
        <>
          {data.users.length === 0
            ? <Empty title="کاربری ثبت نشده است" />
            : <Sheet flush>
                <div className="table-scroll">
                  <table className="ledger">
                    <thead><tr><th>نام کاربری</th><th>نام</th><th>نقش</th><th>واحد</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                    <tbody>
                      {data.users.map(u => {
                        const active = !(u.isActive === 0 || u.is_active === 0);
                        return (
                          <tr key={u.id}>
                            <td className="num" dir="ltr" style={{ textAlign: 'right' }}>{u.username}</td>
                            <td className="subject">{`${u.firstName || ''} ${u.lastName || ''}`.trim()}</td>
                            <td>{label(ROLE, u.roleName)}</td>
                            <td>{u.departmentName || '—'}</td>
                            <td><Pill tone={active ? 'teal' : ''}>{active ? 'فعال' : 'غیرفعال'}</Pill></td>
                            <td>
                              {u.roleName !== 'superadmin' && active &&
                                <button className="btn btn-danger btn-xs" onClick={() => setDialog({ kind: 'off', user: u })}>غیرفعال‌سازی</button>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Sheet>}

          <div style={{ height: 20 }} />
          <Sheet title="نقش‌ها">
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>نقش</th><th>توضیح</th></tr></thead>
                <tbody>
                  {data.roles.map(r => <tr key={r.id || r.name}><td className="subject">{label(ROLE, r.name)}</td><td className="meta">{r.description || ''}</td></tr>)}
                </tbody>
              </table>
            </div>
          </Sheet>
        </>
      )}

      {dialog?.kind === 'new' && (
        <FormDialog title="ایجاد کاربر" submitLabel="ایجاد کاربر" onClose={() => setDialog(null)}
          fields={[
            { name: 'username', label: 'نام کاربری', required: true, ltr: true },
            { name: 'password', label: 'رمز عبور اولیه', type: 'password', required: true, ltr: true },
            { name: 'firstName', label: 'نام', required: true },
            { name: 'lastName', label: 'نام خانوادگی', required: true },
            { name: 'roleId', label: 'نقش', type: 'select', required: true, placeholder: true, options: (data?.roles || []).map(r => [r.id, label(ROLE, r.name)]) },
            { name: 'branchId', label: 'شعبه', type: 'select', required: true, options: BRANCHES },
            { name: 'departmentId', label: 'واحد', type: 'select', required: true, options: DEPARTMENTS },
          ]}
          onSubmit={async v => {
            await api('POST', '/users', v);
            toast('کاربر ایجاد شد.', 'success');
            setDialog(null);
            reload();
          }} />
      )}
      {dialog?.kind === 'off' && (
        <Confirm title="غیرفعال‌سازی کاربر" text={`دسترسی «${dialog.user.username}» قطع شود؟`} confirmLabel="غیرفعال‌سازی" danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await api('DELETE', `/users/${encodeURIComponent(dialog.user.id)}`);
            toast('کاربر غیرفعال شد.', 'success');
            setDialog(null);
            reload();
          }} />
      )}
    </>
  );
}
