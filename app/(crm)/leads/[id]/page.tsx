'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft, Phone, MessageCircle, Mail, MessageSquare, CalendarPlus, Pencil, Trash2, MapPin, Building2,
  PhoneIncoming, PhoneOutgoing, FileText, Upload, Download, Eye, StickyNote, Handshake, Footprints,
  UserCheck, Flag, Paperclip, ListChecks, History, Sparkles, X, Check, ClipboardEdit, Eye as EyeIcon, Hospital, Hash,
} from 'lucide-react';
import {
  CRM_API, Lead, Activity, Task, LeadFile, errMsg, formatDateTime, formatDuration, formatINR, timeAgo, fromLocalInput,
} from '../../../../lib/api';
import { useCrm } from '../../../../lib/store/store';
import {
  Button, Card, Loading, StageBadge, PriorityBadge, Tag, Tabs, Modal, Field, Select, Textarea, Input, Avatar, Empty, cx,
} from '../../../../components/ui';
import { CallLogModal, MessageModal, TaskModal, LeadFormModal, useCallFlow, FollowUpLabel } from '../../../../components/LeadActions';
import TaskRow from '../../../../components/TaskRow';

const ACTIVITY_META: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  call: { icon: Phone, color: 'text-emerald-400 bg-emerald-500/10', label: 'Call' },
  whatsapp: { icon: MessageCircle, color: 'text-green-400 bg-green-500/10', label: 'WhatsApp' },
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
  const { settings, users, isManager, stageCategory, canSetStage } = useCrm();

  const [lead, setLead] = useState<Lead | null>(null);
  const [error, setError] = useState('');
  const [timeline, setTimeline] = useState<Activity[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [files, setFiles] = useState<LeadFile[]>([]);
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

  const loadLead = useCallback(async () => {
    try { setLead(await CRM_API.getLeadById(id)); } catch (e) { setError(errMsg(e)); }
  }, [id]);
  const loadTimeline = useCallback(() => CRM_API.getTimeline(id).then(setTimeline).catch(() => {}), [id]);
  const loadTasks = useCallback(() => CRM_API.listTasks({ lead: id, limit: 100 }).then((r) => setTasks(r.tasks)).catch(() => {}), [id]);
  const loadFiles = useCallback(() => CRM_API.listFiles(id).then(setFiles).catch(() => {}), [id]);
  const refreshAll = useCallback(() => { loadLead(); loadTimeline(); loadTasks(); }, [loadLead, loadTimeline, loadTasks]);

  useEffect(() => { loadLead(); loadTimeline(); loadTasks(); loadFiles(); }, [loadLead, loadTimeline, loadTasks, loadFiles]);

  const { startCall, callModal } = useCallFlow(() => refreshAll());

  if (error) return (
    <Empty title={error} action={<Link href="/leads" className="text-sm">← Back to leads</Link>} />
  );
  if (!lead) return <Loading />;

  const stages = settings?.stages || [];
  const openStages = stages.filter((s) => s.category === 'open');
  const closedStages = stages.filter((s) => s.category !== 'open');
  const currentIdx = openStages.findIndex((s) => s.name === lead.leadStatus);
  const category = stageCategory(lead.leadStatus);

  const changeStage = async (status: string, comment: string, lostReason?: string) => {
    setBusy(true);
    try {
      const updated = await CRM_API.updateLeadStatus(lead._id, status, comment, lostReason);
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
  const editBtn = <button onClick={() => setEditOpen(true)} className="text-xs text-gold cursor-pointer">Edit</button>;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <input ref={fileRef} type="file" multiple className="hidden" onChange={onUpload} />

      {/* Header */}
      <div className="bg-card-bg border border-border-subtle rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-3 sm:gap-4">
          <Link href="/leads" aria-label="Back to leads" className="p-2 rounded-xl border border-border-subtle hover:bg-card-bg-hover !text-text-secondary"><ArrowLeft className="w-4 h-4" /></Link>
          <div className="hidden sm:block"><Avatar name={lead.name} size="lg" /></div>
          <div className="flex-1 min-w-0 sm:min-w-[220px]">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl text-text-primary font-semibold break-words">{lead.name}</h1>
              <StageBadge status={lead.leadStatus} />
              <PriorityBadge priority={lead.priority} />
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
              <a href={`tel:${lead.phone}`} className="flex items-center gap-1.5 !text-text-secondary hover:!text-gold"><Phone className="w-3.5 h-3.5" />{lead.phone}</a>
              {lead.email && <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 !text-text-secondary hover:!text-gold break-all"><Mail className="w-3.5 h-3.5" />{lead.email}</a>}
              {lead.city && <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{lead.city}</span>}
              {lead.hospitalName && <span className="flex items-center gap-1.5"><Hospital className="w-3.5 h-3.5" />{lead.hospitalName}</span>}
              {!lead.hospitalName && lead.company && <span className="flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" />{lead.company}</span>}
            </div>
            {lead.tags.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{lead.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>}
          </div>
          {/* Phones: a 4-column grid of icon-over-label buttons; larger screens: one wrapping row */}
          <div className="grid grid-cols-4 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap">
            <Button variant="success" className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px]" onClick={() => startCall(lead)}><Phone className="w-4 h-4" />Call</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px]" onClick={() => setMsg('whatsapp')}><MessageCircle className="w-4 h-4 text-green-400" />WhatsApp</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px]" onClick={() => setMsg('email')} disabled={!lead.email} title={lead.email ? '' : 'No email on this lead'}><Mail className="w-4 h-4 text-sky-400" />Email</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px]" onClick={() => setMsg('sms')}><MessageSquare className="w-4 h-4 text-indigo-400" />SMS</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px]" onClick={() => setTaskModal({ open: true })}><CalendarPlus className="w-4 h-4" />Follow-up</Button>
            <Button className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px]" onClick={() => setActivityOpen(true)}><ClipboardEdit className="w-4 h-4" /><span className="sm:hidden">Activity</span><span className="hidden sm:inline">Log activity</span></Button>
            <Button variant="ghost" className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] max-sm:border max-sm:border-border-subtle" onClick={() => setEditOpen(true)} aria-label="Edit lead"><Pencil className="w-4 h-4" /><span className="sm:hidden">Edit</span></Button>
            {isManager && <Button variant="ghost" onClick={deleteLead} aria-label="Delete lead" className="max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-[11px] max-sm:border max-sm:border-border-subtle hover:!text-rose-400"><Trash2 className="w-4 h-4" /><span className="sm:hidden">Delete</span></Button>}
          </div>
        </div>

        {/* Stage stepper */}
        <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-2">
          <div className="flex w-full sm:w-auto sm:flex-1 sm:min-w-[300px] gap-1 overflow-x-auto pb-3 [scrollbar-width:thin]">
            {openStages.map((s, i) => {
              const done = category !== 'open' ? category === 'won' : i <= currentIdx;
              return (
                <button key={s.name} disabled={s.name !== lead.leadStatus && !canSetStage(lead.leadStatus, s.name)}
                  onClick={() => s.name !== lead.leadStatus && setStageChange(s.name)}
                  title={canSetStage(lead.leadStatus, s.name) ? `Move to ${s.name}` : 'Only a manager can change the stage of a won lead'}
                  className={cx('flex-1 min-w-[72px] py-2 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer truncate disabled:cursor-not-allowed disabled:opacity-50',
                    s.name === lead.leadStatus ? 'text-bg-primary border-transparent' : done ? 'text-text-primary border-transparent' : 'text-text-muted border-border-subtle hover:text-text-primary')}
                  style={{ backgroundColor: s.name === lead.leadStatus ? s.color : done ? `${s.color}33` : undefined }}>
                  {s.name}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1">
            {closedStages.map((s) => (
              <button key={s.name} disabled={s.name !== lead.leadStatus && !canSetStage(lead.leadStatus, s.name)}
                onClick={() => s.name !== lead.leadStatus && setStageChange(s.name)}
                title={canSetStage(lead.leadStatus, s.name) ? `Move to ${s.name}` : s.category === 'won' ? 'Only a manager can confirm a sale' : 'Only a manager can change the stage of a won lead'}
                className={cx('py-2 px-3 text-[11px] font-medium rounded-lg border cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', s.name === lead.leadStatus ? 'text-bg-primary border-transparent' : 'text-text-secondary border-border-subtle hover:text-text-primary')}
                style={{ backgroundColor: s.name === lead.leadStatus ? s.color : undefined }}>
                {s.category === 'won' ? (canSetStage(lead.leadStatus, s.name) || s.name === lead.leadStatus ? '🏆 ' : '🔒 ') : ''}{s.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-5">
        {/* Main column */}
        <div className="xl:col-span-2 space-y-4">
          <Tabs<TabKey> value={tab} onChange={setTab} tabs={[
            { value: 'timeline', label: `Activity (${timeline.length})` },
            { value: 'notes', label: `Notes (${lead.notes.length})` },
            { value: 'tasks', label: `Follow-ups (${pending.length})` },
            { value: 'files', label: `Files (${files.length})` },
          ]} />

          {tab === 'timeline' && (
            <Card bodyClassName="p-0">
              <div className="px-3 sm:px-5 py-3 border-b border-border-subtle flex gap-1.5 overflow-x-auto sm:flex-wrap">
                {['', 'call', 'whatsapp', 'email', 'meeting', 'site_visit', 'note', 'status_change'].map((t) => (
                  <button key={t || 'all'} onClick={() => setTimelineFilter(t)}
                    className={cx('px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer whitespace-nowrap shrink-0', timelineFilter === t ? 'border-gold text-gold bg-gold/10' : 'border-border-subtle text-text-muted hover:text-text-primary')}>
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
              <NotesList lead={lead} onChange={(l) => { setLead(l); loadTimeline(); }} />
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
                    <div key={f._id} className="px-3 sm:px-5 py-3 flex items-center gap-2 sm:gap-3">
                      <div className="w-9 h-9 rounded-lg bg-bg-primary/60 hidden sm:flex items-center justify-center text-text-muted shrink-0"><FileText className="w-4 h-4" /></div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-text-primary truncate">{f.originalName}</div>
                        <div className="text-[11px] text-text-muted">{fmtSize(f.size)} · {f.uploadedByName} · {timeAgo(f.createdAt)}</div>
                      </div>
                      {/^(image\/|application\/pdf)/.test(f.mimeType) && (
                        <Button size="sm" variant="ghost" aria-label="Preview" onClick={() => CRM_API.downloadFile(lead._id, f, true).catch((e) => toast.error(errMsg(e)))}><Eye className="w-4 h-4" /></Button>
                      )}
                      <Button size="sm" variant="ghost" aria-label="Download" onClick={() => CRM_API.downloadFile(lead._id, f).catch((e) => toast.error(errMsg(e)))}><Download className="w-4 h-4" /></Button>
                      <Button size="sm" variant="ghost" aria-label="Delete" className="hover:!text-rose-400"
                        onClick={async () => { if (!confirm(`Delete ${f.originalName}?`)) return; try { await CRM_API.deleteFile(lead._id, f._id); loadFiles(); } catch (e) { toast.error(errMsg(e)); } }}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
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
              ['Date of surgery', lead.surgeryAt ? formatDateTime(lead.surgeryAt) : ''],
              ['Mode of payment', isManager ? lead.paymentMode : ''],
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
        <StageChangeModal lead={lead} to={stageChange} lost={stageCategory(stageChange) === 'lost'} lostReasons={settings?.lostReasons || []} busy={busy}
          onClose={() => setStageChange(null)} onConfirm={changeStage} />
      )}
    </div>
  );
}

function StageChangeModal({ lead, to, lost, lostReasons, busy, onClose, onConfirm }: {
  lead: Lead; to: string; lost: boolean; lostReasons: string[]; busy: boolean; onClose: () => void; onConfirm: (s: string, c: string, r?: string) => void;
}) {
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  return (
    <Modal open onClose={onClose} size="sm" title={`Move to ${to}`} subtitle={`${lead.name} · currently ${lead.leadStatus}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => onConfirm(to, comment, reason || undefined)}>Confirm</Button></>}>
      <div className="space-y-4">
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

function NotesList({ lead, onChange }: { lead: Lead; onChange: (l: Lead) => void }) {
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
            {editing !== n._id && (
              <span className="flex gap-3 shrink-0">
                <button aria-label="Edit note" onClick={() => { setEditing(n._id!); setText(n.message); }} className="hover:text-gold cursor-pointer"><Pencil className="w-3 h-3" /></button>
                <button aria-label="Delete note" onClick={async () => { try { onChange(await CRM_API.deleteLeadNote(lead._id, n._id!)); } catch (e) { toast.error(errMsg(e)); } }} className="hover:text-rose-400 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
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
