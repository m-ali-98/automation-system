'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '../app/_providers/auth';
import { api } from '../lib/api';
import { ROLE, label } from '../lib/labels';

// Navigation groups. Each item is shown only when the user holds the permission.
const NAV = [
  {
    title: 'کار روزانه',
    items: [
      { href: '/dashboard', text: 'داشبورد', icon: 'د' },
      { href: '/correspondence', text: 'مکاتبات', icon: 'م', perm: 'letter:read' },
      { href: '/inbox', text: 'کارتابل', icon: 'ک', perm: 'inbox:read', count: 'inbox' },
      { href: '/tasks', text: 'وظایف', icon: 'و', perm: 'task:read', count: 'tasks' },
      { href: '/archive', text: 'بایگانی', icon: 'ب', perm: 'archive:read' },
      { href: '/notifications', text: 'اعلان‌ها', icon: 'ا', count: 'notifications' },
    ],
  },
  {
    title: 'مدیریت',
    items: [
      { href: '/workflow', text: 'گردش کار', icon: 'گ', perm: 'workflow:read' },
      { href: '/templates', text: 'قالب‌ها', icon: 'ق', perm: 'template:read' },
      { href: '/numbering', text: 'شماره‌گذاری', icon: 'ش', perm: 'numbering:read' },
      { href: '/users', text: 'کاربران و نقش‌ها', icon: 'ن', perm: 'user:read' },
      { href: '/reports', text: 'گزارش‌ها', icon: 'ج', perm: 'dashboard:read' },
      { href: '/audit', text: 'ممیزی', icon: 'ث', perm: 'audit:read' },
    ],
  },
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
  const [open, setOpen] = useState(false);
  const counts = useCounts(!!user);
  const [q, setQ] = useState('');

  useEffect(() => { setOpen(false); }, [pathname]);

  const initials = (user?.firstName?.[0] || user?.username?.[0] || '؟');
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username;

  function submitSearch(e) {
    e.preventDefault();
    const term = q.trim();
    if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  return (
    <div className="app">
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="ناوبری اصلی">
        <Link href="/dashboard" className="brand">
          <span className="brand-seal" aria-hidden="true">م</span>
          <span>
            <span className="brand-title">سامانه مکاتبات اداری</span>
            <span className="brand-sub" style={{ display: 'block' }}>دبیرخانه و گردش کار</span>
          </span>
        </Link>

        <nav className="nav">
          {NAV.map(group => {
            const visible = group.items.filter(it => !it.perm || can(it.perm));
            if (!visible.length) return null;
            return (
              <div key={group.title}>
                <div className="nav-section">{group.title}</div>
                {visible.map(it => {
                  const active = pathname === it.href || pathname.startsWith(it.href + '/');
                  const count = it.count ? counts[it.count] : 0;
                  return (
                    <Link key={it.href} href={it.href} className={`nav-link ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
                      <span className="nav-icon" aria-hidden="true">{it.icon}</span>
                      <span>{it.text}</span>
                      {count > 0 && <span className="nav-count num">{count > 99 ? '۹۹+' : toFaSafe(count)}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div>{fullName}</div>
          <div>{label(ROLE, user?.roleName)}</div>
        </div>
      </aside>
      {open && <div className="menu-scrim open" onClick={() => setOpen(false)} aria-hidden="true" />}

      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-sm menu-toggle" onClick={() => setOpen(o => !o)} aria-label="باز کردن منو">
            منو
          </button>
          <form className="search" role="search" onSubmit={submitSearch}>
            <span aria-hidden="true" className="muted">⌕</span>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="جست‌وجو در موضوع، متن و شماره مکاتبه…" aria-label="جست‌وجو" />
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
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

function toFaSafe(n) {
  return String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
}
