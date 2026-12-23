'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  LayoutDashboard, Users, LogOut, Menu, X, KanbanSquare, CalendarCheck, PhoneCall, BarChart3, UsersRound, Settings, UserCircle,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { CRM_API } from '../lib/api';
import { logout } from '../lib/store/slices/authSlice';
import { useAppDispatch, useCrm } from '../lib/store/store';

export default function Sidebar({ mobileOpen = false, onClose }: { mobileOpen?: boolean; onClose?: () => void }) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const { user, isManager, isAdmin } = useCrm();
  const [collapsedPref, setCollapsed] = useState(false);
  // The drawer on phones is always full width; collapsing applies to the desktop rail only.
  const collapsed = collapsedPref && !mobileOpen;

  const handleLogout = () => {
    // Sign out locally at once; tell the server in the background so a slow API never blocks the UI.
    CRM_API.logout().catch(() => {});
    dispatch(logout());
    // Full page load so no signed-in page stays in the client router cache.
    window.location.replace('/login');
  };

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { href: '/leads', label: 'Leads', icon: Users, show: true },
    { href: '/pipeline', label: 'Pipeline', icon: KanbanSquare, show: true },
    { href: '/tasks', label: 'Follow-ups & Tasks', icon: CalendarCheck, show: true },
    { href: '/calls', label: 'Call Logs', icon: PhoneCall, show: true },
    { href: '/reports', label: 'Reports', icon: BarChart3, show: true },
    { href: '/team', label: 'Team', icon: UsersRound, show: isManager },
    { href: '/settings', label: 'Settings', icon: Settings, show: isManager },
  ].filter((n) => n.show);

  return (
    <>
    {mobileOpen && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" onClick={onClose} aria-hidden="true" />}
    <aside className={`flex flex-col bg-bg-secondary border-r border-border-subtle transition-all duration-300 h-[100dvh] shrink-0
      fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] ${mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
      lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 lg:shadow-none lg:max-w-none ${collapsed ? 'lg:w-20' : 'lg:w-64'}`}>
      <div className="flex items-center justify-between px-5 border-b border-border-subtle h-14 lg:h-16 shrink-0">
        {!collapsed && (
          <Link href="/dashboard" onClick={onClose} className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-white border border-border-subtle flex items-center justify-center shrink-0 p-0.5">
              <Image src="/brand/swastik-mark.png" alt="" width={40} height={40} className="w-full h-full object-contain" />
            </span>
            <span className="leading-tight min-w-0">
              <span className="block font-heading font-bold tracking-wide text-[15px] text-text-primary">SWASTIK</span>
              <span className="block text-[10px] font-semibold tracking-[0.18em] text-leaf">HEALTH TECH</span>
            </span>
          </Link>
        )}
        {collapsed && (
          <Image src="/brand/swastik-mark.png" alt="Swastik Health Tech" width={28} height={28} className="hidden lg:block w-7 h-7 object-contain" />
        )}
        <button onClick={() => setCollapsed(!collapsedPref)} aria-label="Toggle sidebar" className="hidden lg:block p-1.5 rounded-lg hover:bg-card-bg-hover text-text-secondary hover:text-text-primary cursor-pointer">
          <Menu className="w-5 h-5" />
        </button>
        <button onClick={onClose} aria-label="Close menu" className="lg:hidden p-1.5 rounded-lg hover:bg-card-bg-hover text-text-secondary hover:text-text-primary cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} onClick={onClose} title={collapsed ? label : undefined}
              className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl transition-all duration-200 text-sm ${
                active ? 'bg-gold/10 !text-gold border-l-2 border-gold font-medium' : '!text-text-secondary hover:bg-card-bg hover:!text-text-primary'
              }`}>
              <Icon className="w-5 h-5 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-border-subtle space-y-1">
        <Link href="/profile" onClick={onClose} title={collapsed ? 'My Profile' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-card-bg ${pathname === '/profile' ? 'bg-gold/10' : ''}`}>
          <span className="w-8 h-8 rounded-full bg-gold flex items-center justify-center font-heading text-bg-primary font-bold text-sm shrink-0">
            {(user?.name || user?.username || 'A')[0].toUpperCase()}
          </span>
          {!collapsed && (
            <span className="text-left leading-tight min-w-0 flex-1">
              <span className="block text-sm font-semibold text-text-primary capitalize truncate">{user?.name || user?.username || 'Admin'}</span>
              <span className="block text-[10px] text-text-muted capitalize">{user?.role} · My profile</span>
            </span>
          )}
          {!collapsed && <UserCircle className="w-4 h-4 text-text-muted shrink-0" />}
        </Link>
        <ThemeToggle collapsed={collapsed} />
        <button onClick={handleLogout} className="w-full flex items-center gap-4 px-4 py-2.5 rounded-xl text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer text-sm">
          <LogOut className="w-5 h-5 shrink-0" />
          {!collapsed && <span className="font-semibold">Sign Out</span>}
        </button>
      </div>
      {!collapsed && <div className="pb-3 text-center text-[10px] text-text-faint">Better Vision. Better Life. {isAdmin ? '• Admin' : ''}</div>}
    </aside>
    </>
  );
}
