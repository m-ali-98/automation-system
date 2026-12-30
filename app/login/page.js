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
          <span className="brand-title">سامانه مکاتبات</span>
        </div>
        <h1>هر نامه، <em>با شماره</em>، مسیری روشن.</h1>
        <div className="login-foot">دسترسی فقط برای کاربران مجاز</div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <span className="brand-seal" style={{ width: 52, height: 52, fontSize: 26 }}>م</span>
          <h2 style={{ marginTop: 22 }}>ورود</h2>
          <div className="sub">نام کاربری و رمز عبور سازمانی</div>

          {notice && <div className="alert alert-warn">{notice}</div>}
          {error && <div className="alert alert-danger" role="alert">{error}</div>}

          <form className="login-form" onSubmit={submit}>
            <div className="field">
              <label className="field-label" htmlFor="username">نام کاربری</label>
              <input id="username" className="input" dir="ltr" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">رمز عبور</label>
              <input id="password" className="input" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? 'در حال ورود…' : 'ورود'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
