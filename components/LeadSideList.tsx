'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Filter, List, RefreshCw, Search, X } from 'lucide-react';
import { CRM_API, Lead, LeadFilters, errMsg } from '../lib/api';
import { useCrm } from '../lib/store/store';
import { FILTER_KEYS, QUICK_KEYS, loadLeadView, saveLeadView, activeCls, sortOptions } from '../lib/leadFilters';
import { Select, Spinner, StageBadge, cx } from './ui';

const PAGE = 30;
const COLLAPSE_KEY = 'crm.leadSideList.collapsed';

/** Ready-made views for the dropdown at the top of the list (like "Active customers" in Zoho). */
type View = { key: string; label: string; filters: LeadFilters };

const shortFollowUp = (at?: string | null) => {
  if (!at) return null;
  const d = new Date(at);
  const overdue = d.getTime() < Date.now();
  const today = d.toDateString() === new Date().toDateString();
  return {
    text: today ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    cls: overdue ? 'text-rose-500' : today ? 'text-amber-500' : 'text-text-muted',
  };
};

/**
 * The list beside an open lead: the same filtered leads as the Leads page, so the next lead is one click away.
 * Filters are shared with the Leads page (saved per user in this browser).
 */
export function LeadSideList({ currentId }: { currentId: string }) {
  const router = useRouter();
  const { settings, users, user, isManager } = useCrm();
  const userId = user?._id ? String(user._id) : '';

  // Start from the filters saved by the Leads page (this only renders in the browser, after sign-in)
  const [initial] = useState(() => (typeof window !== 'undefined' && userId ? loadLeadView(userId) : { filters: { sort: 'newest' } as LeadFilters, limit: undefined }));
  const [filters, setFilters] = useState<LeadFilters>(initial.filters);
  const [searchInput, setSearchInput] = useState(initial.filters.search || '');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && localStorage.getItem(COLLAPSE_KEY) === '1');
  const limitRef = useRef<number | undefined>(initial.limit);
  const listRef = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef('');
  const requestKey = JSON.stringify([filters, page, refresh]);
  const loading = loadedKey !== requestKey;

  const apply = useCallback((next: LeadFilters) => {
    setFilters(next); setPage(1);
    if (userId) saveLeadView(userId, { filters: next, limit: limitRef.current });
  }, [userId]);
  const setFilter = (k: keyof LeadFilters, v: string) => apply({ ...filters, [k]: v || undefined });

  // Search applies after a short pause in typing
  useEffect(() => {
    if ((filters.search || '') === searchInput) return;
    const t = setTimeout(() => apply({ ...filters, search: searchInput || undefined }), 350);
    return () => clearTimeout(t);
  }, [searchInput, filters, apply]);

  useEffect(() => {
    let cancelled = false;
    CRM_API.getLeads({ ...filters, page, limit: PAGE })
      .then((d) => { if (cancelled) return; setLeads((prev) => (page === 1 ? d.leads : [...prev, ...d.leads])); setTotal(d.pagination.totalLeads); })
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => { if (!cancelled) setLoadedKey(requestKey); });
    return () => { cancelled = true; };
  }, [filters, page, requestKey]);

  // Bring the open lead into view once the list has it
  useEffect(() => {
    if (scrolledTo.current === currentId) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-lead="${currentId}"]`);
    if (el) { el.scrollIntoView({ block: 'nearest' }); scrolledTo.current = currentId; }
  }, [leads, currentId]);

  // A stage or owner changed on the open lead: refresh the row
  useEffect(() => {
    const onUpdate = (e: Event) => {
      const u = (e as CustomEvent<Lead>).detail;
      if (u?._id) setLeads((ls) => ls.map((l) => (l._id === u._id ? { ...l, ...u } : l)));
    };
    window.addEventListener('crm:lead-updated', onUpdate);
    return () => window.removeEventListener('crm:lead-updated', onUpdate);
  }, []);

  const toggleCollapsed = () => { const c = !collapsed; setCollapsed(c); localStorage.setItem(COLLAPSE_KEY, c ? '1' : '0'); };

  const f = filters;
  const stageNames = (settings?.stages || []).map((s) => s.name);
  const views: View[] = [
    { key: 'all', label: 'All leads', filters: {} },
    ...(isManager ? [{ key: 'unassigned', label: 'Unassigned', filters: { assignee: 'unassigned' } }, { key: 'me', label: 'My leads', filters: { assignee: 'me' } }] : []),
    { key: 'today', label: 'Follow-up due today', filters: { followUp: 'today' } },
    { key: 'overdue', label: 'Follow-up overdue', filters: { followUp: 'overdue' } },
    { key: 'untouched', label: 'Never contacted', filters: { untouched: 'true' } },
    ...stageNames.map((n) => ({ key: `stage:${n}`, label: n, filters: { status: n } })),
  ];
  // Which view matches the filters now (ignoring sort); otherwise "Filtered leads"
  const setKeys = FILTER_KEYS.filter((k) => k !== 'sort' && f[k]);
  const current = views.find((v) => {
    const vk = Object.keys(v.filters) as (keyof LeadFilters)[];
    return vk.length === setKeys.length && vk.every((k) => f[k] === v.filters[k]);
  });
  const title = current?.label || 'Filtered leads';
  const moreCount = FILTER_KEYS.filter((k) => !QUICK_KEYS.includes(k) && f[k] && !(current && k in current.filters)).length;
  const anyFilter = setKeys.length > 0 || (f.sort || 'newest') !== 'newest';
  const userOpts = users.map((u) => ({ value: u._id, label: u.name || u.username }));

  // The same list is shown beside the lead (large screens) or in a slide-out drawer (phones and tablets)
  const renderPanel = (drawer: boolean) => (
    <>
      {/* Header: view picker + tools */}
      <div className="px-3 pt-3 pb-2 border-b border-border-subtle space-y-2.5">
        <div className="flex items-center gap-1">
          <div className="relative flex-1 min-w-0">
            <button type="button" onClick={() => setViewOpen(!viewOpen)} aria-expanded={viewOpen}
              className="flex items-center gap-1 max-w-full text-[15px] font-semibold text-text-primary hover:text-gold cursor-pointer">
              <span className="truncate">{title}</span><ChevronDown className="w-4 h-4 text-gold shrink-0" />
            </button>
            {viewOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setViewOpen(false)} />
                <ul className="absolute left-0 top-full mt-1.5 z-40 w-60 max-h-80 overflow-auto rounded-xl border border-border-subtle bg-bg-secondary shadow-xl py-1 text-sm">
                  {views.map((v, i) => (
                    <li key={v.key}>
                      {i > 0 && v.key.startsWith('stage:') && !views[i - 1].key.startsWith('stage:') && <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide text-text-faint">Stage</div>}
                      <button type="button" onClick={() => { apply({ sort: f.sort, ...v.filters }); setSearchInput(''); setViewOpen(false); }}
                        className={cx('w-full text-left px-3 py-1.5 hover:bg-card-bg-hover cursor-pointer', current?.key === v.key ? 'text-gold font-medium' : 'text-text-secondary')}>
                        {v.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <button type="button" onClick={() => setShowFilters(!showFilters)} title="Filters" aria-label="Filters" aria-pressed={showFilters}
            className={cx('p-1.5 rounded-lg cursor-pointer border', showFilters || anyFilter ? 'border-gold/50 bg-gold/10 text-gold' : 'border-transparent text-text-muted hover:text-text-primary hover:bg-card-bg-hover')}>
            <Filter className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => { setPage(1); setRefresh((r) => r + 1); }} title="Refresh" aria-label="Refresh" className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-card-bg-hover cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button type="button" onClick={drawer ? () => setDrawerOpen(false) : toggleCollapsed} title={drawer ? 'Close' : 'Hide lead list'} aria-label={drawer ? 'Close lead list' : 'Hide lead list'}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-card-bg-hover cursor-pointer">
            {drawer ? <X className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          </button>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-text-muted" />
          <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name, phone, lead ID"
            className={cx('w-full pl-8 pr-2 py-1.5 rounded-lg bg-bg-primary/50 border border-border-subtle text-xs text-text-primary placeholder:text-text-faint focus:outline-none focus:border-gold', activeCls(f.search))} />
        </div>
        {showFilters && (
          <div className="grid grid-cols-2 gap-2">
            <Select className={cx('py-1.5 text-xs', activeCls(f.status))} value={f.status || ''} onChange={(e) => setFilter('status', e.target.value)} placeholder="All stages" options={stageNames} aria-label="Stage" />
            {isManager
              ? <Select className={cx('py-1.5 text-xs', activeCls(f.assignee))} value={f.assignee === 'me' ? userId : f.assignee || ''} onChange={(e) => setFilter('assignee', e.target.value)} placeholder="Agents" aria-label="Agent"
                  options={[{ value: 'unassigned', label: 'Unassigned' }, ...userOpts]} />
              : <span />}
            <Select className={cx('py-1.5 text-xs', activeCls(f.source))} value={f.source || ''} onChange={(e) => setFilter('source', e.target.value)} placeholder="All sources" options={settings?.sources || []} aria-label="Lead source" />
            <Select className={cx('py-1.5 text-xs', activeCls((f.sort || 'newest') !== 'newest'))} value={f.sort || 'newest'} onChange={(e) => setFilter('sort', e.target.value)} options={sortOptions(isManager)} aria-label="Sort" />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
          <span>{total} lead{total === 1 ? '' : 's'}{moreCount ? ` · ${moreCount} more filter${moreCount > 1 ? 's' : ''} from Leads page` : ''}</span>
          {anyFilter && (
            <button type="button" onClick={() => { apply({ sort: 'newest' }); setSearchInput(''); }} className="inline-flex items-center gap-0.5 text-rose-500 hover:text-rose-600 cursor-pointer">
              <X className="w-3 h-3" />Clear
            </button>
          )}
        </div>
      </div>

      {/* The list */}
      <div ref={drawer ? undefined : listRef} className="flex-1 overflow-y-auto overscroll-contain">
        {leads.length === 0 && !loading && <p className="p-6 text-center text-xs text-text-muted">No leads match these filters</p>}
        <ul className="divide-y divide-border-faint">
          {leads.map((l) => {
            const on = l._id === currentId;
            const fu = shortFollowUp(l.nextFollowUpAt);
            return (
              <li key={l._id} data-lead={l._id}>
                <Link href={`/leads/${l._id}`} prefetch={false} aria-current={on ? 'page' : undefined} onClick={() => setDrawerOpen(false)}
                  className={cx('block px-3 py-3 xl:py-2 border-l-[3px] transition-colors !no-underline',
                    on ? 'border-gold bg-gold/10' : 'border-transparent hover:bg-card-bg-hover')}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cx('text-sm truncate', on ? 'text-gold font-semibold' : 'text-text-primary font-medium')}>{l.name || 'Unnamed'}</span>
                    {fu && <span className={cx('text-[10px] whitespace-nowrap', fu.cls)} title="Next follow-up">{fu.text}</span>}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-text-muted truncate">{l.phone}{isManager ? ` · ${l.assignedTo || 'Unassigned'}` : l.city ? ` · ${l.city}` : ''}</span>
                    <StageBadge status={l.leadStatus} className="!text-[10px] !px-1.5 !py-0 shrink-0" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        {loading && <div className="py-4 flex justify-center"><Spinner size={6} /></div>}
        {!loading && leads.length < total && (
          <button type="button" onClick={() => setPage((p) => p + 1)} className="w-full py-3 text-xs text-gold hover:bg-card-bg-hover cursor-pointer">
            Load more ({leads.length} of {total})
          </button>
        )}
      </div>
      <button type="button" onClick={() => router.push('/leads')} className="border-t border-border-subtle py-2.5 xl:py-2 text-[11px] text-text-muted hover:text-gold cursor-pointer">
        Open full Leads page
      </button>
    </>
  );

  const idx = leads.findIndex((l) => l._id === currentId);
  const prev = idx > 0 ? leads[idx - 1] : null;
  const next = idx >= 0 && idx < leads.length - 1 ? leads[idx + 1] : null;
  const navBtn = 'p-2 rounded-xl border border-border-subtle text-text-secondary hover:text-gold hover:bg-card-bg-hover !no-underline';

  return (
    <>
      {/* Phones and tablets: a bar with the list button and previous / next lead */}
      <div className="xl:hidden flex items-center gap-2">
        <button type="button" onClick={() => setDrawerOpen(true)}
          className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 rounded-xl bg-card-bg border border-border-subtle text-sm text-text-primary hover:border-gold/50 cursor-pointer">
          <List className="w-4 h-4 text-gold shrink-0" />
          <span className="font-medium truncate">{title}</span>
          <span className="text-xs text-text-muted whitespace-nowrap">· {idx >= 0 ? `${idx + 1} of ${total}` : `${total} leads`}</span>
          <ChevronDown className="w-4 h-4 text-text-muted ml-auto shrink-0" />
        </button>
        {prev ? <Link href={`/leads/${prev._id}`} prefetch={false} className={navBtn} aria-label={`Previous lead: ${prev.name}`} title={prev.name}><ChevronLeft className="w-4 h-4" /></Link>
          : <span className={cx(navBtn, 'opacity-40')} aria-hidden><ChevronLeft className="w-4 h-4" /></span>}
        {next ? <Link href={`/leads/${next._id}`} prefetch={false} className={navBtn} aria-label={`Next lead: ${next.name}`} title={next.name}><ChevronRight className="w-4 h-4" /></Link>
          : <span className={cx(navBtn, 'opacity-40')} aria-hidden><ChevronRight className="w-4 h-4" /></span>}
      </div>

      {drawerOpen && (
        <div className="xl:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Lead list"
          onKeyDown={(e) => { if (e.key === 'Escape') setDrawerOpen(false); }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] animate-in fade-in duration-150" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[88vw] max-w-sm bg-card-bg border-r border-border-subtle shadow-2xl flex flex-col animate-in slide-in-from-left duration-200 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            {renderPanel(true)}
          </div>
        </div>
      )}

      {/* Large screens: beside the lead, or a thin rail when hidden */}
      {collapsed ? (
        <aside className="hidden xl:flex flex-col items-center gap-3 sticky top-20 h-[calc(100dvh-6rem)] w-11 shrink-0 bg-card-bg border border-border-subtle rounded-2xl py-3">
          <button type="button" onClick={toggleCollapsed} title="Show lead list" aria-label="Show lead list" className="p-1.5 rounded-lg text-text-muted hover:text-gold hover:bg-card-bg-hover cursor-pointer">
            <ChevronsRight className="w-4 h-4" />
          </button>
          <span className="[writing-mode:vertical-rl] rotate-180 text-[11px] text-text-muted tracking-wide">Leads · {total}</span>
        </aside>
      ) : (
        <aside className="hidden xl:flex flex-col sticky top-20 h-[calc(100dvh-6rem)] w-72 2xl:w-80 shrink-0 bg-card-bg border border-border-subtle rounded-2xl overflow-hidden">
          {renderPanel(false)}
        </aside>
      )}
    </>
  );
}
