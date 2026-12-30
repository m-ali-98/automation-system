'use client';

import { useState } from 'react';
import { api, imageUrl, items } from '../lib/api';
import { fileToBase64, jdate } from '../lib/format';
import { SIG_RESULT, SIG_TYPE } from '../lib/labels';
import { useLoader } from '../lib/hooks';
import { useToast } from '../app/_providers/toast';
import { useAuth } from '../app/_providers/auth';
import { Empty, ErrorBox, Loading, Sheet } from './ui';

const SIGNABLE = ['approved', 'registered'];
const MAX_IMAGE = 2 * 1024 * 1024;

export default function Signatures({ letter }) {
  const toast = useToast();
  const { can } = useAuth();
  const { data, error, loading, reload } = useLoader(async () => {
    const [sigs, profile] = await Promise.all([
      api('GET', `/letters/${letter.id}/signatures`).then(items),
      api('GET', '/signatures/profile').catch(() => ({ profile: null })),
    ]);
    const hasProfile = !!profile.profile;
    const img = hasProfile ? await imageUrl('/signatures/profile/image') : null;
    return { sigs, hasProfile, img };
  }, [letter.id, letter.status]);
  const [verify, setVerify] = useState(null);
  const [busy, setBusy] = useState(false);

  const canSign = can('letter:sign') && SIGNABLE.includes(letter.status);

  async function sign(type) {
    setBusy(true);
    try {
      await api('POST', `/letters/${letter.id}/signatures`, { type });
      toast(type === 'visual' ? 'امضای تصویری ثبت شد.' : 'امضای رمزنگاری ثبت شد.', 'success');
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function runVerify() {
    setBusy(true);
    try {
      const res = await api('POST', `/letters/${letter.id}/signatures/verify`, {});
      setVerify(res);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <ProfileCard onSaved={reload} />

      <ErrorBox error={error} />
      {loading && !data ? <Loading /> : (
        <Sheet
          title="امضاهای این مکاتبه"
          actions={<>
            {canSign && (
              <>
                <button className="btn btn-ghost btn-sm" type="button" disabled={busy || !data?.hasProfile}
                  title={data?.hasProfile ? '' : 'ابتدا تصویر امضای خود را ذخیره کنید'} onClick={() => sign('visual')}>
                  امضای تصویری
                </button>
                <button className="btn btn-primary btn-sm" type="button" disabled={busy} onClick={() => sign('cryptographic')}>
                  امضای رمزنگاری
                </button>
              </>
            )}
            <button className="btn btn-gold btn-sm" type="button" disabled={busy} onClick={runVerify}>بررسی امضاها</button>
          </>}
          flush
        >
          {(data?.sigs || []).length === 0 ? <Empty title="امضایی ثبت نشده" text={SIGNABLE.includes(letter.status) ? 'پس از تأیید، امضا ثبت می‌شود.' : 'امضا پس از تأیید مکاتبه ممکن است.'} /> : (
            <div className="table-scroll">
              <table className="ledger">
                <thead><tr><th>امضاکننده</th><th>نوع</th><th>زمان</th><th>اثرانگشت</th><th>وضعیت</th></tr></thead>
                <tbody>
                  {data.sigs.map(s => (
                    <tr key={s.id}>
                      <td><div className="subject">{s.signer_name || '—'}</div>{s.signer_position && <div className="meta">{s.signer_position}</div>}</td>
                      <td>{SIG_TYPE[s.signature_type] || s.signature_type}</td>
                      <td className="meta">{jdate(s.signed_at, true)}</td>
                      <td className="meta ltr num">{(s.content_hash || '').slice(0, 12)}…</td>
                      <td><span className={`stamp ${s.revoked ? 'stamp-bad' : 'stamp-ok'}`}>{s.revoked ? 'باطل شده' : 'فعال'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Sheet>
      )}

      {verify && (
        <Sheet title="نتیجه بررسی">
          <div className="small muted" style={{ marginBottom: 12 }}>
            کلید بررسی: <span className="ltr num">{verify.publicKeyId || '—'}</span> · الگوریتم: Ed25519
          </div>
          {(verify.signatures || []).length === 0
            ? <Empty title="امضایی برای بررسی نیست" />
            : (
              <div className="table-scroll">
                <table className="ledger">
                  <thead><tr><th>نوع</th><th>امضاکننده</th><th>نتیجه</th></tr></thead>
                  <tbody>
                    {verify.signatures.map(s => (
                      <tr key={s.id}>
                        <td>{SIG_TYPE[s.signature_type] || s.signature_type}</td>
                        <td>{s.signer_name || '—'}</td>
                        <td><span className={`stamp ${s.result === 'valid' ? 'stamp-ok' : s.result === 'appearance_only' ? 'stamp-neutral' : 'stamp-bad'}`}>{SIG_RESULT[s.result] || s.result}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          <div className="small muted" style={{ marginTop: 12 }}>امضای تصویری فقط نمایشی است و در بررسی رمزنگاری لحاظ نمی‌شود.</div>
        </Sheet>
      )}
    </div>
  );
}

function ProfileCard({ onSaved }) {
  const toast = useToast();
  const { data, loading, reload } = useLoader(async () => {
    const p = await api('GET', '/signatures/profile').catch(() => ({ profile: null }));
    const img = p.profile ? await imageUrl('/signatures/profile/image') : null;
    return { has: !!p.profile, img };
  }, []);
  const [busy, setBusy] = useState(false);

  async function save(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE) { toast('حجم تصویر بیش از ۲ مگابایت است.', 'error'); return; }
    setBusy(true);
    try {
      const contentBase64 = await fileToBase64(file);
      await api('PUT', '/signatures/profile', { contentBase64 });
      toast('تصویر امضا ذخیره شد.', 'success');
      reload();
      onSaved?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="تصویر امضای من">
      <div className="row" style={{ alignItems: 'stretch' }}>
        <div className="sig-card" style={{ width: 240 }}>
          {loading && !data ? <span className="muted small">در حال بارگذاری…</span>
            : data?.img ? <img src={data.img} alt="تصویر امضا" /> : <span className="muted small">تصویری ثبت نشده است</span>}
        </div>
        <div style={{ flex: 1, minWidth: 240, display: 'grid', gap: 10, alignContent: 'center' }}>
          <input className="input" type="file" accept=".png,.jpg,.jpeg,.webp" onChange={save} disabled={busy} aria-label="تصویر امضا" />
          <div className="field-hint">PNG، JPG یا WEBP تا ۲ مگابایت. تصویر امضا فقط جنبه نمایشی دارد و تأیید رمزنگاری نیست.</div>
        </div>
      </div>
    </Sheet>
  );
}
