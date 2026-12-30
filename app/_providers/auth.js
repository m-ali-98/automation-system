'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, clearToken, getToken, setToken, SESSION_ENDED_EVENT } from '../../lib/api';

const AuthContext = createContext(null);

/**
 * Session state for the whole app. A token is verified with /auth/me before any
 * protected screen renders. The session ends only on an authentication failure from
 * the server, and the reason is shown on the login page.
 */
export function AuthProvider({ children }) {
  const router = useRouter();
  const [status, setStatus] = useState('loading'); // loading | anonymous | authenticated
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState('');

  const loadMe = useCallback(async () => {
    const me = await api('GET', '/auth/me');
    setUser(me.user);
    setStatus('authenticated');
    return me.user;
  }, []);

  useEffect(() => {
    if (!getToken()) { setStatus('anonymous'); return; }
    loadMe().catch(() => { clearToken(); setStatus('anonymous'); });
  }, [loadMe]);

  useEffect(() => {
    const onEnded = e => {
      setUser(null);
      setStatus('anonymous');
      setNotice(e.detail || 'نشست شما پایان یافت.');
      router.replace('/login');
    };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [router]);

  const login = useCallback(async (username, password) => {
    const res = await api('POST', '/auth/login', { username, password });
    setToken(res.tokens.accessToken);
    setNotice('');
    return loadMe();
  }, [loadMe]);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setStatus('anonymous');
    router.replace('/login');
  }, [router]);

  const can = useCallback(perm => {
    if (!user) return false;
    if (user.roleName === 'superadmin') return true;
    const perms = user.permissions || [];
    return perms.includes('*') || perms.includes(perm);
  }, [user]);

  const value = useMemo(
    () => ({ status, user, notice, login, logout, can }),
    [status, user, notice, login, logout, can],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
