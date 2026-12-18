'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { CalendarPlus, CalendarCheck, PhoneCall, PhoneOutgoing, PhoneIncoming, Clock, CalendarClock } from 'lucide-react';
import { CRM_API, Task, Activity, errMsg, formatDateTime, formatDuration, telUrl } from '../../../lib/api';
import { useCrm } from '../../../lib/store/store';
import { Button, Card, Loading, Empty, Select, Tabs, StatTile, Input, cx } from '../../../components/ui';
import { TaskModal } from '../../../components/LeadActions';
import { QuickRemark } from '../../../components/QuickRemark';
import TaskRow from '../../../components/TaskRow';

type Section = 'calls' | 'followups';
type View = 'today' | 'overdue' | 'upcoming' | 'completed';
type Range = 'today' | 'yesterday' | 'week' | 'date';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayLabel = (d: string) => new Date(d).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short' });
const timeOnly = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

const OUTCOME_TONE: Record<string, string> = {
  Connected: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
  'Call Back Later': 'bg-sky-500/10 text-sky-600 border-sky-500/30',
  'No Answer': 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  Busy: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  'Switched Off': 'bg-rose-500/10 text-rose-600 border-rose-500/30',
  'Not Reachable': 'bg-rose-500/10 text-rose-600 border-rose-500/30',
  'Wrong Number': 'bg-rose-500/10 text-rose-600 border-rose-500/30',
};

export default function TasksPage() {
  const { users, isManager } = useCrm();
  const [section, setSection] = useState<Section>('followups');
  // Managers see the whole team by default; follow-ups usually belong to the lead's owner, not the manager.
  const [user, setUser] = useState('');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'calls') setSection('calls');
  }, []);

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-wrap items-center gap-3">
        {/* Two parts of the day: calls already made, and who to call next */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-card-bg border border-border-subtle w-full sm:w-auto">
          {([
            { v: 'calls' as const, label: 'Calls done', Icon: PhoneCall },
            { v: 'followups' as const, label: 'Next follow-ups', Icon: CalendarClock },
          ]).map(({ v, label, Icon }) => (
            <button key={v} type="button" onClick={() => setSection(v)}
              className={cx('flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors',
                section === v ? 'bg-gold text-white shadow' : 'text-text-secondary hover:text-text-primary')}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>
        {isManager && (
          <Select className="flex-1 sm:flex-none sm:w-48 sm:ml-auto" value={user} onChange={(e) => setUser(e.target.value)} placeholder="Whole team"
            options={[{ value: 'me', label: 'Only me' }, ...users.map((u) => ({ value: u._id, label: u.name || u.username }))]} />
        )}
      </div>

      {section === 'calls' ? <CallsDone user={user} /> : <NextFollowUps user={user} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Calls done: which day, whom, result, remark, and the follow-up booked after it
// ─────────────────────────────────────────────────────────────────────────────

function CallsDone({ user }: { user: string }) {
  const { isManager, user: me } = useCrm();
  const [range, setRange] = useState<Range>('today');
  const [date, setDate] = useState(() => ymd(new Date()));
  const [outcome, setOutcome] = useState('');
  const [calls, setCalls] = useState<Activity[] | null>(null);
  const [stats, setStats] = useState({ total: 0, connected: 0, totalDuration: 0 });

  const load = useCallback(async () => {
    const today = new Date();
    const back = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - n); return ymd(d); };
    const [from, to] = range === 'today' ? [ymd(today), ymd(today)]
      : range === 'yesterday' ? [back(1), back(1)]
      : range === 'week' ? [back(6), ymd(today)]
      : [date, date];
    const who = isManager ? (user === 'me' ? me?._id : user) : undefined;
    try {
      const r = await CRM_API.listCalls({ dateFrom: from, dateTo: to, user: who || undefined, outcome: outcome || undefined, excludeInitiated: 'true', limit: 200 });
      setCalls(r.items); setStats(r.stats);
    } catch (e) { toast.error(errMsg(e)); }
  }, [range, date, user, outcome, isManager, me]);
  useEffect(() => { load(); }, [load]);

  const groups: Record<string, Activity[]> = {};
  (calls || []).forEach((c) => { (groups[dayLabel(c.occurredAt)] ||= []).push(c); });

  return (
    <div className="space-y-4">
      {/* Phones: one compact line; larger screens: tiles */}
      <div className="sm:hidden flex items-center justify-around bg-card-bg border border-border-subtle rounded-2xl py-3 text-center">
        <div><div className="text-lg font-semibold text-text-primary">{stats.total}</div><div className="text-[10px] uppercase text-text-muted">Calls</div></div>
        <div><div className="text-lg font-semibold text-emerald-600">{stats.connected}</div><div className="text-[10px] uppercase text-text-muted">Connected</div></div>
        <div><div className="text-lg font-semibold text-text-primary">{formatDuration(stats.totalDuration)}</div><div className="text-[10px] uppercase text-text-muted">Talk time</div></div>
      </div>
      <div className="hidden sm:grid grid-cols-3 gap-4">
        <StatTile label="Calls" value={stats.total} tone="blue" icon={<PhoneCall className="w-5 h-5" />} />
        <StatTile label="Connected" value={stats.connected} tone="green" icon={<PhoneOutgoing className="w-5 h-5" />} />
        <StatTile label="Talk time" value={formatDuration(stats.totalDuration)} tone="purple" icon={<Clock className="w-5 h-5" />} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-auto min-w-0">
          <Tabs<Range> phoneGrid value={range} onChange={setRange} tabs={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
            { value: 'week', label: 'Last 7 days' },
            { value: 'date', label: 'Pick date' },
          ]} />
        </div>
        {range === 'date' && <Input type="date" className="flex-1 sm:flex-none sm:w-44" value={date} max={ymd(new Date())} onChange={(e) => setDate(e.target.value)} />}
        <Select className="flex-1 sm:flex-none sm:w-44" value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="All results"
          options={['Connected', 'No Answer', 'Busy', 'Switched Off', 'Not Reachable', 'Call Back Later', 'Wrong Number']} />
      </div>

      {!calls ? <Loading /> : calls.length === 0 ? (
        <Card><Empty icon={<PhoneCall className="w-5 h-5" />} title="No calls logged for this day"
          hint="Calls appear here once their result is saved — from the call form, or the remark box on a patient's name in Leads." /></Card>
      ) : Object.entries(groups).map(([day, list]) => (
        <Card key={day} title={`${day} · ${list.length} call${list.length > 1 ? 's' : ''}`} bodyClassName="p-0">
          <div className="divide-y divide-border-faint">
            {list.map((c) => <CallRow key={c._id} call={c} onChanged={load} />)}
          </div>
        </Card>
      ))}
    </div>
  );
}

function CallRow({ call, onChanged }: { call: Activity; onChanged: () => void }) {
  const lead = typeof call.lead === 'object' ? call.lead : null;
  const DirIcon = call.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing;
  const next = lead?.nextFollowUpAt;

  return (
    <div className="px-4 sm:px-5 py-3 flex gap-3">
      <div className="w-16 shrink-0 text-xs text-text-muted pt-0.5">
        <div className="font-semibold text-text-primary whitespace-nowrap">{timeOnly(call.occurredAt)}</div>
        <DirIcon className="w-3.5 h-3.5 mt-1 text-text-faint" />
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {lead ? <Link href={`/leads/${lead._id}`} className="text-sm font-medium !text-text-primary hover:!text-gold">{lead.name}</Link> : <span className="text-sm text-text-muted">Deleted lead</span>}
          {lead && <a href={telUrl(lead.phone)} className="text-xs !text-text-muted">{lead.phone}</a>}
          {call.outcome && <span className={cx('px-1.5 py-0.5 rounded-md text-[10px] border font-medium', OUTCOME_TONE[call.outcome] || 'border-border-subtle text-text-muted')}>{call.outcome}</span>}
          {(call.duration || 0) > 0 && <span className="text-[11px] text-text-muted">{formatDuration(call.duration)}</span>}
          <span className="text-[11px] text-text-faint">by {call.userName}</span>
        </div>
        {(lead?.diseaseName || lead?.diseaseCategory) && <div className="text-[11px] text-gold">{lead.diseaseName || lead.diseaseCategory}</div>}
        {call.message ? <p className="text-xs text-text-secondary whitespace-pre-wrap break-words">“{call.message}”</p> : <p className="text-[11px] text-text-faint italic">No remark</p>}
        {lead && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {/* The patient's current next follow-up, so each call shows what happens next */}
            <span className={cx('inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border',
              next ? 'border-gold/30 bg-gold/5 text-gold' : 'border-dashed border-border-subtle text-text-muted')}>
              <CalendarClock className="w-3 h-3" />
              {next ? `Next follow-up: ${formatDateTime(next)}` : 'No next follow-up set'}
            </span>
            <QuickRemark lead={lead} onSaved={onChanged} openOnHover={false}>
              <button type="button" className="text-[11px] text-gold hover:underline cursor-pointer">{next ? 'Log call / change' : 'Set follow-up'}</button>
            </QuickRemark>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Next follow-ups: who to call and when
// ─────────────────────────────────────────────────────────────────────────────

function NextFollowUps({ user }: { user: string }) {
  const { isManager, settings } = useCrm();
  const [view, setView] = useState<View>('today');
  const [type, setType] = useState('');
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [counts, setCounts] = useState({ today: 0, overdue: 0, upcoming: 0 });
  const [modal, setModal] = useState<{ open: boolean; task?: Task | null }>({ open: false });

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('view');
    if (v && ['today', 'overdue', 'upcoming', 'completed'].includes(v)) setView(v as View);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await CRM_API.listTasks({ view, user: isManager ? user || undefined : undefined, type: type || undefined, limit: 300 });
      setTasks(r.tasks); setCounts(r.counts);
    } catch (e) { toast.error(errMsg(e)); }
  }, [view, user, type, isManager]);
  useEffect(() => { load(); }, [load]);

  // Group by day so the list reads as a calling plan
  const groups: Record<string, Task[]> = {};
  (tasks || []).forEach((t) => {
    const d = view === 'completed' && t.completedAt ? t.completedAt : t.dueAt;
    (groups[dayLabel(d)] ||= []).push(t);
  });

  return (
    <div className="space-y-4">
      <div className="hidden md:grid grid-cols-3 gap-4">
        <StatTile label="Due today" value={counts.today} tone="gold" icon={<CalendarCheck className="w-5 h-5" />} onClick={() => setView('today')} />
        <StatTile label="Overdue" value={counts.overdue} tone="rose" icon={<CalendarCheck className="w-5 h-5" />} onClick={() => setView('overdue')} />
        <StatTile label="Upcoming" value={counts.upcoming} tone="blue" icon={<CalendarCheck className="w-5 h-5" />} onClick={() => setView('upcoming')} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-auto min-w-0">
          <Tabs<View> phoneGrid value={view} onChange={setView} tabs={[
            { value: 'today', label: `Today (${counts.today})` },
            { value: 'overdue', label: `Overdue (${counts.overdue})` },
            { value: 'upcoming', label: `Upcoming (${counts.upcoming})` },
            { value: 'completed', label: 'Completed' },
          ]} />
        </div>
        <Select className="flex-1 sm:flex-none sm:w-40" value={type} onChange={(e) => setType(e.target.value)} placeholder="All types" options={settings?.meta.taskTypes || []} />
        <Button variant="primary" className="w-full sm:w-auto sm:ml-auto" onClick={() => setModal({ open: true })}><CalendarPlus className="w-4 h-4" />New task</Button>
      </div>

      {!tasks ? <Loading /> : tasks.length === 0 ? (
        <Card><Empty icon={<CalendarCheck className="w-5 h-5" />} title={view === 'overdue' ? 'No overdue follow-ups 🎉' : 'Nothing here'}
          hint={view === 'upcoming' ? 'Upcoming shows follow-ups from tomorrow onwards; later today is under Today.' : undefined} /></Card>
      ) : Object.entries(groups).map(([day, list]) => (
        <Card key={day} title={`${day} · ${list.length}`} bodyClassName="p-0">
          <div className="divide-y divide-border-faint">
            {list.map((t) => <TaskRow key={t._id} task={t} showLead onChanged={load} onEdit={() => setModal({ open: true, task: t })} />)}
          </div>
        </Card>
      ))}

      <TaskModal open={modal.open} task={modal.task} lead={null} onClose={() => setModal({ open: false })} onSaved={load} />
    </div>
  );
}
