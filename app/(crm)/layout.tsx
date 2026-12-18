'use client';

import { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { usePathname } from 'next/navigation';
import Sidebar from '../../components/Sidebar';
import NotificationBell from '../../components/NotificationBell';
import KeyboardShortcuts from '../../components/KeyboardShortcuts';
import { Spinner } from '../../components/ui';
import { useAppDispatch, useAppSelector } from '../../lib/store/store';
import { loadCrmData } from '../../lib/store/slices/crmSlice';

const PAGE_TITLES: Record<string, [string, string]> = {
  '/dashboard': ['Dashboard', 'Your day at a glance'],
  '/leads': ['Leads', 'Search, filter and work every enquiry'],
  '/pipeline': ['Sales Pipeline', 'Drag leads across stages'],
  '/tasks': ['Follow-ups & Tasks', 'Never miss a callback'],
  '/calls': ['Call Logs', 'Every call made and received'],
  '/reports': ['Reports & Analytics', 'Sources, conversions and team performance'],
  '/team': ['Team', 'Users, roles and workload'],
  '/settings': ['Settings', 'Stages, sources, fields, templates and integrations'],
  '/profile': ['My Profile', 'Your details and password'],
};

const getTitle = (pathname: string): [string, string] => {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  if (/^\/leads\/.+\/history$/.test(pathname)) return ['Lead Audit History', 'Every change on this lead'];
  if (/^\/leads\/.+/.test(pathname)) return ['Lead Profile', 'Calls, messages, tasks and files in one place'];
  return ['Dashboard', ''];
};

export default function CRMLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const { isAuthenticated, loading } = useAppSelector((s) => s.auth);
  const crmLoaded = useAppSelector((s) => s.crm.loaded);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    // Full page load so proxy.ts can clear the rejected session cookie.
    if (!loading && !isAuthenticated) window.location.replace('/login?expired=1');
  }, [isAuthenticated, loading]);

  useEffect(() => {
    if (isAuthenticated && !crmLoaded) dispatch(loadCrmData());
  }, [isAuthenticated, crmLoaded, dispatch]);

  if (loading || !isAuthenticated || !crmLoaded) return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center">
      <Spinner size={12} />
    </div>
  );

  const [title, sub] = getTitle(pathname);

  return (
    <div className="flex h-[100dvh] bg-bg-primary text-text-primary font-sans overflow-hidden">
      <Sidebar mobileOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex flex-col flex-1 min-w-0 min-h-0 overflow-y-auto">
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3 lg:py-4 bg-bg-secondary/60 border-b border-border-subtle h-16 lg:h-20 sticky top-0 backdrop-blur-md z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMenuOpen(true)} aria-label="Open menu"
              className="lg:hidden p-2 -ml-1 rounded-xl border border-border-subtle hover:bg-card-bg-hover text-text-secondary hover:text-text-primary cursor-pointer shrink-0">
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl lg:text-2xl font-heading text-text-primary tracking-wide truncate">{title}</h2>
              <p className="text-xs text-text-muted truncate hidden sm:block">{sub}</p>
            </div>
          </div>
          <NotificationBell />
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">{children}</main>
        <KeyboardShortcuts />
      </div>
    </div>
  );
}
