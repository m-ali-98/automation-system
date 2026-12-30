'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../_providers/auth';

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginView />
    </Suspense>
  );
}

function LoginView() {
  const { status, login, notice } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const next = params.get('next') || '/dashboard';

  useEffect(() => {
    if (status === 'authenticated') router.replace(next.startsWith('/') ? next : '/dashboard');
  }, [status, next, router]);

  async function submit(e) {
    e.preventDefault();
    if (!username.trim() || !password) { setError('نام کاربری و رمز عبور را وارد کنید.'); return; }
    setBusy(true);
    setError('');
    try {
      await login(username.trim(), password);
      router.replace(next.startsWith('/') ? next : '/dashboard');
    } catch (err) {
      setError(err.message || 'ورود انجام نشد.');
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-art" aria-hidden="true">
        <div className="login-ring" />
        <div className="brand">
          <span className="brand-seal">م</span>
          <span className="brand-title">سامانه مکاتبات اداری</span>
        </div>
        <div>
          <h1>هر نامه، با شماره، مسیر و سابقه‌ای روشن</h1>
          <p>از ثبت پیش‌نویس تا بایگانی، همه مراحل مکاتبه در یک دفتر رسمی دیجیتال ثبت می‌شود.</p>
        </div>
        <div className="login-foot">دسترسی فقط برای کاربران مجاز سازمان</div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="brand-seal" style={{ display: 'grid', placeItems: 'center', width: 52, height: 52, border: '2px solid var(--gold)', borderRadius: '50%', color: 'var(--gold)', fontWeight: 800, fontSize: 24 }}>م</div>
          <h2>ورود به سامانه</h2>
          <div className="muted small">با نام کاربری و رمز عبور سازمانی خود وارد شوید.</div>

          {notice && <div className="alert alert-warn" style={{ marginTop: 18 }}>{notice}</div>}
          {error && <div className="alert alert-danger" style={{ marginTop: 18 }} role="alert">{error}</div>}

          <form className="login-form" onSubmit={submit}>
            <div className="field">
              <label className="field-label" htmlFor="username">نام کاربری</label>
              <input id="username" className="input" dir="ltr" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">رمز عبور</label>
              <input id="password" className="input" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <button className="btn btn-primary" type="submit" disabled={busy} style={{ height: 46 }}>
              {busy ? 'در حال ورود…' : 'ورود'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
