'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { STATUS, TYPE, label } from '../lib/labels';
import { jdate } from '../lib/format';

/** Rubber-stamp status mark for a letter status. */
export function StatusStamp({ status }) {
  return <span className={`stamp stamp-${status}`}>{label(STATUS, status)}</span>;
}

/** Plain pill for counts and small labels. */
export function Pill({ children, tone }) {
  return <span className={`pill ${tone ? `pill-${tone}` : ''}`}>{children}</span>;
}

export function PageHead({ kicker, title, subtitle, actions }) {
  return (
    <header className="page-head">
      <div>
        {kicker && <div className="page-kicker">{kicker}</div>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <div className="page-sub">{subtitle}</div>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Sheet({ title, actions, children, flush = false, className = '' }) {
  return (
    <section className={`sheet ${className}`}>
      {(title || actions) && (
        <div className="sheet-head">
          {title ? <div className="sheet-title">{title}</div> : <span />}
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      <div className={`sheet-body ${flush ? 'flush' : ''}`}>{children}</div>
    </section>
  );
}

const ACCENTS = ['var(--verm)', 'var(--ochre)', 'var(--green)', 'var(--blue)', 'var(--plum)', 'var(--ink)'];

export function StatCards({ cards }) {
  return (
    <div className="stats">
      {cards.map((c, i) => (
        <div key={c.label} className="stat" style={{ '--accent': c.accent || ACCENTS[i % ACCENTS.length] }}>
          <div className="stat-label">{c.label}</div>
          <div className="stat-value">{c.display ?? c.value}</div>
          {c.hint && <div className="stat-hint">{c.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function Empty({ title = 'موردی یافت نشد', text, action }) {
  return (
    <div className="empty">
      <div className="empty-mark">∅</div>
      <div className="empty-title">{title}</div>
      {text && <div className="small">{text}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function Loading({ rows = 4 }) {
  return (
    <div className="loader" aria-busy="true" role="status">
      <div className="loader-head">
        <span className="loader-dot" aria-hidden="true" />
        <span>در حال بارگذاری…</span>
      </div>
      <div className="loader-rows">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="loader-row" style={{ animationDelay: `${i * 0.12}s` }}>
            <span className="loader-cell" />
            <span className="loader-cell short" />
            <span className="loader-cell" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="alert alert-danger">{error.message || 'خطایی رخ داد.'}</div>;
}

/** Link-style tabs driven by a `tab` key. */
export function TabBar({ tabs, active, hrefFor }) {
  return (
    <nav className="tabs" aria-label="بخش‌ها">
      {tabs.map(([key, text]) => (
        <Link key={key} href={hrefFor(key)} className={`tab ${key === active ? 'active' : ''}`} aria-current={key === active ? 'page' : undefined}>
          {text}
        </Link>
      ))}
    </nav>
  );
}

export function KV({ items }) {
  return (
    <div className="kv">
      {items.map(([k, v]) => (
        <div key={k} className="kv-row">
          <span className="kv-key">{k}</span>
          <span className="kv-val">{v || '—'}</span>
        </div>
      ))}
    </div>
  );
}

/** Ledger table of letters. Clicking a row opens the letter. */
export function LetterTable({ letters }) {
  const router = useRouter();
  if (!letters.length) return <Empty title="مکاتبه‌ای نیست" />;
  return (
    <div className="table-scroll">
      <table className="ledger">
        <thead>
          <tr>
            <th>شماره</th><th>نوع</th><th>موضوع</th><th>فرستنده ← گیرنده</th><th>وضعیت</th><th>تاریخ</th>
          </tr>
        </thead>
        <tbody>
          {letters.map(l => (
            <tr key={l.id} className="clickable" onClick={() => router.push(`/letters/${l.id}`)}>
              <td className="num">{l.letter_number || <span className="muted">—</span>}</td>
              <td>{label(TYPE, l.type)}</td>
              <td><div className="subject">{l.subject_fa}</div></td>
              <td><div className="meta">{l.sender_name || '—'} ← {l.recipient_name || '—'}</div></td>
              <td><StatusStamp status={l.status} /></td>
              <td className="meta">{jdate(l.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Modal with a form built from a field list. onSubmit receives the values. */
export function FormDialog({ title, fields, submitLabel = 'ثبت', danger = false, onSubmit, onClose, intro }) {
  const initial = Object.fromEntries(fields.map(f => [f.name, f.value ?? defaultValue(f)]));
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const set = (name, v) => setValues(s => ({ ...s, [name]: v }));

  async function submit(e) {
    e.preventDefault();
    const missing = fields.find(f => f.required && !String(values[f.name] ?? '').trim());
    if (missing) { setError(`«${missing.label}» را وارد کنید.`); return; }
    setBusy(true);
    setError('');
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err.message || 'خطا در انجام عملیات');
      setBusy(false);
    }
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form className="dialog" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit}>
        <div className="dialog-head"><div className="dialog-title">{title}</div></div>
        <div className="dialog-body">
          {intro && <div className="small muted">{intro}</div>}
          {error && <div className="alert alert-danger">{error}</div>}
          {fields.map(f => (
            <Field key={f.name} field={f} value={values[f.name]} onChange={v => set(f.name, v)} />
          ))}
        </div>
        <div className="dialog-foot">
          <button type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>
            {busy ? 'در حال انجام…' : submitLabel}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>انصراف</button>
        </div>
      </form>
    </div>
  );
}

function defaultValue(f) {
  if (f.type === 'file') return null;
  if (f.type === 'select' && !f.placeholder && f.options?.[0]) return f.options[0][0];
  return '';
}

/** One labelled form control. Used by dialogs and screens. */
export function Field({ field, value, onChange, className = '' }) {
  const id = `f-${field.name}`;
  const common = {
    id,
    name: field.name,
    value: value ?? '',
    onChange: e => onChange(e.target.value),
    required: !!field.required,
    dir: field.ltr ? 'ltr' : undefined,
    placeholder: field.placeholder,
    disabled: !!field.disabled,
  };
  if (field.type === 'file') {
    return (
      <div className={`field ${field.span2 ? 'span-2' : ''} ${className}`}>
        <label className="field-label" htmlFor={id}>{field.label}{field.required && <span className="req">*</span>}</label>
        <input id={id} className="input" type="file" required={!!field.required}
          onChange={e => onChange(e.target.files?.[0] || null)} />
        {field.hint && <div className="field-hint">{field.hint}</div>}
      </div>
    );
  }
  return (
    <div className={`field ${field.span2 ? 'span-2' : ''} ${className}`}>
      <label className="field-label" htmlFor={id}>
        {field.label}{field.required && <span className="req">*</span>}
      </label>
      {field.type === 'select' ? (
        <select className="select" {...common}>
          {field.placeholder && <option value="">{field.placeholder}</option>}
          {field.placeholder && <option value="">— انتخاب کنید —</option>}
          {(field.options || []).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea className="textarea" rows={field.rows || 4} {...common} />
      ) : (
        <input className="input" type={field.type || 'text'} {...common} />
      )}
      {field.hint && <div className="field-hint">{field.hint}</div>}
    </div>
  );
}

/** Confirmation dialog with a single message. Returns a promise via onConfirm. */
export function Confirm({ title, text, confirmLabel, danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function go() {
    setBusy(true);
    setError('');
    try { await onConfirm(); } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <div className="overlay" role="presentation">
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head"><div className="dialog-title">{title}</div></div>
        <div className="dialog-body">
          <div>{text}</div>
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
        <div className="dialog-foot">
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={go} disabled={busy}>{confirmLabel}</button>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>انصراف</button>
        </div>
      </div>
    </div>
  );
}
