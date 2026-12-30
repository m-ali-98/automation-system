'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '../app/_providers/auth';
import { api } from '../lib/api';
import { ROLE, label } from '../lib/labels';
import { faNum, toFa } from '../lib/format';
import Icon from './Icon';

// Tab groups. Each item is shown only when the user holds its permission.
const GROUPS = [
  [
    { href: '/dashboard', icon: 'dashboard', text: 'داشبورد' },
    { href: '/correspondence', icon: 'letters', text: 'مکاتبات', perm: 'letter:read' },
    { href: '/inbox', icon: 'inbox', text: 'کارتابل', perm: 'inbox:read', count: 'inbox' },
    { href: '/tasks', icon: 'tasks', text: 'وظایف', perm: 'task:read', count: 'tasks' },
    { href: '/archive', icon: 'archive', text: 'بایگانی', perm: 'archive:read' },
    { href: '/notifications', icon: 'bell', text: 'اعلان‌ها', count: 'notifications' },
  ],
  [
    { href: '/workflow', icon: 'workflow', text: 'گردش کار', perm: 'workflow:read' },
    { href: '/templates', icon: 'template', text: 'قالب‌ها', perm: 'template:read' },
    { href: '/numbering', icon: 'numbering', text: 'شماره‌گذاری', perm: 'numbering:read' },
    { href: '/users', icon: 'users', text: 'کاربران', perm: 'user:read' },
    { href: '/reports', icon: 'reports', text: 'گزارش‌ها', perm: 'dashboard:read' },
    { href: '/audit', icon: 'audit', text: 'ممیزی', perm: 'audit:read' },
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
          <img className="brand-logo" src="/brand/ravandnx-logo.png" alt="" width="40" height="40" />
          <span className="brand-title">RavandNX</span>
        </Link>
        <form className="search" role="search" onSubmit={submitSearch}>
          <Icon name="search" size={16} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="جست‌وجوی مکاتبه" aria-label="جست‌وجو" />
        </form>
        <div className="spacer" />
        <div className="user-chip">
          <div className="user-meta">
            <div className="user-name">{fullName}</div>
            <div className="user-role">{label(ROLE, user?.roleName)}</div>
          </div>
          <div className="avatar" aria-hidden="true">{initials}</div>
          <button type="button" className="btn btn-ghost btn-sm logout" onClick={logout} aria-label="خروج"><Icon name="logout" size={16} /><span>خروج</span></button>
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
                  <Icon name={it.icon} size={17} />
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
