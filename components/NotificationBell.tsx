'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, AlertTriangle, Clock, UserPlus, BellRing, Repeat } from 'lucide-react';
import { toast } from 'sonner';
import { CRM_API, Task, Lead, LiveEvent, EnquiryNotif, openLiveStream, formatDateTime, timeAgo } from '../lib/api';
import { useCrm } from '../lib/store/store';

type Notif = { overdue: Task[]; dueSoon: Task[]; newLeads: Lead[]; enquiries?: EnquiryNotif[]; counts: { overdue: number; dueSoon: number; dueToday: number; newLeads: number } };

const SEEN_KEY = 'crm_notif_seen_at';
const MAX_SHOWN = 5; // the bell panel lists only the latest few notifications
/** A lead given to me counts from when it was assigned; any other new lead (admins) from when it came in. */
const isMine = (l: Lead, me?: string) => !!me && String(l.assignedUser || '') === me;
const leadTime = (l: Lead, me?: string) => new Date(isMine(l, me) ? l.assignedAt || l.createdAt : l.createdAt).getTime();
/** "Repeat enquiry via Website: msg" → "Website: msg" */
const enquiryText = (m: string) => m.replace(/^Repeat enquiry via\s*/i, '');

/** Short two-tone chime for a new lead. Silently does nothing if the browser blocks audio. */
function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.frequency.value = freq; osc.type = 'sine';
      const t = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t + 0.16);
    });
    setTimeout(() => ctx.close(), 600);
  } catch { /* audio not allowed */ }
}

export default function NotificationBell() {
  const router = useRouter();
  const me = useCrm().user?._id;
  const [data, setData] = useState<Notif | null>(null);
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  // New-lead items assigned after this time count as unread; opening the bell marks them read.
  const [seenAt, setSeenAt] = useState<number>(() => (typeof window === 'undefined' ? 0 : Number(localStorage.getItem(SEEN_KEY) || 0)));
  const [highlightAfter, setHighlightAfter] = useState(0);
  const [desktopPerm, setDesktopPerm] = useState<string>(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'));
  const remindedRef = useRef<Set<string>>(new Set());
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await CRM_API.getNotifications();
      setData(d);
      // Pop a reminder once for each follow-up that falls due in the next hour.
      d.dueSoon.forEach((t) => {
        if (remindedRef.current.has(t._id)) return;
        remindedRef.current.add(t._id);
        toast.info(`Reminder: ${t.title}`, { description: `Due ${formatDateTime(t.dueAt)}`, duration: 10000 });
      });
    } catch {}
  }, []);

  // A lead was assigned to me, or (admins) any new lead came in: pop it, chime, refresh the bell and open lists.
  const onLive = useCallback((e: LiveEvent) => {
    if (e.event === 'ready') { setLive(true); return; }
    const d = e.data;
    if (e.event === 'lead_enquiry') {
      // A patient already in the CRM filled a form again.
      const title = `Repeat enquiry: ${d.name || 'Lead'}${d.enquiryCount ? ` (×${d.enquiryCount})` : ''}`;
      const desc = [d.leadCode, enquiryText(d.message || ''), d.assignedTo ? `→ ${d.assignedTo}` : 'Unassigned'].filter(Boolean).join(' · ');
      const href = d._id ? `/leads/${d._id}` : '/leads';
      toast.info(title, { description: desc, duration: 15000, action: { label: 'Open', onClick: () => router.push(href) } });
      chime();
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, { body: desc, tag: `enquiry-${d._id || ''}` });
        n.onclick = () => { window.focus(); router.push(href); n.close(); };
      }
      window.dispatchEvent(new Event('crm:lead-assigned'));
      load();
      return;
    }
    if (e.event !== 'lead_assigned' && e.event !== 'lead_created') return;
    const many = !!d.count && d.count > 1;
    const created = e.event === 'lead_created';
    const title = created
      ? (many ? `${d.count} new leads imported` : `New lead: ${d.name || 'Lead'}`)
      : (many ? `${d.count} new leads assigned to you` : `New lead assigned: ${d.name || 'Lead'}`);
    const desc = (created
      ? [d.leadCode, d.diseaseName || d.service, d.source, many ? (d.createdBy ? `by ${d.createdBy}` : '') : (d.assignedTo ? `→ ${d.assignedTo}` : 'Unassigned')]
      : [d.leadCode, d.diseaseName || d.service, d.source, d.assignedBy ? `by ${d.assignedBy}` : '']).filter(Boolean).join(' · ');
    const href = d._id ? `/leads/${d._id}` : '/leads';
    toast.success(title, { description: desc, duration: 15000, action: { label: 'Open', onClick: () => router.push(href) } });
    chime();
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(title, { body: desc, tag: d._id || 'lead-assigned' });
      n.onclick = () => { window.focus(); router.push(href); n.close(); };
    }
    window.dispatchEvent(new Event('crm:lead-assigned'));
    load();
  }, [load, router]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(load, 60000); // fallback if the live stream is down
    return () => { clearTimeout(first); clearInterval(id); };
  }, [load]);

  // Live stream with automatic reconnect.
  useEffect(() => {
    const ctrl = new AbortController();
    let stopped = false;
    (async () => {
      while (!stopped) {
        try { await openLiveStream(onLive, ctrl.signal); } catch { /* reconnect below */ }
        if (stopped) break;
        setLive(false);
        await new Promise((r) => setTimeout(r, 5000));
        if (!stopped) load(); // catch up on anything missed while disconnected
      }
    })();
    return () => { stopped = true; ctrl.abort(); };
  }, [onLive, load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const toggle = () => {
    if (!open) {
      load();
      // Highlight what was unread while the panel is open, then mark everything read.
      setHighlightAfter(seenAt);
      const now = Date.now();
      setSeenAt(now);
      localStorage.setItem(SEEN_KEY, String(now));
    }
    setOpen(!open);
  };

  const enableDesktop = async () => {
    try { setDesktopPerm(await Notification.requestPermission()); } catch {}
  };

  const enquiries = data?.enquiries || [];
  const unreadLeads = (data?.newLeads || []).filter((l) => leadTime(l, me) > seenAt).length
    + enquiries.filter((a) => new Date(a.createdAt).getTime() > seenAt).length;
  const total = (data?.counts.overdue || 0) + (data?.counts.dueSoon || 0) + unreadLeads;

  // Every notification in one list, newest first; the panel shows only the latest five.
  const items: { key: string; time: number; node: ReactNode }[] = [];
  if (data) {
    data.newLeads.forEach((l) => {
      const unread = leadTime(l, me) > highlightAfter;
      const mine = isMine(l, me);
      items.push({ key: `l${l._id}`, time: leadTime(l, me), node: (
        <Link key={`l${l._id}`} href={`/leads/${l._id}`} onClick={() => setOpen(false)} className={`flex gap-3 px-4 py-3 hover:bg-card-bg-hover ${unread ? 'bg-blue-500/5' : ''}`}>
          <UserPlus className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-text-primary truncate">{mine ? 'New lead assigned' : 'New lead'}: <b>{l.name}</b></div>
            <div className="text-[10px] text-text-muted truncate">
              {[l.diseaseName, l.source, mine ? (l.assignedBy ? `by ${l.assignedBy}` : '') : (l.assignedTo ? `→ ${l.assignedTo}` : 'Unassigned')].filter(Boolean).join(' · ')} · {timeAgo(mine ? l.assignedAt || l.createdAt : l.createdAt)}
            </div>
          </div>
          {unread && <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0 mt-1.5" aria-label="Unread" />}
        </Link>
      ) });
    });
    enquiries.forEach((a) => {
      const time = new Date(a.createdAt).getTime();
      const unread = time > highlightAfter;
      items.push({ key: `e${a._id}`, time, node: (
        <Link key={`e${a._id}`} href={`/leads/${a.lead._id}`} onClick={() => setOpen(false)} className={`flex gap-3 px-4 py-3 hover:bg-card-bg-hover ${unread ? 'bg-blue-500/5' : ''}`}>
          <Repeat className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-text-primary truncate">Repeat enquiry: <b>{a.lead.name}</b>{a.lead.enquiryCount ? ` (×${a.lead.enquiryCount})` : ''}</div>
            <div className="text-[10px] text-text-muted truncate">
              {[enquiryText(a.message || ''), a.lead.assignedTo ? `→ ${a.lead.assignedTo}` : 'Unassigned'].filter(Boolean).join(' · ')} · {timeAgo(a.createdAt)}
            </div>
          </div>
          {unread && <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0 mt-1.5" aria-label="Unread" />}
        </Link>
      ) });
    });
    // A follow-up due within the hour is happening now, so it ranks as newest; an overdue one by its due time.
    [...data.overdue.map((t) => ({ t, kind: 'overdue' as const })), ...data.dueSoon.map((t) => ({ t, kind: 'soon' as const }))].forEach(({ t, kind }) => {
      items.push({ key: `t${t._id}`, time: kind === 'soon' ? Infinity : new Date(t.dueAt).getTime(), node: (
        <Link key={`t${t._id}`} href={t.lead ? `/leads/${t.lead._id}` : '/tasks'} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-card-bg-hover">
          {kind === 'overdue' ? <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" /> : <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
          <div className="min-w-0">
            <div className="text-xs text-text-primary truncate">{t.title}</div>
            <div className="text-[10px] text-text-muted">{kind === 'overdue' ? 'Overdue' : 'Due'} {timeAgo(t.dueAt)} · {t.type}</div>
          </div>
        </Link>
      ) });
    });
  }
  items.sort((a, b) => b.time - a.time);
  const latest = items.slice(0, MAX_SHOWN);
  const hidden = items.slice(MAX_SHOWN);
  // Older items beyond what was loaded (e.g. more overdue follow-ups) count too.
  const more = hidden.length + Math.max(0, (data?.counts.overdue || 0) - (data?.overdue.length || 0));
  const moreHref = hidden.some((i) => i.key.startsWith('t')) || (data?.counts.overdue || 0) > (data?.overdue.length || 0) ? '/tasks' : '/leads';

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} aria-label="Notifications" title={live ? 'Live notifications on' : 'Notifications'}
        className="relative p-2.5 rounded-xl border border-border-subtle hover:bg-card-bg-hover text-text-secondary hover:text-gold cursor-pointer">
        <Bell className="w-5 h-5" />
        {total > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{total > 99 ? '99+' : total}</span>
        )}
      </button>
      {open && data && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-96 bg-bg-secondary border border-border-subtle rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between">
            <span className="text-sm font-semibold text-text-primary flex items-center gap-2">
              Needs your attention
              <span className={`w-1.5 h-1.5 rounded-full ${live ? 'bg-emerald-400' : 'bg-text-faint'}`} title={live ? 'Live' : 'Reconnecting…'} />
            </span>
            <Link href="/tasks" onClick={() => setOpen(false)} className="text-xs">All tasks →</Link>
          </div>
          {desktopPerm === 'default' && (
            <button onClick={enableDesktop} className="w-full flex items-center gap-2 px-4 py-2 text-[11px] text-text-secondary bg-card-bg-hover/50 hover:text-gold border-b border-border-faint cursor-pointer">
              <BellRing className="w-3.5 h-3.5" />Turn on desktop alerts for new leads (when this tab is in the background)
            </button>
          )}
          <div className="max-h-[min(420px,70vh)] overflow-y-auto divide-y divide-border-faint">
            {latest.map((item) => item.node)}
            {more > 0 && (
              <Link href={moreHref} onClick={() => setOpen(false)} className="block px-4 py-2.5 text-[11px] text-text-muted hover:text-gold hover:bg-card-bg-hover">
                +{more} older {more === 1 ? 'notification' : 'notifications'} · {moreHref === '/tasks' ? 'All tasks' : 'All leads'} →
              </Link>
            )}
            {data.newLeads.length === 0 && enquiries.length === 0 && data.overdue.length === 0 && data.dueSoon.length === 0 && (
              <div className="px-4 py-10 text-center text-xs text-text-muted">You&apos;re all caught up 🎉</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
