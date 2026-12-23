'use client';

import { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { usePathname } from 'next/navigation';
import Sidebar from '../../components/Sidebar';
import NotificationBell from '../../components/NotificationBell';
import KeyboardShortcuts from '../../components/KeyboardShortcuts';
import { Spinner, cx } from '../../components/ui';
import { useAppDispatch, useAppSelector } from '../../lib/store/store';
import { loadCrmData } from '../../lib/store/slices/crmSlice';
import { logout } from '../../lib/store/slices/authSlice';
import { CRM_API } from '../../lib/api';
import { DEVICE_BLOCKED_KEY, isPhoneOrTablet } from '../../lib/device';

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/leads': 'Leads',
  '/pipeline': 'Sales Pipeline',
  '/tasks': 'Follow-ups & Tasks',
  '/calls': 'Call Logs',
  '/reports': 'Reports & Analytics',
  '/team': 'Team',
  '/settings': 'Settings',
  '/profile': 'My Profile',
};

const getTitle = (pathname: string): string => {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  if (/^\/leads\/.+\/history$/.test(pathname)) return 'Lead Audit History';
  if (/^\/leads\/.+/.test(pathname)) return 'Lead Profile';
  return 'Dashboard';
};

export default function CRMLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const { isAuthenticated, loading, user } = useAppSelector((s) => s.auth);
  // Agents use the CRM on a laptop or desktop only (admins: any device). The backend refuses phones;
  // this also catches iPads, which tell servers they are a Mac.
  const agentOnMobile = isAuthenticated && !!user && user.role !== 'admin' && isPhoneOrTablet();
  const crmLoaded = useAppSelector((s) => s.crm.loaded);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    // Full page load so proxy.ts can clear the rejected session cookie.
    if (!loading && !isAuthenticated) window.location.replace('/login?expired=1');
  }, [isAuthenticated, loading]);

  useEffect(() => {
    if (!agentOnMobile) return;
    sessionStorage.setItem(DEVICE_BLOCKED_KEY, '1');
    CRM_API.logout().catch(() => {});
    dispatch(logout());
    window.location.replace('/login');
  }, [agentOnMobile, dispatch]);

  useEffect(() => {
    if (isAuthenticated && !crmLoaded && !agentOnMobile) dispatch(loadCrmData());
  }, [isAuthenticated, crmLoaded, agentOnMobile, dispatch]);

  if (loading || !isAuthenticated || !crmLoaded || agentOnMobile) return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center">
      <Spinner size={12} />
    </div>
  );

  const title = getTitle(pathname);
  // An open lead uses tighter page padding: the lead list sits beside it
  const tight = /^\/leads\/[^/]+/.test(pathname);

  return (
    <div className="flex h-[100dvh] bg-bg-primary text-text-primary font-sans overflow-hidden">
      <Sidebar mobileOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex flex-col flex-1 min-w-0 min-h-0 overflow-y-auto">
        <header className={cx('flex items-center justify-between gap-3 py-2 bg-bg-secondary/60 border-b border-border-subtle h-14 lg:h-16 shrink-0 sticky top-0 backdrop-blur-md z-20', tight ? 'px-3 sm:px-4' : 'px-4 sm:px-6 lg:px-8')}>
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMenuOpen(true)} aria-label="Open menu"
              className="lg:hidden p-2 -ml-1 rounded-xl border border-border-subtle hover:bg-card-bg-hover text-text-secondary hover:text-text-primary cursor-pointer shrink-0">
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="min-w-0 text-lg lg:text-xl font-heading text-text-primary tracking-wide truncate">{title}</h2>
          </div>
          <NotificationBell />
        </header>
        <main className={cx('flex-1 min-w-0', tight ? 'p-3 sm:p-4' : 'p-4 sm:p-6 lg:p-8')}>{children}</main>
        <KeyboardShortcuts />
      </div>
    </div>
  );
}
