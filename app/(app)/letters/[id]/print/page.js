'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, imageUrl, items } from '../../../../../lib/api';
import { useLoader } from '../../../../../lib/hooks';
import { jdate } from '../../../../../lib/format';
import { label, SIG_RESULT, SIG_TYPE, TYPE } from '../../../../../lib/labels';
import { sanitizeHtml } from '../../../../../lib/sanitize';
import { ErrorBox, Loading } from '../../../../../components/ui';

export default function PrintPage() {
  const { id } = useParams();
  const { data, error, loading } = useLoader(async () => {
    const letter = (await api('GET', `/letters/${encodeURIComponent(id)}`)).letter;
    const sigs = items(await api('GET', `/letters/${encodeURIComponent(id)}/signatures`));
    const verify = await api('POST', `/letters/${encodeURIComponent(id)}/signatures/verify`, {}).catch(() => ({ signatures: [] }));
    const results = Object.fromEntries((verify.signatures || []).map(s => [s.id, s.result]));
    const attachments = items(await api('GET', `/letters/${encodeURIComponent(id)}/attachments`));
    return { letter, sigs, results, attachments };
  }, [id]);

  if (loading && !data) return <Loading rows={6} />;
  if (error) return <ErrorBox error={error} />;
  const { letter: l, sigs, results, attachments } = data;

  return (
    <>
      <div className="no-print print-actions">
        <button className="btn btn-primary" type="button" onClick={() => window.print()}>چاپ یا ذخیره به‌صورت PDF</button>
        <Link className="btn btn-ghost" href={`/letters/${id}`}>بازگشت</Link>
      </div>

      <article className="print-sheet" dir="rtl">
        <header className="print-head">
          <div className="print-org">سازمان</div>
          <div className="print-meta">
            <div>شماره: <span className="num">{l.letter_number || 'شماره‌گذاری نشده'}</span></div>
            <div>تاریخ: {jdate(l.letter_date || l.created_at)}</div>
          </div>
        </header>
        <div className="print-title">{label(TYPE, l.type)}</div>
        <table className="print-table">
          <tbody>
            <tr><th>گیرنده</th><td>{l.recipient_name || '—'}{l.recipient_position ? ` — ${l.recipient_position}` : ''}</td></tr>
            <tr><th>موضوع</th><td>{l.subject_fa}</td></tr>
          </tbody>
        </table>
        <div className="print-body" dangerouslySetInnerHTML={{ __html: sanitizeHtml(l.body_fa) }} />

        <section className="print-sigs">
          {sigs.length === 0 && <div className="small">امضایی ثبت نشده است.</div>}
          {sigs.map(s => (
            <SignatureBlock key={s.id} sig={s} result={results[s.id]} />
          ))}
        </section>

        {attachments.length > 0 && (
          <section className="print-attachments">
            <div className="print-title" style={{ fontSize: 14 }}>پیوست‌ها</div>
            <ul>{attachments.map(a => <li key={a.id}>{a.filename || a.original_name}</li>)}</ul>
          </section>
        )}
      </article>
    </>
  );
}

function SignatureBlock({ sig, result }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let url = null;
    if (sig.signature_type === 'visual' && sig.signer_id) {
      imageUrl(`/signatures/users/${sig.signer_id}/image`).then(u => { url = u; setSrc(u); });
    }
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [sig.id, sig.signature_type, sig.signer_id]);

  return (
    <div className="print-sig">
      {src && <img src={src} alt="" />}
      <div className="print-sig-name">{sig.signer_name || '—'}</div>
      <div className="small">{SIG_TYPE[sig.signature_type] || sig.signature_type} · {jdate(sig.signed_at, true)}</div>
      {result && <div className="small">{SIG_RESULT[result] || result}</div>}
    </div>
  );
}
