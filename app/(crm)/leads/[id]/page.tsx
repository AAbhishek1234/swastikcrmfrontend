'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft, Phone, Mail, MessageSquare, CalendarPlus, Pencil, Trash2, MapPin, Building2,
  PhoneIncoming, PhoneOutgoing, FileText, FileAudio, Play, Upload, Download, Eye, StickyNote, Handshake, Footprints,
  UserCheck, Flag, Paperclip, ListChecks, History, Sparkles, X, Check, ClipboardEdit, Eye as EyeIcon, Hospital, Hash, Trophy, Lock, Wallet,
} from 'lucide-react';
import {
  CRM_API, Lead, Activity, Task, LeadFile, errMsg, formatDateTime, formatDuration, formatINR, timeAgo, fromLocalInput, toDateInput, fromDateInput, formatSurgeryDate, SURGERY_DATE_STAGE, SURGERY_COST_STAGE, newSurgeryCost, costInput, telUrl,
} from '../../../../lib/api';
import { useCrm } from '../../../../lib/store/store';
import {
  Button, Card, Loading, StageBadge, PriorityBadge, Tag, Tabs, Modal, Field, Select, Textarea, Input, Avatar, Empty, cx, WhatsAppIcon, WHATSAPP_GREEN,
} from '../../../../components/ui';
import { CallLogModal, MessageModal, TaskModal, LeadFormModal, useCallFlow, FollowUpLabel, PaymentModePicker, SurgeryDateField, SurgeryCostField, costBlocks, openWhatsAppChat } from '../../../../components/LeadActions';
import { Attachments } from '../../../../components/Attachments';
import TaskRow from '../../../../components/TaskRow';

const ACTIVITY_META: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  call: { icon: Phone, color: 'text-emerald-400 bg-emerald-500/10', label: 'Call' },
  whatsapp: { icon: WhatsAppIcon, color: 'text-[#25D366] bg-[#25D366]/10', label: 'WhatsApp' },
  email: { icon: Mail, color: 'text-sky-400 bg-sky-500/10', label: 'Email' },
  sms: { icon: MessageSquare, color: 'text-indigo-400 bg-indigo-500/10', label: 'SMS' },
  meeting: { icon: Handshake, color: 'text-purple-400 bg-purple-500/10', label: 'Consultation' },
  site_visit: { icon: Footprints, color: 'text-cyan-400 bg-cyan-500/10', label: 'Clinic visit' },
  note: { icon: StickyNote, color: 'text-amber-400 bg-amber-500/10', label: 'Note' },
  status_change: { icon: Flag, color: 'text-gold bg-gold/10', label: 'Stage changed' },
  assignment: { icon: UserCheck, color: 'text-blue-400 bg-blue-500/10', label: 'Assignment' },
  file: { icon: Paperclip, color: 'text-zinc-400 bg-zinc-500/10', label: 'File' },
  task: { icon: ListChecks, color: 'text-pink-400 bg-pink-500/10', label: 'Task' },
  lead_created: { icon: Sparkles, color: 'text-gold bg-gold/10', label: 'Lead created' },
  enquiry: { icon: Sparkles, color: 'text-amber-400 bg-amber-500/10', label: 'Repeat enquiry' },
};

/** Label/value rows; empty values are skipped. */
function DetailList({ rows }: { rows: [string, React.ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!shown.length) return <p className="text-xs text-text-faint">Not filled yet</p>;
  return (
    <dl className="space-y-2.5 text-xs">
      {shown.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4">
          <dt className="text-text-muted capitalize shrink-0">{k}</dt>
          <dd className="text-text-primary text-right break-words min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const fmtSize = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

type TabKey = 'timeline' | 'notes' | 'tasks' | 'files';

export default function LeadProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { settings, users, user, isManager, stageCategory, canSetStage, canCloseFrom } = useCrm();
  // Notes are written under this name (same as the server's author name)
  const myName = user?.name || user?.username || '';

  const [lead, setLead] = useState<Lead | null>(null);
  // Keep the lead list on the left in step (stage, owner, follow-up shown there)
  useEffect(() => { if (lead) window.dispatchEvent(new CustomEvent('crm:lead-updated', { detail: lead })); }, [lead]);
  const [error, setError] = useState('');
  const [timeline, setTimeline] = useState<Activity[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [files, setFiles] = useState<LeadFile[]>([]);
  // Recording being played in the Files tab (a local URL of the downloaded audio)
  const [player, setPlayer] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => () => { if (player) URL.revokeObjectURL(player.url); }, [player]);
  const [tab, setTab] = useState<TabKey>('timeline');
  const [timelineFilter, setTimelineFilter] = useState('');

  const [msg, setMsg] = useState<'whatsapp' | 'email' | 'sms' | null>(null);
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task | null }>({ open: false });
  const [editOpen, setEditOpen] = useState(false);
  const [manualCall, setManualCall] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [stageChange, setStageChange] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const journeyRef = useRef<HTMLDivElement>(null);

  const loadLead = useCallback(async () => {
    try { setLead(await CRM_API.getLeadById(id)); } catch (e) { setError(errMsg(e)); }
  }, [id]);
  const loadTimeline = useCallback(() => CRM_API.getTimeline(id).then(setTimeline).catch(() => {}), [id]);
  const loadTasks = useCallback(() => CRM_API.listTasks({ lead: id, limit: 100 }).then((r) => setTasks(r.tasks)).catch(() => {}), [id]);
  const loadFiles = useCallback(() => CRM_API.listFiles(id).then(setFiles).catch(() => {}), [id]);
  const refreshAll = useCallback(() => { loadLead(); loadTimeline(); loadTasks(); }, [loadLead, loadTimeline, loadTasks]);

  useEffect(() => { loadLead(); loadTimeline(); loadTasks(); loadFiles(); }, [loadLead, loadTimeline, loadTasks, loadFiles]);

  const { startCall, callModal } = useCallFlow(() => refreshAll());

  // Phones: the journey track scrolls sideways; bring the current step into view
  const leadStatus = lead?.leadStatus;
  useEffect(() => {
    const box = journeyRef.current;
    const step = box?.querySelector<HTMLElement>('[aria-current="step"]')?.closest('li');
    if (!box || !step || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = step.offsetLeft - box.clientWidth / 2 + step.offsetWidth / 2;
  }, [leadStatus]);

  if (error) return (
    <Empty title={error} action={<Link href="/leads" className="text-sm">← Back to leads</Link>} />
  );
  if (!lead) return <Loading />;

  const stages = settings?.stages || [];
  const openStages = stages.filter((s) => s.category === 'open');
  // Closed Won / Closed Lost only show once the lead has reached "Interested"
  // A won lead is locked: only its own stage is shown
  const closedStages = stages.filter((s) => s.category !== 'open' && (s.name === lead.leadStatus
    || (stageCategory(lead.leadStatus) !== 'won' && canCloseFrom(lead.leadStatus, s.name))));
  const currentIdx = openStages.findIndex((s) => s.name === lead.leadStatus);
  const category = stageCategory(lead.leadStatus);

  const changeStage = async (status: string, comment: string, lostReason?: string, paymentMode?: string, surgeryAt?: string, surgeryCost?: number) => {
    setBusy(true);
    try {
      const updated = await CRM_API.updateLeadStatus(lead._id, status, comment, lostReason, paymentMode, surgeryAt, surgeryCost);
      setLead(updated); loadTimeline(); loadTasks();
      toast.success(`Moved to ${status}`);
      setStageChange(null);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const assign = async (userId: string) => {
    try {
      const updated = await CRM_API.assignLead(lead._id, userId || null);
      setLead(updated); loadTimeline();
      toast.success(updated.assignedTo ? `Assigned to ${updated.assignedTo}` : 'Unassigned');
    } catch (e) { toast.error(errMsg(e)); }
  };

  const addNote = async () => {
    if (!noteText.trim()) return;
    try {
      setLead(await CRM_API.addLeadNote(lead._id, noteText.trim()));
      setNoteText(''); loadTimeline();
      toast.success('Note added');
    } catch (e) { toast.error(errMsg(e)); }
  };

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (!list.length) return;
    const t = toast.loading(`Uploading ${list.length} file(s)...`);
    try {
      await CRM_API.uploadFiles(lead._id, list);
      toast.success('Uploaded', { id: t });
      loadFiles(); loadTimeline();
    } catch (err) { toast.error(errMsg(err), { id: t }); }
  };

  const deleteLead = async () => {
    if (!confirm(`Delete ${lead.name} permanently, with calls, tasks and files?`)) return;
    try { await CRM_API.deleteLead(lead._id); toast.success('Lead deleted'); router.push('/leads'); } catch (e) { toast.error(errMsg(e)); }
  };

  const pending = tasks.filter((t) => t.status === 'Pending');
  const visibleTimeline = timelineFilter ? timeline.filter((a) => a.type === timelineFilter) : timeline;
  const calls = timeline.filter((a) => a.type === 'call' && a.outcome !== 'Initiated');
  const lastCall = calls[0];
  // Only admins edit lead details; sales executives just call, remark and set follow-ups
  // Admins and agents can edit lead details; only admins can delete
  const editBtn = <button onClick={() => setEditOpen(true)} className="text-xs text-gold cursor-pointer">Edit</button>;

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <input ref={fileRef} type="file" multiple className="hidden" onChange={onUpload} />

      {/* Header */}
      <div className="bg-card-bg border border-border-subtle rounded-2xl p-4">
        <div className="flex flex-wrap items-start gap-3">
          <Link href="/leads" aria-label="Back to leads" className="p-2 rounded-xl border border-border-subtle hover:bg-card-bg-hover !text-text-secondary"><ArrowLeft className="w-4 h-4" /></Link>
          <div className="hidden sm:block"><Avatar name={lead.name} size="md" /></div>
          <div className="flex-1 min-w-0 sm:min-w-[220px]">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl text-text-primary font-semibold break-words leading-tight">{lead.name}</h1>
              <StageBadge status={lead.leadStatus} />
              <PriorityBadge priority={lead.priority} />
              {lead.paymentMode && (
                <span title="Mode of payment" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 text-[11px] font-medium">
                  <Wallet className="w-3 h-3" />{lead.paymentMode}
                </span>
              )}
              {lead.surgeryAt && (
                <span title="Date of surgery" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-teal-500/30 bg-teal-500/10 text-teal-600 text-[11px] font-medium">
                  <Hospital className="w-3 h-3" />Surgery {formatSurgeryDate(lead.surgeryAt)}
                </span>
              )}
              {(lead.enquiryCount || 1) > 1 && <span className="text-[11px] text-amber-400">{lead.enquiryCount} enquiries</span>}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-text-muted">
              {lead.leadCode && <span className="inline-flex items-center gap-1 font-mono"><Hash className="w-3 h-3" />{lead.leadCode}</span>}
              {(lead.age || lead.gender) && <span>{[lead.age ? `${lead.age} yrs` : '', lead.gender].filter(Boolean).join(' · ')}</span>}
              {(lead.diseaseCategory || lead.diseaseName || lead.service) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gold/10 text-gold font-medium">
                  <EyeIcon className="w-3 h-3" />
                  {[lead.diseaseCategory, lead.diseaseName].filter(Boolean).join(' · ') || lead.service}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs sm:text-sm text-text-secondary">
              <a href={telUrl(lead.phone)} className="flex items-center gap-1.5 !text-text-secondary hover:!text-gold"><Phone className="w-3.5 h-3.5" />{lead.phone}</a>
              {lead.email && <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 !text-text-secondary hover:!text-gold break-all"><Mail className="w-3.5 h-3.5" />{lead.email}</a>}
              {lead.city && <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{lead.city}</span>}
              {lead.hospitalName && <span className="flex items-center gap-1.5"><Hospital className="w-3.5 h-3.5" />{lead.hospitalName}</span>}
              {!lead.hospitalName && lead.company && <span className="flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" />{lead.company}</span>}
            </div>
            {lead.tags.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{lead.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>}
          </div>
          {/* Actions on their own row. Phones: a 4-column grid of icon-over-label buttons; larger screens: one compact row */}
          <div className="grid grid-cols-4 gap-2 sm:gap-1.5 w-full sm:flex sm:flex-wrap sm:items-center sm:pt-3 sm:border-t sm:border-border-faint">
            <Button variant="success" className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px]" onClick={() => startCall(lead)}><Phone className="w-4 h-4" />Call</Button>
            {/* WhatsApp opens the chat straight away; the small corner button sends a template instead */}
            <div className="relative flex">
              <Button className="w-full max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px] sm:pr-4" onClick={() => openWhatsAppChat(lead, loadTimeline)} title={`Open WhatsApp chat with ${lead.phone}`}><WhatsAppIcon className={WHATSAPP_GREEN} />WhatsApp</Button>
              <button type="button" onClick={() => setMsg('whatsapp')} title="Send a WhatsApp template" aria-label="Send a WhatsApp template"
                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full border border-border-subtle bg-card-bg shadow-sm flex items-center justify-center text-[#25D366] hover:border-[#25D366] hover:bg-[#25D366]/10 cursor-pointer">
                <FileText className="w-3 h-3" />
              </button>
            </div>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px]" onClick={() => setMsg('email')} disabled={!lead.email} title={lead.email ? '' : 'No email on this lead'}><Mail className="w-4 h-4 text-sky-400" />Email</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px]" onClick={() => setMsg('sms')}><MessageSquare className="w-4 h-4 text-indigo-400" />SMS</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px]" onClick={() => setTaskModal({ open: true })}><CalendarPlus className="w-4 h-4" />Follow-up</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px]" onClick={() => setActivityOpen(true)}><ClipboardEdit className="w-4 h-4" /><span className="@3xl:hidden">Activity</span><span className="hidden @3xl:inline">Log activity</span></Button>
            <Button variant="ghost" className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px] max-sm:border max-sm:border-border-subtle sm:!px-2" onClick={() => setEditOpen(true)} aria-label="Edit lead"><Pencil className="w-4 h-4" /><span className="sm:hidden">Edit</span></Button>
            {isManager && <Button variant="ghost" onClick={deleteLead} aria-label="Delete lead" className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] sm:px-2.5 sm:py-1.5 sm:gap-1.5 sm:text-[13px] max-sm:border max-sm:border-border-subtle sm:!px-2 hover:!text-rose-400"><Trash2 className="w-4 h-4" /><span className="sm:hidden">Delete</span></Button>}
          </div>
        </div>

        {/* Patient journey: open stages as a progress track, closing stages below */}
        <div className="mt-4 rounded-xl border border-border-subtle bg-bg-primary/40 p-3">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">Patient journey</span>
            <span className="text-[11px] font-medium text-text-muted">
              {category === 'open' && currentIdx >= 0 ? `Step ${currentIdx + 1} of ${openStages.length}` : category === 'won' ? 'Completed' : 'Closed'}
            </span>
          </div>
          <div ref={journeyRef} className="relative overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-1 px-1 pb-1 scroll-smooth">
            <ol className="flex min-w-max sm:min-w-0">
              {openStages.map((s, i) => {
                const isCurrent = s.name === lead.leadStatus;
                const done = category === 'won' || (category === 'open' && i < currentIdx);
                const reached = done || isCurrent;
                const allowed = canSetStage(lead.leadStatus, s.name);
                return (
                  <li key={s.name} className="relative flex-1 min-w-[88px] sm:min-w-0">
                    {/* line from the previous step to this one */}
                    {i > 0 && (
                      <span aria-hidden className="absolute top-4 -left-1/2 w-full h-[3px] -translate-y-1/2 rounded-full transition-colors"
                        style={{ background: reached ? s.color : 'var(--border-subtle)' }} />
                    )}
                    <button type="button" disabled={!isCurrent && !allowed}
                      onClick={() => !isCurrent && setStageChange(s.name)}
                      title={isCurrent ? `Current stage: ${s.name}` : allowed ? `Move to ${s.name}` : category === 'won' ? 'This lead is won: its stage is locked' : 'Not available from this stage'}
                      aria-current={isCurrent ? 'step' : undefined}
                      className="group relative z-[1] flex w-full flex-col items-center gap-1.5 px-1 cursor-pointer disabled:cursor-not-allowed">
                      <span className={cx('flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition-all duration-200',
                        reached ? 'text-white' : 'bg-card-bg border-border-subtle text-text-muted',
                        !isCurrent && allowed && 'group-hover:scale-110 group-hover:shadow-md')}
                        style={reached ? { background: s.color, borderColor: s.color, boxShadow: isCurrent ? `0 0 0 5px ${s.color}2e` : undefined } : undefined}>
                        {done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                      </span>
                      <span className={cx('text-[11px] leading-tight text-center transition-colors',
                        isCurrent ? 'font-semibold text-text-primary' : done ? 'text-text-secondary' : 'text-text-muted',
                        !isCurrent && allowed && 'group-hover:text-text-primary')}>
                        {s.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="mt-3 pt-3 border-t border-border-faint flex flex-wrap items-center gap-2">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-text-muted mr-1 basis-full sm:basis-auto">Close as</span>
            {closedStages.map((s) => {
              const isCurrent = s.name === lead.leadStatus;
              const allowed = canSetStage(lead.leadStatus, s.name);
              const won = s.category === 'won';
              return (
                <button key={s.name} type="button" disabled={!isCurrent && !allowed}
                  onClick={() => !isCurrent && setStageChange(s.name)}
                  title={isCurrent ? `Current stage: ${s.name}` : allowed ? `Move to ${s.name}` : won ? 'Only an admin can confirm a sale' : 'Not available from this stage'}
                  className={cx('inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                    isCurrent ? 'text-white border-transparent shadow-sm'
                      : won ? 'border-emerald-500/40 text-emerald-600 bg-emerald-500/5 hover:bg-emerald-500/10 hover:border-emerald-500/60'
                        : 'border-border-subtle text-text-secondary bg-card-bg hover:text-text-primary hover:border-text-muted/40')}
                  style={isCurrent ? { background: s.color } : undefined}>
                  {won
                    ? (allowed || isCurrent ? <Trophy className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />)
                    : <span className="h-2 w-2 rounded-full" style={{ background: isCurrent ? '#fff' : s.color }} />}
                  {s.name}
                  {isCurrent && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </button>
              );
            })}
            {category === 'won' && (
              <span className="inline-flex items-center gap-1 text-[11px] text-text-muted">
                <Lock className="h-3 w-3" />Locked — a won lead&apos;s stage cannot be changed
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Columns follow the width this page gets (it is narrower when the lead list is open beside it) */}
      <div className="grid grid-cols-1 @4xl:grid-cols-3 gap-4">
        {/* Main column */}
        <div className="@4xl:col-span-2 space-y-4 min-w-0">
          <Tabs<TabKey> phoneGrid value={tab} onChange={setTab} tabs={[
            { value: 'timeline', label: `Activity (${timeline.length})` },
            { value: 'notes', label: `Notes (${lead.notes.length})` },
            { value: 'tasks', label: `Follow-ups (${pending.length})` },
            { value: 'files', label: `Files (${files.length})` },
          ]} />

          {tab === 'timeline' && (
            <Card bodyClassName="p-0">
              {/* Type filter: wraps onto more lines instead of a sideways scrollbar */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-3 border-b border-border-subtle flex flex-wrap gap-2 sm:gap-1.5">
                {['', 'call', 'whatsapp', 'email', 'meeting', 'site_visit', 'note', 'status_change'].map((t) => (
                  <button key={t || 'all'} onClick={() => setTimelineFilter(t)}
                    className={cx('px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-full sm:rounded-lg text-[11px] border cursor-pointer whitespace-nowrap shrink-0 transition-colors', timelineFilter === t ? 'border-gold text-gold bg-gold/10' : 'border-border-subtle text-text-muted hover:text-text-primary')}>
                    {t ? ACTIVITY_META[t].label : 'All'}
                  </button>
                ))}
              </div>
              {visibleTimeline.length === 0 ? <Empty title="No activity yet" hint="Calls, messages, notes and stage changes appear here." /> : (
                <div className="p-4 sm:p-5 space-y-4">
                  {visibleTimeline.map((a) => {
                    const meta = ACTIVITY_META[a.type] || ACTIVITY_META.note;
                    const Icon = a.type === 'call' ? (a.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing) : meta.icon;
                    return (
                      <div key={a._id} className="flex gap-3">
                        <div className={cx('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', meta.color)}><Icon className="w-4 h-4" /></div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs">
                            <span className="font-semibold text-text-primary">{meta.label}</span>
                            {a.outcome && <span className={cx('px-1.5 py-0.5 rounded text-[10px] border', a.outcome === 'Connected' || a.outcome === 'Sent' ? 'border-emerald-500/30 text-emerald-400' : 'border-border-subtle text-text-muted')}>{a.outcome}</span>}
                            {a.type === 'call' && (a.duration || 0) > 0 && <span className="text-text-muted">{formatDuration(a.duration)}</span>}
                            <span className="text-text-muted">· {a.userName}</span>
                            <span className="text-text-faint basis-full sm:basis-auto sm:ml-auto text-[10px] sm:text-xs" title={new Date(a.occurredAt).toLocaleString()}>{formatDateTime(a.occurredAt)}</span>
                          </div>
                          {a.subject && <div className="text-xs text-text-secondary mt-1 font-medium">{a.subject}</div>}
                          {a.message && <p className="text-xs text-text-secondary mt-1 whitespace-pre-wrap break-words">{a.message}</p>}
                          {a.recordingUrl && <audio controls preload="none" src={a.recordingUrl} className="mt-2 h-8 w-full max-w-sm" />}
                          <div className="max-w-sm"><Attachments leadId={lead._id} files={a.files} /></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {tab === 'notes' && (
            <Card>
              <div className="flex flex-col sm:flex-row gap-2 mb-4">
                <Textarea rows={2} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add a note for the team..."
                  onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addNote(); }} />
                <Button variant="primary" className="self-end sm:self-auto" onClick={addNote} disabled={!noteText.trim()}>Add note</Button>
              </div>
              <NotesList lead={lead} canEdit={(n) => isManager || n.author === myName} canDelete={isManager} onChange={(l) => { setLead(l); loadTimeline(); }} />
            </Card>
          )}

          {tab === 'tasks' && (
            <Card bodyClassName="p-0" title="Follow-ups & tasks" action={<Button size="sm" variant="primary" onClick={() => setTaskModal({ open: true })}><CalendarPlus className="w-3.5 h-3.5" />New</Button>}>
              {tasks.length === 0 ? <Empty title="Nothing scheduled" /> : (
                <div className="divide-y divide-border-faint">
                  {tasks.map((t) => <TaskRow key={t._id} task={t} onChanged={refreshAll} onEdit={() => setTaskModal({ open: true, task: t })} />)}
                </div>
              )}
            </Card>
          )}

          {tab === 'files' && (
            <Card title="Documents" action={<Button size="sm" variant="primary" onClick={() => fileRef.current?.click()}><Upload className="w-3.5 h-3.5" />Upload</Button>} bodyClassName="p-0">
              {files.length === 0 ? (
                <Empty icon={<FileText className="w-5 h-5" />} title="No files yet" hint="Upload prescriptions, eye test reports, ID proofs, insurance papers, estimates (up to 15 MB each)." />
              ) : (
                <div className="divide-y divide-border-faint">
                  {files.map((f) => (
                    <div key={f._id} className="px-3 sm:px-5 py-3">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <div className="w-9 h-9 rounded-lg bg-bg-primary/60 hidden sm:flex items-center justify-center text-text-muted shrink-0">{isAudio(f) ? <FileAudio className="w-4 h-4 text-gold" /> : <FileText className="w-4 h-4" />}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-text-primary truncate">{f.originalName}</div>
                        <div className="text-[11px] text-text-muted">{f.category && f.category !== 'General' && <span className="text-gold">{f.category} · </span>}{fmtSize(f.size)} · {f.uploadedByName} · {timeAgo(f.createdAt)}</div>
                      </div>
                      {isAudio(f) && (
                        <Button size="sm" variant="ghost" aria-label="Play recording" title="Play recording"
                          onClick={async () => {
                            if (player?.id === f._id) { setPlayer(null); return; }
                            try { setPlayer({ id: f._id, url: await CRM_API.fileObjectUrl(lead._id, f._id) }); } catch (e) { toast.error(errMsg(e)); }
                          }}><Play className="w-4 h-4" /></Button>
                      )}
                      {/^(image\/|application\/pdf)/.test(f.mimeType) && (
                        <Button size="sm" variant="ghost" aria-label="Preview" onClick={() => CRM_API.downloadFile(lead._id, f, true).catch((e) => toast.error(errMsg(e)))}><Eye className="w-4 h-4" /></Button>
                      )}
                      <Button size="sm" variant="ghost" aria-label="Download" onClick={() => CRM_API.downloadFile(lead._id, f).catch((e) => toast.error(errMsg(e)))}><Download className="w-4 h-4" /></Button>
                      {isManager && (
                      <Button size="sm" variant="ghost" aria-label="Delete" className="hover:!text-rose-400"
                        onClick={async () => { if (!confirm(`Delete ${f.originalName}?`)) return; try { await CRM_API.deleteFile(lead._id, f._id); loadFiles(); } catch (e) { toast.error(errMsg(e)); } }}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                      )}
                    </div>
                    {player?.id === f._id && (
                      // Some phone formats (e.g. .amr) do not play in browsers; Download still works for them
                      <audio controls autoPlay src={player.url} className="mt-2 w-full h-9"
                        onError={() => toast.error('This recording format cannot play in the browser. Use Download.')} />
                    )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Side column */}
        <div className="space-y-4">
          <Card title="Ownership & follow-up">
            <div className="space-y-4 text-sm">
              <Field label="Lead owner">
                {isManager ? (
                  <Select value={(lead.assignedUser as string) || ''} onChange={(e) => assign(e.target.value)} placeholder="Unassigned"
                    options={users.map((u) => ({ value: u._id, label: u.name || u.username }))} />
                ) : <div className="text-text-primary">{lead.assignedTo || 'Unassigned'}</div>}
              </Field>
              <div className="flex items-center justify-between">
                <span className="text-xs text-text-muted">Next follow-up</span>
                <FollowUpLabel at={lead.nextFollowUpAt} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-text-muted">Last contacted</span>
                <span className="text-xs text-text-secondary text-right">
                  {lead.lastContactedAt ? <>{formatDateTime(lead.lastContactedAt)} <span className="text-text-faint">({timeAgo(lead.lastContactedAt)})</span></> : 'Never'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted shrink-0">Last call attempt</span>
                <span className="text-xs text-text-secondary text-right">
                  {lastCall ? <>{formatDateTime(lastCall.occurredAt)} <span className="text-text-faint">({lastCall.outcome || 'Call'})</span></> : 'Never'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-text-muted">Calls</span>
                <span className="text-xs text-text-secondary">{calls.length} ({calls.filter((c) => c.outcome === 'Connected' || (c.duration || 0) > 0).length} connected)</span>
              </div>
              <Button size="sm" className="w-full" onClick={() => setManualCall(true)}><Phone className="w-3.5 h-3.5" />Log a past call</Button>
            </div>
          </Card>

          <Card title="Last call info">
            {lastCall ? (
              <DetailList rows={[
                ['Caller name', lastCall.userName],
                ['Call feedback', lastCall.outcome],
                ['Call duration', (lastCall.duration || 0) > 0 ? formatDuration(lastCall.duration) : '—'],
                ['Called on', formatDateTime(lastCall.occurredAt)],
                ['Next follow-up', lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : '—'],
                ['Notes', lastCall.message],
              ]} />
            ) : <p className="text-xs text-text-faint">No calls yet</p>}
          </Card>

          <Card title="Disease & treatment" action={editBtn}>
            <DetailList rows={[
              ['Service asked', lead.service],
              ['Disease category', lead.diseaseCategory],
              ['Name of disease', lead.diseaseName],
              ['Type of appointment', lead.appointmentType],
              ['Date of appointment', lead.appointmentAt ? formatDateTime(lead.appointmentAt) : ''],
              ['Date of surgery', formatSurgeryDate(lead.surgeryAt)],
              ['Surgery cost', lead.surgeryCost !== null && lead.surgeryCost !== undefined ? formatINR(lead.surgeryCost) : ''],
              ['Mode of payment', lead.paymentMode],
              ['Insurance', isManager ? lead.insuranceProvider : ''],
              ['Estimated value', isManager && lead.dealValue ? formatINR(lead.dealValue) : ''],
            ]} />
          </Card>

          <Card title="Doctor details" action={editBtn}>
            <DetailList rows={[
              ['Name of hospital', lead.hospitalName],
              ['Name of doctor', lead.doctorName],
            ]} />
          </Card>

          <Card title="Patient details" action={editBtn}>
            <DetailList rows={[
              ['Lead ID', lead.leadCode],
              ['Age', lead.age ? `${lead.age} yrs` : ''],
              ['Gender', lead.gender],
              ['Alternate number', lead.alternatePhone],
              ['City / State', [lead.city, lead.state].filter(Boolean).join(', ')],
              ['Address', lead.address],
              ['Lead source', lead.source],
              ['Referral agent', lead.referralAgent],
              ['Campaign', lead.campaignName],
              ['Ad', lead.adName],
              ['Form', lead.formName],
              ['Company', lead.company],
              ['Lost reason', lead.lostReason],
              ['Won date', lead.wonAt ? formatDateTime(lead.wonAt) : ''],
              ...Object.entries(lead.customFields || {}).map(([k, v]) => [settings?.customFields.find((c) => c.key === k)?.label || k.replace(/_/g, ' '), v] as [string, string]),
              ['Lead creation', formatDateTime(lead.createdAt)],
              ['Meta lead ID', lead.metaLeadgenId],
            ]} />
          </Card>

          <Link href={`/leads/${lead._id}/history`} className="flex items-center justify-center gap-2 text-xs py-2"><History className="w-3.5 h-3.5" />Full audit history ({lead.history.length})</Link>
        </div>
      </div>

      {/* Modals */}
      {callModal}
      <CallLogModal open={manualCall} lead={lead} onClose={() => setManualCall(false)} onSaved={() => refreshAll()} />
      {msg && <MessageModal open lead={lead} channel={msg} onClose={() => setMsg(null)} onSent={loadTimeline} />}
      <TaskModal open={taskModal.open} task={taskModal.task} lead={lead} onClose={() => setTaskModal({ open: false })} onSaved={refreshAll} />
      <LeadFormModal open={editOpen} lead={lead} onClose={() => setEditOpen(false)} onSaved={(l) => { setLead(l); loadTimeline(); }} />
      <ActivityModal open={activityOpen} lead={lead} onClose={() => setActivityOpen(false)} onSaved={refreshAll} />
      {stageChange && (
        <StageChangeModal lead={lead} to={stageChange} lost={stageCategory(stageChange) === 'lost'} lostReasons={settings?.lostReasons || []}
          paymentModes={settings?.paymentModes || []} busy={busy}
          onClose={() => setStageChange(null)} onConfirm={changeStage} />
      )}
    </div>
  );
}

function StageChangeModal({ lead, to, lost, lostReasons, paymentModes, busy, onClose, onConfirm }: {
  lead: Lead; to: string; lost: boolean; lostReasons: string[]; paymentModes: string[]; busy: boolean; onClose: () => void;
  onConfirm: (s: string, c: string, r?: string, p?: string, surgeryAt?: string, surgeryCost?: number) => void;
}) {
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const [payment, setPayment] = useState(lead.paymentMode || '');
  // Mode of payment is asked only when the lead leaves "New" (not when closing it as lost)
  const askPayment = !lost && lead.leadStatus === 'New';
  const needsPayment = askPayment && !lead.paymentMode;
  // Moving to "OPD Schedule" asks for the date of surgery
  const [surgery, setSurgery] = useState(toDateInput(lead.surgeryAt));
  const askSurgery = to === SURGERY_DATE_STAGE;
  const needsSurgery = askSurgery && !lead.surgeryAt;
  // Moving to "IPD Done" asks for the surgery cost
  const [cost, setCost] = useState(costInput(lead.surgeryCost));
  const askCost = to === SURGERY_COST_STAGE;
  const needsCost = askCost && (lead.surgeryCost === null || lead.surgeryCost === undefined);
  const blocked = (needsPayment && !payment) || (needsSurgery && !surgery) || (askCost && costBlocks(cost, needsCost));
  const newSurgery = askSurgery && surgery && surgery !== toDateInput(lead.surgeryAt) ? fromDateInput(surgery) : undefined;
  return (
    <Modal open onClose={onClose} size="sm" title={`Move to ${to}`} subtitle={`${lead.name} · currently ${lead.leadStatus}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={blocked}
        onClick={() => onConfirm(to, comment, reason || undefined, askPayment && payment && payment !== lead.paymentMode ? payment : undefined, newSurgery, askCost ? newSurgeryCost(cost, lead.surgeryCost) : undefined)}>Confirm</Button></>}>
      <div className="space-y-4">
        {askPayment && <PaymentModePicker options={paymentModes} value={payment} onChange={setPayment} required={needsPayment} />}
        {askSurgery && <SurgeryDateField value={surgery} onChange={setSurgery} required={needsSurgery} />}
        {askCost && <SurgeryCostField value={cost} onChange={setCost} required={needsCost} />}
        {lost && <Field label="Lost reason"><Select value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Choose a reason" options={lostReasons} /></Field>}
        <Field label="Comment"><Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Why is the stage changing?" /></Field>
      </div>
    </Modal>
  );
}

function ActivityModal({ open, lead, onClose, onSaved }: { open: boolean; lead: Lead; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState('meeting');
  const [message, setMessage] = useState('');
  const [outcome, setOutcome] = useState('');
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setType('meeting'); setMessage(''); setOutcome(''); setWhen(''); } }, [open]);
  const save = async () => {
    setBusy(true);
    try {
      await CRM_API.logActivity(lead._id, { type, message, outcome, occurredAt: fromLocalInput(when) || undefined });
      toast.success('Activity logged'); onSaved(); onClose();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Log activity" subtitle={lead.name} icon={<ClipboardEdit className="w-4 h-4" />}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value)} options={[
            { value: 'meeting', label: 'Consultation' }, { value: 'site_visit', label: 'Clinic visit' }, { value: 'whatsapp', label: 'WhatsApp (received/sent)' },
            { value: 'email', label: 'Email (received/sent)' }, { value: 'sms', label: 'SMS' },
          ]} />
        </Field>
        <Field label="When"><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        <Field label="Outcome" className="sm:col-span-2"><Input value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="e.g. Eye test done, advised LASIK evaluation" /></Field>
        <Field label="Details" className="sm:col-span-2"><Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/** Call recordings and other audio files (some phones send them without an audio type). */
const isAudio = (f: LeadFile) => /^audio\//.test(f.mimeType) || /\.(mp3|m4a|wav|amr|aac|ogg|opus|3gp)$/i.test(f.originalName);

// Admins edit and delete any note; agents edit only their own notes and delete none
function NotesList({ lead, onChange, canEdit, canDelete }: {
  lead: Lead; onChange: (l: Lead) => void; canEdit: (n: Lead['notes'][number]) => boolean; canDelete: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const notes = [...lead.notes].reverse();
  if (!notes.length) return <p className="text-center py-6 text-xs text-text-faint">No notes yet.</p>;
  return (
    <div className="space-y-2">
      {notes.map((n) => (
        <div key={n._id} className="bg-bg-primary/30 border border-border-faint p-3 rounded-xl text-xs">
          <div className="flex justify-between items-start gap-2 text-[10px] text-text-muted mb-1">
            <span><span className="font-semibold text-gold">{n.author}</span> · {formatDateTime(n.createdAt)}{n.updatedAt && ' (edited)'}</span>
            {(canEdit(n) || canDelete) && editing !== n._id && (
              <span className="flex gap-3 shrink-0">
                {canEdit(n) && <button aria-label="Edit note" onClick={() => { setEditing(n._id!); setText(n.message); }} className="hover:text-gold cursor-pointer"><Pencil className="w-3 h-3" /></button>}
                {canDelete && <button aria-label="Delete note" onClick={async () => { try { onChange(await CRM_API.deleteLeadNote(lead._id, n._id!)); } catch (e) { toast.error(errMsg(e)); } }} className="hover:text-rose-400 cursor-pointer"><Trash2 className="w-3 h-3" /></button>}
              </span>
            )}
          </div>
          {editing === n._id ? (
            <div className="flex gap-1.5">
              <Input value={text} onChange={(e) => setText(e.target.value)} autoFocus className="text-xs py-1" />
              <Button size="sm" aria-label="Save" onClick={async () => { try { onChange(await CRM_API.updateLeadNote(lead._id, n._id!, text)); setEditing(null); } catch (e) { toast.error(errMsg(e)); } }}><Check className="w-3 h-3" /></Button>
              <Button size="sm" variant="ghost" aria-label="Cancel" onClick={() => setEditing(null)}><X className="w-3 h-3" /></Button>
            </div>
          ) : <p className="text-text-secondary whitespace-pre-wrap break-words">{n.message}</p>}
        </div>
      ))}
    </div>
  );
}
