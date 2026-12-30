'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../_providers/auth';
import Icon from '../../components/Icon';

// Renders fully on the server. The `next` parameter is read after mount so the
// form never depends on client-only hooks.
export default function LoginPage() {
  const { status, login, notice } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [target, setTarget] = useState('/dashboard');

  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) setTarget(next);
  }, []);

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
        <img className="login-logo" src="/brand/ravandnx-logo.png" alt="" width="72" height="72" />
        <h1 className="login-title">RavandNX</h1>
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
