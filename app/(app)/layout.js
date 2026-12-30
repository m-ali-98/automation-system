'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '../_providers/auth';
import Shell from '../../components/Shell';

/** Every screen in this group needs a verified session. */
export default function AppLayout({ children }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'anonymous') {
      const next = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${next}`);
    }
  }, [status, pathname, router]);

  if (status !== 'authenticated') {
    return (
      <div className="splash" role="status" aria-live="polite">
        <div className="splash-inner">
          <img className="splash-logo" src="/brand/ravandnx-logo.png" alt="" width="64" height="64" />
          <div className="splash-text">RavandNX</div>
          <div className="splash-sub">در حال بارگذاری…</div>
        </div>
      </div>
    );
  }
  return <Shell>{children}</Shell>;
}
