'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../_providers/auth';
import Icon from '../../components/Icon';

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
  const target = next.startsWith('/') ? next : '/dashboard';

  useEffect(() => {
    if (status === 'authenticated') router.replace(target);
  }, [status, target, router]);

  async function submit(e) {
    e.preventDefault();
    if (!username.trim() || !password) { setError('نام کاربری و رمز عبور را وارد کنید.'); return; }
    setBusy(true);
    setError('');
    try {
      await login(username.trim(), password);
      router.replace(target);
    } catch (err) {
      setError(err.message || 'ورود انجام نشد.');
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="login-card">
        <div className="login-seal" aria-hidden="true">م</div>
        <h1 className="login-title">سامانه مکاتبات اداری</h1>
        <p className="login-sub">برای ادامه وارد شوید</p>

        {notice && <div className="alert alert-warn">{notice}</div>}
        {error && <div className="alert alert-danger" role="alert">{error}</div>}

        <form className="login-form" onSubmit={submit}>
          <label className="login-field">
            <span className="login-label">نام کاربری</span>
            <span className="login-input">
              <Icon name="user" size={18} />
              <input id="username" dir="ltr" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
            </span>
          </label>
          <label className="login-field">
            <span className="login-label">رمز عبور</span>
            <span className="login-input">
              <Icon name="lock" size={18} />
              <input id="password" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            </span>
          </label>
          <button className="btn btn-primary login-submit" type="submit" disabled={busy}>
            <span>{busy ? 'در حال ورود…' : 'ورود به سامانه'}</span>
            {!busy && <Icon name="arrow" size={18} />}
          </button>
        </form>
      </div>
      <div className="login-foot">دسترسی فقط برای کاربران مجاز سازمان</div>
    </div>
  );
}
