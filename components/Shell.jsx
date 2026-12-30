'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '../app/_providers/auth';
import { api } from '../lib/api';
import { ROLE, label } from '../lib/labels';
import { faNum, toFa } from '../lib/format';

// Tab groups. Each item is shown only when the user holds its permission.
const GROUPS = [
  [
    { href: '/dashboard', text: 'داشبورد' },
    { href: '/correspondence', text: 'مکاتبات', perm: 'letter:read' },
    { href: '/inbox', text: 'کارتابل', perm: 'inbox:read', count: 'inbox' },
    { href: '/tasks', text: 'وظایف', perm: 'task:read', count: 'tasks' },
    { href: '/archive', text: 'بایگانی', perm: 'archive:read' },
    { href: '/notifications', text: 'اعلان‌ها', count: 'notifications' },
  ],
  [
    { href: '/workflow', text: 'گردش کار', perm: 'workflow:read' },
    { href: '/templates', text: 'قالب‌ها', perm: 'template:read' },
    { href: '/numbering', text: 'شماره‌گذاری', perm: 'numbering:read' },
    { href: '/users', text: 'کاربران', perm: 'user:read' },
    { href: '/reports', text: 'گزارش‌ها', perm: 'dashboard:read' },
    { href: '/audit', text: 'ممیزی', perm: 'audit:read' },
  ],
];

function useCounts(enabled) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!enabled) return;
    api('GET', '/dashboard')
      .then(d => {
        const c = d.counts || {};
        setCounts({
          inbox: (c.pendingApprovals || 0) + (c.pendingSignatures || 0),
          tasks: c.pendingTasks || 0,
          notifications: c.unreadNotifications || 0,
        });
      })
      .catch(() => setCounts({}));
  }, [enabled]);
  return counts;
}

export default function Shell({ children }) {
  const { user, can, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const counts = useCounts(!!user);
  const [q, setQ] = useState('');

  const initials = (user?.firstName?.[0] || user?.username?.[0] || '؟');
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username;

  function submitSearch(e) {
    e.preventDefault();
    const term = q.trim();
    if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  const groups = GROUPS.map(g => g.filter(it => !it.perm || can(it.perm))).filter(g => g.length);

  return (
    <div className="app">
      <header className="topbar">
        <Link href="/dashboard" className="brand" aria-label="داشبورد">
          <span className="brand-seal" aria-hidden="true">م</span>
          <span className="brand-title">سامانه مکاتبات</span>
        </Link>
        <form className="search" role="search" onSubmit={submitSearch}>
          <span aria-hidden="true">⌕</span>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="جست‌وجوی مکاتبه" aria-label="جست‌وجو" />
        </form>
        <div className="spacer" />
        <div className="user-chip">
          <div className="user-meta">
            <div className="user-name">{fullName}</div>
            <div className="user-role">{label(ROLE, user?.roleName)}</div>
          </div>
          <div className="avatar" aria-hidden="true">{initials}</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>خروج</button>
        </div>
      </header>

      <nav className="tabnav" aria-label="ناوبری اصلی">
        {groups.map((g, gi) => (
          <span key={gi} style={{ display: 'contents' }}>
            {gi > 0 && <span className="tabnav-divider" aria-hidden="true" />}
            {g.map(it => {
              const active = pathname === it.href || pathname.startsWith(it.href + '/');
              const count = it.count ? counts[it.count] : 0;
              return (
                <Link key={it.href} href={it.href} className={`tabnav-link ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
                  {it.text}
                  {count > 0 && <span className="tabnav-count num">{count > 99 ? toFa('99+') : faNum(count)}</span>}
                </Link>
              );
            })}
          </span>
        ))}
      </nav>

      <main className="content">{children}</main>
    </div>
  );
}
