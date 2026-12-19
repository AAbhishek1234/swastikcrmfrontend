'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Search, Upload, UserPlus, Download, ChevronLeft, ChevronRight, SlidersHorizontal, X, Users, RefreshCw, StickyNote, PhoneOff,
} from 'lucide-react';
import { CRM_API, Lead, LeadFilters, Pagination, errMsg, timeAgo, formatINR, formatDateTime } from '../../../lib/api';
import { useCrm } from '../../../lib/store/store';
import { Button, Select, Input, StageBadge, PriorityBadge, Tag, Loading, Empty, Modal, Field, cx } from '../../../components/ui';
import { LEAD_SEARCH_ID } from '../../../components/KeyboardShortcuts';
import { LeadFormModal, QuickContact, FollowUpLabel, useCallFlow, openWhatsAppChat } from '../../../components/LeadActions';
import { QuickRemark } from '../../../components/QuickRemark';

const FILTER_KEYS: (keyof LeadFilters)[] = [
  'status', 'source', 'assignee', 'priority', 'tag', 'followUp', 'dateFrom', 'dateTo', 'untouched', 'sort', 'search',
  'diseaseCategory', 'diseaseName', 'appointmentType', 'paymentMode', 'lostReason', 'city', 'hospital', 'doctor', 'referralAgent',
  'ageMin', 'ageMax', 'appointmentFrom', 'appointmentTo', 'surgeryFrom', 'surgeryTo', 'wonFrom', 'wonTo',
];

const shortDate = (d?: string | null) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Text filter that applies on Enter or when the field loses focus, so the list does not reload on every keystroke. */
function TextFilter({ value, onCommit, placeholder, type = 'text' }: { value?: string; onCommit: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <Input key={value || ''} type={type} defaultValue={value || ''} placeholder={placeholder}
      onBlur={(e) => { if (e.target.value.trim() !== (value || '')) onCommit(e.target.value.trim()); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

const readDelimited = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Failed to read file'));
  reader.onload = (ev) => {
    const buf = ev.target?.result as ArrayBuffer;
    const b = new Uint8Array(buf);
    // Meta Ads Manager exports are UTF-16 LE with a BOM
    const enc = b[0] === 0xFF && b[1] === 0xFE ? 'UTF-16LE' : b[0] === 0xFE && b[1] === 0xFF ? 'UTF-16BE' : 'UTF-8';
    resolve(new TextDecoder(enc).decode(buf));
  };
  reader.readAsArrayBuffer(file);
});

export default function LeadsPage() {
  const router = useRouter();
  const { settings, users, isManager, isAdmin, stageCategory } = useCrm();

  const [filters, setFilters] = useState<LeadFilters>({ sort: 'newest' });
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [bulk, setBulk] = useState<{ action: string; value: string } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Initial filters from the URL (links from dashboard / reports)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const f: LeadFilters = { sort: 'newest' };
    FILTER_KEYS.forEach((k) => { const v = p.get(k); if (v) (f as Record<string, string>)[k] = v; });
    setFilters(f);
    setSearchInput(f.search || '');
    if (Object.keys(f).length > 2) setShowFilters(true);
    setReady(true);
  }, []);

  // Debounced search
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      setFilters((f) => ((f.search || '') === searchInput ? f : { ...f, search: searchInput || undefined }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput, ready]);

  // Keep the URL in step with filters so views can be shared/bookmarked
  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams();
    FILTER_KEYS.forEach((k) => { const v = filters[k]; if (v && !(k === 'sort' && v === 'newest')) p.set(k, String(v)); });
    const q = p.toString();
    window.history.replaceState(null, '', q ? `/leads?${q}` : '/leads');
  }, [filters, ready]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    CRM_API.getLeads({ ...filters, page, limit })
      .then((d) => { if (!cancelled) { setLeads(d.leads); setPagination(d.pagination); } })
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [filters, page, limit, refresh, ready]);

  const reload = useCallback(() => setRefresh((r) => r + 1), []);
  // A lead was just assigned to me (live event from the notification bell): refresh the list.
  useEffect(() => {
    window.addEventListener('crm:lead-assigned', reload);
    return () => window.removeEventListener('crm:lead-assigned', reload);
  }, [reload]);
  const { startCall, callModal } = useCallFlow(reload);

  // Quick remark / follow-up saved from the hover box: update that row in place
  const mergeLead = (u: Lead) => setLeads((ls) => ls.map((x) => (x._id === u._id ? { ...x, ...u } : x)));
  const setFilter = (k: keyof LeadFilters, v: string) => { setFilters((f) => ({ ...f, [k]: v || undefined })); setPage(1); setSelected(new Set()); };
  const activeCount = FILTER_KEYS.filter((k) => k !== 'sort' && k !== 'search' && filters[k]).length;
  const clearFilters = () => { setFilters({ sort: filters.sort }); setSearchInput(''); setPage(1); };

  const allOnPage = leads.length > 0 && leads.every((l) => selected.has(l._id));
  const toggleAll = () => {
    const s = new Set(selected);
    if (allOnPage) leads.forEach((l) => s.delete(l._id)); else leads.forEach((l) => s.add(l._id));
    setSelected(s);
  };
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };

  const runBulk = async () => {
    if (!bulk) return;
    if (bulk.action !== 'delete' && bulk.action !== 'assign' && !bulk.value) return toast.error('Choose a value');
    setBulkBusy(true);
    try {
      const r = await CRM_API.bulk([...selected], bulk.action, bulk.value || null);
      toast.success(`Updated ${r.modified} lead(s)`);
      setBulk(null); setSelected(new Set()); reload();
    } catch (e) { toast.error(errMsg(e)); } finally { setBulkBusy(false); }
  };

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    const id = toast.loading(`Importing "${file.name}"...`);
    try {
      const content = await readDelimited(file);
      const r = await CRM_API.importLeadsFromCSV(content);
      toast.success(`Import complete — ${r.inserted} new, ${r.skipped} duplicate${r.failed ? `, ${r.failed} failed` : ''}`, { id, duration: 7000 });
      reload();
    } catch (err) { toast.error(errMsg(err), { id }); } finally { setImporting(false); }
  };

  const onExport = async () => {
    const id = toast.loading('Preparing export...');
    try { await CRM_API.exportLeads(filters); toast.success('Export downloaded', { id }); } catch (e) { toast.error(errMsg(e), { id }); }
  };

  const stageNames = (settings?.stages || []).map((s) => s.name);
  const userOpts = users.map((u) => ({ value: u._id, label: u.name || u.username }));

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={onImport} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 basis-full sm:basis-auto min-w-0 sm:min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-text-muted" />
          <Input id={LEAD_SEARCH_ID} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name, phone, lead ID, disease, doctor, hospital..." className="pl-10 py-2.5" />
        </div>
        <Select className="flex-1 min-w-[9rem] sm:flex-none sm:w-44 py-2.5" value={filters.status || ''} onChange={(e) => setFilter('status', e.target.value)} placeholder="All stages" options={stageNames} />
        <Button onClick={() => setShowFilters(!showFilters)} className={activeCount ? 'border-gold text-gold' : ''}>
          <SlidersHorizontal className="w-4 h-4" />Filters{activeCount ? ` (${activeCount})` : ''}
        </Button>
        <Button onClick={reload} title="Refresh" aria-label="Refresh"><RefreshCw className="w-4 h-4" /></Button>
        {/* Import / export are for managers and admins only */}
        {isManager && (
          <>
            <Button onClick={() => fileRef.current?.click()} loading={importing} title="CSV with Name, Phone, Email, City, Source... or a Meta Lead Ads export"><Upload className="w-4 h-4" />Import</Button>
            <Button onClick={onExport}><Download className="w-4 h-4" />Export</Button>
          </>
        )}
        <Button variant="primary" onClick={() => setAddOpen(true)}><UserPlus className="w-4 h-4" />Add lead</Button>
      </div>

      {showFilters && (
        <div className="bg-card-bg border border-border-subtle rounded-2xl p-4 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3 items-end">
          <Field label="Disease category">
            <Select value={filters.diseaseCategory || ''} placeholder="All" options={(settings?.diseaseCatalog || []).map((g) => g.category)}
              onChange={(e) => { setFilter('diseaseCategory', e.target.value); setFilter('diseaseName', ''); }} />
          </Field>
          <Field label="Name of disease">
            <Select value={filters.diseaseName || ''} onChange={(e) => setFilter('diseaseName', e.target.value)} placeholder="All"
              options={(settings?.diseaseCatalog || []).filter((g) => !filters.diseaseCategory || g.category === filters.diseaseCategory).flatMap((g) => g.diseases)} />
          </Field>
          <Field label="Lead source"><Select value={filters.source || ''} onChange={(e) => setFilter('source', e.target.value)} placeholder="All" options={settings?.sources || []} /></Field>
          <Field label="Type of appointment"><Select value={filters.appointmentType || ''} onChange={(e) => setFilter('appointmentType', e.target.value)} placeholder="All" options={settings?.appointmentTypes || []} /></Field>
          {isManager && <Field label="Mode of payment"><Select value={filters.paymentMode || ''} onChange={(e) => setFilter('paymentMode', e.target.value)} placeholder="All" options={settings?.paymentModes || []} /></Field>}
          <Field label="Lost reason"><Select value={filters.lostReason || ''} onChange={(e) => setFilter('lostReason', e.target.value)} placeholder="All" options={settings?.lostReasons || []} /></Field>
          <Field label="City"><TextFilter value={filters.city} onCommit={(v) => setFilter('city', v)} placeholder="Any" /></Field>
          <Field label="Hospital"><TextFilter value={filters.hospital} onCommit={(v) => setFilter('hospital', v)} placeholder="Any" /></Field>
          <Field label="Doctor"><TextFilter value={filters.doctor} onCommit={(v) => setFilter('doctor', v)} placeholder="Any" /></Field>
          <Field label="Referral agent"><TextFilter value={filters.referralAgent} onCommit={(v) => setFilter('referralAgent', v)} placeholder="Any" /></Field>
          <Field label="Age from"><TextFilter type="number" value={filters.ageMin} onCommit={(v) => setFilter('ageMin', v)} placeholder="Min" /></Field>
          <Field label="Age to"><TextFilter type="number" value={filters.ageMax} onCommit={(v) => setFilter('ageMax', v)} placeholder="Max" /></Field>
          <Field label="Appointment from"><Input type="date" value={filters.appointmentFrom || ''} onChange={(e) => setFilter('appointmentFrom', e.target.value)} /></Field>
          <Field label="Appointment to"><Input type="date" value={filters.appointmentTo || ''} onChange={(e) => setFilter('appointmentTo', e.target.value)} /></Field>
          <Field label="Surgery from"><Input type="date" value={filters.surgeryFrom || ''} onChange={(e) => setFilter('surgeryFrom', e.target.value)} /></Field>
          <Field label="Surgery to"><Input type="date" value={filters.surgeryTo || ''} onChange={(e) => setFilter('surgeryTo', e.target.value)} /></Field>
          <Field label="Won from"><Input type="date" value={filters.wonFrom || ''} onChange={(e) => setFilter('wonFrom', e.target.value)} /></Field>
          <Field label="Won to"><Input type="date" value={filters.wonTo || ''} onChange={(e) => setFilter('wonTo', e.target.value)} /></Field>
          {isManager && (
            <Field label="Owner">
              <Select value={filters.assignee || ''} onChange={(e) => setFilter('assignee', e.target.value)} placeholder="Everyone"
                options={[{ value: 'me', label: 'Me' }, { value: 'unassigned', label: 'Unassigned' }, ...userOpts]} />
            </Field>
          )}
          <Field label="Priority"><Select value={filters.priority || ''} onChange={(e) => setFilter('priority', e.target.value)} placeholder="All" options={['Hot', 'High', 'Medium', 'Low']} /></Field>
          <Field label="Follow-up">
            <Select value={filters.followUp || ''} onChange={(e) => setFilter('followUp', e.target.value)} placeholder="Any"
              options={[{ value: 'overdue', label: 'Overdue' }, { value: 'today', label: 'Due today' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'none', label: 'Not scheduled' }]} />
          </Field>
          <Field label="Tag"><Select value={filters.tag || ''} onChange={(e) => setFilter('tag', e.target.value)} placeholder="Any" options={settings?.tags || []} /></Field>
          <Field label="Lead date from"><Input type="date" value={filters.dateFrom || ''} onChange={(e) => setFilter('dateFrom', e.target.value)} /></Field>
          <Field label="Lead date to"><Input type="date" value={filters.dateTo || ''} onChange={(e) => setFilter('dateTo', e.target.value)} /></Field>
          <Field label="Sort">
            <Select value={filters.sort || 'newest'} onChange={(e) => setFilter('sort', e.target.value)}
              options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'updated', label: 'Recently updated' }, { value: 'followup', label: 'Follow-up date' }, { value: 'appointment', label: 'Appointment date' }, { value: 'surgery', label: 'Surgery date' }, ...(isManager ? [{ value: 'value', label: 'Estimated value' }] : []), { value: 'name', label: 'Name A–Z' }]} />
          </Field>
          {/* Bottom row: "never contacted" switch on the left, Clear all (red) on the right */}
          <div className="col-span-full flex flex-wrap items-center justify-between gap-3 pt-3 mt-1 border-t border-border-faint">
            {(() => {
              const on = filters.untouched === 'true';
              return (
                <button type="button" role="switch" aria-checked={on} onClick={() => setFilter('untouched', on ? '' : 'true')}
                  className={cx('inline-flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                    on ? 'border-gold/50 bg-gold/10 text-gold' : 'border-border-subtle bg-bg-primary/40 text-text-secondary hover:text-text-primary hover:border-text-muted/40')}>
                  <span className={cx('relative h-4 w-7 shrink-0 rounded-full transition-colors', on ? 'bg-gold' : 'bg-border-subtle')}>
                    <span className={cx('absolute top-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-all', on ? 'left-3.5' : 'left-0.5')} />
                  </span>
                  <PhoneOff className="w-3.5 h-3.5" />
                  Only leads never contacted
                </button>
              );
            })()}
            {(activeCount > 0 || filters.search) && (
              <Button size="sm" variant="danger" onClick={clearFilters}
                className="font-semibold !text-rose-600 !border-rose-500/60 !bg-rose-500/10 hover:!bg-rose-600 hover:!text-white hover:!border-rose-600">
                <X className="w-3.5 h-3.5" />Clear all{activeCount > 0 ? ` (${activeCount})` : ''}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Bulk bar (admins only) */}
      {isManager && selected.size > 0 && (
        <div className="sticky top-20 lg:top-24 z-10 bg-bg-secondary border border-gold/40 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2 shadow-xl">
          <span className="text-sm text-gold font-semibold mr-2">{selected.size} selected</span>
          {isManager && <Button size="sm" onClick={() => setBulk({ action: 'assign', value: '' })}><Users className="w-3.5 h-3.5" />Assign</Button>}
          <Button size="sm" onClick={() => setBulk({ action: 'status', value: '' })}>Change stage</Button>
          <Button size="sm" onClick={() => setBulk({ action: 'addTag', value: '' })}>Add tag</Button>
          <Button size="sm" onClick={() => setBulk({ action: 'priority', value: '' })}>Priority</Button>
          {isAdmin && <Button size="sm" variant="danger" onClick={() => setBulk({ action: 'delete', value: '' })}>Delete</Button>}
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}

      {/* Table (tablet and up) / cards (phones) */}
      <div className="bg-card-bg border border-border-subtle rounded-2xl overflow-hidden">
        {/* Phone: card list */}
        <div className="md:hidden">
          {isManager && !loading && leads.length > 0 && (
            <label className="flex items-center gap-2 px-4 py-2.5 border-b border-border-subtle bg-bg-secondary/40 text-[11px] uppercase text-text-muted tracking-wider cursor-pointer">
              <input type="checkbox" className="accent-gold" checked={allOnPage} onChange={toggleAll} aria-label="Select all" />
              Select all on page
            </label>
          )}
          {loading ? (
            <Loading label="Loading leads..." />
          ) : leads.length === 0 ? (
            <Empty icon={<Users className="w-5 h-5" />} title="No leads match these filters" action={activeCount ? <Button size="sm" onClick={clearFilters}>Clear filters</Button> : undefined} />
          ) : (
            <ul className="divide-y divide-border-faint">
              {leads.map((l) => (
                <li key={l._id} onClick={() => router.push(`/leads/${l._id}`)}
                  className={`flex gap-3 px-4 py-3.5 active:bg-card-bg-hover cursor-pointer ${selected.has(l._id) ? 'bg-gold/5' : ''}`}>
                  {isManager && (
                    <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="accent-gold w-4 h-4" checked={selected.has(l._id)} onChange={() => toggle(l._id)} aria-label={`Select ${l.name}`} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-text-primary text-sm break-words">{l.name}</span>
                          <QuickRemark lead={l} onSaved={mergeLead} openOnHover={false}>
                            <button type="button" aria-label={`Remark / follow-up for ${l.name}`} className="p-1 -my-1 rounded-md text-gold hover:bg-gold/10 cursor-pointer">
                              <StickyNote className="w-3.5 h-3.5" />
                            </button>
                          </QuickRemark>
                          {l.priority !== 'Medium' && <PriorityBadge priority={l.priority} />}
                          {(l.enquiryCount || 1) > 1 && <span className="text-[10px] text-amber-400" title="Repeat enquiries">×{l.enquiryCount}</span>}
                        </div>
                        <div className="text-xs text-text-muted truncate">{l.phone}{l.city ? ` · ${l.city}` : ''}{l.age ? ` · ${l.age}y` : ''}</div>
                      </div>
                      <QuickContact lead={l} onCall={startCall} onWhatsApp={(l) => openWhatsAppChat(l, reload)} />
                    </div>
                    {(l.diseaseName || l.diseaseCategory || l.service || l.appointmentAt) && (
                      <div className="text-[11px] text-text-secondary">
                        {(l.diseaseName || l.diseaseCategory || l.service) && <span className="text-gold font-medium">{l.diseaseName || l.diseaseCategory || l.service}</span>}
                        {l.appointmentAt && <span className="text-text-muted"> · Appt {shortDate(l.appointmentAt)}</span>}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StageBadge status={l.leadStatus} />
                      {isManager && l.dealValue > 0 && <span className="text-[11px] text-text-muted">{formatINR(l.dealValue)}</span>}
                      <span className="text-[11px] text-text-muted truncate">{l.source}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
                      <FollowUpLabel at={l.nextFollowUpAt} />
                      <span>{l.lastContactedAt ? `Last contact: ${formatDateTime(l.lastContactedAt)}` : <span className="text-amber-400/80">Not contacted</span>}</span>
                      <span className="truncate">{l.assignedTo || 'Unassigned'}</span>
                    </div>
                    {l.tags?.length > 0 && <div className="flex flex-wrap gap-1">{l.tags.slice(0, 3).map((t) => <Tag key={t}>{t}</Tag>)}</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Tablet and desktop: table */}
        <div className="hidden md:block table-scroll">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-border-subtle bg-bg-secondary text-[11px] uppercase text-text-muted tracking-wider whitespace-nowrap">
                {/* Patient column stays pinned on the left while the rest scrolls */}
                <th className="py-3 pl-4 pr-3 font-semibold sticky left-0 z-[1] bg-bg-secondary shadow-[1px_0_0_var(--border-subtle)]">
                  <div className="flex items-center gap-3">
                    {isManager && <input type="checkbox" className="accent-gold" checked={allOnPage} onChange={toggleAll} aria-label="Select all" />}
                    Patient
                  </div>
                </th>
                <th className="py-3 px-2" aria-label="Call or WhatsApp" />
                <th className="py-3 px-3 font-semibold">Disease</th>
                <th className="py-3 px-3 font-semibold">Stage</th>
                <th className="py-3 px-3 font-semibold">Appointment</th>
                <th className="py-3 px-3 font-semibold">Source / Owner</th>
                <th className="py-3 px-3 font-semibold">Follow-up</th>
                <th className="py-3 px-3 font-semibold">Last contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {loading ? (
                <tr><td colSpan={8}><Loading label="Loading leads..." /></td></tr>
              ) : leads.length === 0 ? (
                <tr><td colSpan={8}><Empty icon={<Users className="w-5 h-5" />} title="No leads match these filters" action={activeCount ? <Button size="sm" onClick={clearFilters}>Clear filters</Button> : undefined} /></td></tr>
              ) : leads.map((l) => (
                <tr key={l._id} onClick={() => router.push(`/leads/${l._id}`)} className={`group hover:bg-card-bg-hover cursor-pointer ${selected.has(l._id) ? 'bg-gold/5' : ''}`}>
                  <td className="py-3 pl-4 pr-3 sticky left-0 z-[1] bg-bg-secondary group-hover:bg-bg-primary shadow-[1px_0_0_var(--border-subtle)] min-w-[220px] max-w-[260px]">
                    <div className="flex items-start gap-3">
                      {isManager && <input type="checkbox" className="accent-gold mt-1" checked={selected.has(l._id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(l._id)} aria-label={`Select ${l.name}`} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <QuickRemark lead={l} onSaved={mergeLead}>
                            <span className="font-medium text-text-primary break-words decoration-dotted underline-offset-4 hover:underline hover:decoration-gold">{l.name}</span>
                          </QuickRemark>
                          {l.priority !== 'Medium' && <PriorityBadge priority={l.priority} />}
                          {(l.enquiryCount || 1) > 1 && <span className="text-[10px] text-amber-400" title="Repeat enquiries">×{l.enquiryCount}</span>}
                        </div>
                        <div className="text-xs text-text-muted whitespace-nowrap">{l.phone}{l.city ? ` · ${l.city}` : ''}{l.age ? ` · ${l.age}y` : ''}</div>
                        <div className="text-[10px] text-text-faint whitespace-nowrap">
                          {l.leadCode && <span className="font-mono">{l.leadCode} · </span>}added {timeAgo(l.createdAt)}
                        </div>
                        {l.tags?.length > 0 && <div className="flex flex-wrap gap-1 mt-1">{l.tags.slice(0, 3).map((t) => <Tag key={t}>{t}</Tag>)}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2"><QuickContact lead={l} onCall={startCall} onWhatsApp={(l) => openWhatsAppChat(l, reload)} /></td>
                  <td className="py-3 px-3 max-w-[200px]">
                    {l.diseaseCategory || l.diseaseName || l.service ? (
                      <>
                        <div className="text-xs text-text-primary font-medium truncate" title={l.diseaseName || l.service}>{l.diseaseName || l.service || l.diseaseCategory}</div>
                        {l.diseaseCategory && (l.diseaseName || l.service) && <div className="text-[10px] text-text-muted">{l.diseaseCategory}</div>}
                      </>
                    ) : <span className="text-text-faint text-xs">—</span>}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <StageBadge status={l.leadStatus} />
                    {isManager && l.dealValue > 0 && <div className="text-[10px] text-text-muted mt-1">{formatINR(l.dealValue)}</div>}
                  </td>
                  <td className="py-3 px-3 text-xs whitespace-nowrap">
                    {l.appointmentAt ? <div className="text-text-secondary">{shortDate(l.appointmentAt)}</div> : <span className="text-text-faint">—</span>}
                    {l.surgeryAt && <div className="text-[10px] text-teal-500">Surgery {shortDate(l.surgeryAt)}</div>}
                  </td>
                  <td className="py-3 px-3 text-xs max-w-[170px]">
                    <div className="text-text-secondary truncate">{l.source}{l.campaignName ? <span className="text-text-muted"> · {l.campaignName}</span> : ''}</div>
                    <div className="truncate">{l.assignedTo ? <span className="text-text-muted">{l.assignedTo}</span> : <span className="text-text-faint">Unassigned</span>}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap"><FollowUpLabel at={l.nextFollowUpAt} /></td>
                  <td className="py-3 px-3 text-xs text-text-muted whitespace-nowrap">
                    {l.lastContactedAt ? (
                      <>
                        <div className="text-text-secondary">{formatDateTime(l.lastContactedAt)}</div>
                        <div className="text-[10px] text-text-faint">{timeAgo(l.lastContactedAt)}{(l.callCount || 0) > 0 ? ` · ${l.callCount} calls` : ''}</div>
                      </>
                    ) : (
                      <>
                        <span className="text-amber-500">Not contacted</span>
                        {(l.callCount || 0) > 0 && <div className="text-[10px] text-text-faint">{l.callCount} calls tried</div>}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {pagination && (
          <div className="px-4 sm:px-5 py-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3 bg-bg-secondary/20">
            <div className="text-xs text-text-muted flex flex-wrap items-center gap-2 sm:gap-3">
              <span><span className="text-text-primary font-semibold">{pagination.totalLeads}</span> leads · page {pagination.currentPage} of {pagination.totalPages}</span>
              <Select className="w-28 py-1 text-xs" value={String(limit)} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} options={['25', '50', '100', '200'].map((v) => ({ value: v, label: `${v} / page` }))} />
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="w-4 h-4" /></Button>
              <Button size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="w-4 h-4" /></Button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk action modal */}
      <Modal open={!!bulk} onClose={() => setBulk(null)} size="sm" title={`Bulk: ${bulk?.action === 'addTag' ? 'add tag' : bulk?.action}`} subtitle={`${selected.size} leads`}
        footer={<><Button onClick={() => setBulk(null)}>Cancel</Button><Button variant={bulk?.action === 'delete' ? 'danger' : 'primary'} loading={bulkBusy} onClick={runBulk}>Apply</Button></>}>
        {bulk?.action === 'assign' && <Field label="Assign to"><Select value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })} placeholder="Unassign" options={userOpts} /></Field>}
        {bulk?.action === 'status' && <Field label="New stage"><Select value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })} placeholder="Choose..." options={isManager ? stageNames : stageNames.filter((n) => stageCategory(n) !== 'won')} /></Field>}
        {bulk?.action === 'priority' && <Field label="Priority"><Select value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })} placeholder="Choose..." options={['Hot', 'High', 'Medium', 'Low']} /></Field>}
        {bulk?.action === 'addTag' && (
          <Field label="Tag" hint={settings?.tags.length ? `Existing: ${settings.tags.join(', ')}` : undefined}>
            <Input value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })} placeholder="e.g. LASIK" list="tag-list" />
            <datalist id="tag-list">{settings?.tags.map((t) => <option key={t} value={t} />)}</datalist>
          </Field>
        )}
        {bulk?.action === 'delete' && <p className="text-sm text-rose-400">This permanently deletes {selected.size} lead(s) with their calls, tasks and files.</p>}
      </Modal>

      <LeadFormModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={reload} />
      {callModal}
    </div>
  );
}
