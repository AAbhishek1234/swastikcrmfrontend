'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Users, UserPlus, Trophy, PhoneCall, AlertTriangle, CalendarClock, IndianRupee, PhoneOff, CheckCircle2, ArrowRight,
} from 'lucide-react';
import { CRM_API, Overview, Task, Lead, formatINR, formatDuration, formatDateTime, errMsg, timeAgo, pct } from '../../../lib/api';
import { useCrm } from '../../../lib/store/store';
import { Card, StatTile, Loading, StageBadge, Empty, Button, Avatar } from '../../../components/ui';
import { ColumnTrend, BarList, TargetMeter } from '../../../components/Charts';
import { useCallFlow, LeadFormModal } from '../../../components/LeadActions';

export default function DashboardPage() {
  const router = useRouter();
  const { user, isManager } = useCrm();
  const [data, setData] = useState<Overview | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [recent, setRecent] = useState<Lead[]>([]);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, t, r] = await Promise.all([
        CRM_API.getOverview(),
        CRM_API.listTasks({ view: 'pending', user: 'me', limit: 8 }),
        CRM_API.getLeads({ limit: 5, sort: 'newest' }),
      ]);
      setData(o); setTasks(t.tasks); setRecent(r.leads);
    } catch (e) { toast.error(errMsg(e)); }
  }, []);

  useEffect(() => { load(); }, [load]);
  // A new lead arrived (live alert from the bell): refresh the numbers and "Latest leads"
  useEffect(() => {
    window.addEventListener('crm:lead-assigned', load);
    return () => window.removeEventListener('crm:lead-assigned', load);
  }, [load]);
  const { startCall, callModal } = useCallFlow(() => load());

  if (!data) return <Loading />;
  const k = data.kpis;
  const stageTotal = data.stages.reduce((a, s) => a + s.count, 0);
  const sourceTotal = data.sources.reduce((a, s) => a + s.count, 0);
  // Open leads, the same set "Not contacted" is counted from
  const openTotal = data.stages.filter((s) => s.category === 'open').reduce((a, s) => a + s.count, 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl text-text-primary">Namaste, {user?.name || user?.username} 👋</h3>
          <p className="text-xs">{k.tasksToday} follow-ups today · {k.tasksOverdue} overdue · {k.untouched} leads not yet contacted</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => router.push('/tasks')}><CalendarClock className="w-4 h-4" />My follow-ups</Button>
          <Button variant="primary" onClick={() => setAddOpen(true)}><UserPlus className="w-4 h-4" />Add lead</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Leads (30 days)" value={k.totalLeads} sub={`${k.newToday} new today · ${k.allTimeLeads} all-time`} icon={<Users className="w-5 h-5" />} onClick={() => router.push('/leads')} />
        <StatTile label="Not contacted" value={k.untouched} sub={`${pct(k.untouched, openTotal)} of ${openTotal} open leads have no connected call yet`} tone="blue" icon={<PhoneOff className="w-5 h-5" />} onClick={() => router.push('/leads?untouched=true')} />
        <StatTile label="Overdue follow-ups" value={k.tasksOverdue} sub={<>
          {k.tasksPending != null && <span className="block">{pct(k.tasksOverdue, k.tasksPending)} of {k.tasksPending} pending follow-ups</span>}
          <span className="block">{k.followUpsMissed} leads ({pct(k.followUpsMissed, openTotal)} of open) past their follow-up date</span>
        </>} tone="rose" icon={<AlertTriangle className="w-5 h-5" />} onClick={() => router.push('/tasks?view=overdue')} />
        <StatTile label="Won (30 days)" value={k.won} sub={`${k.conversionRate}% conversion${isManager ? ` · ${formatINR(k.wonValue)}` : ''}`} tone="green" icon={<Trophy className="w-5 h-5" />} />
      </div>

      {/* Lead-volume trend is for managers and admins only; sales executives see just their calling */}
      <div className={`grid grid-cols-1 gap-6 ${isManager ? 'lg:grid-cols-3' : ''}`}>
        {isManager && (
          <Card title="Leads per day — last 30 days" className="lg:col-span-2">
            <ColumnTrend data={data.trend} valueKey="leads" label="leads" />
          </Card>
        )}
        <Card title="Today's calling">
          <div className="space-y-5">
            <TargetMeter value={k.callsToday} target={k.dailyCallTarget} label="Calls made today" />
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-bg-primary/40 rounded-xl p-3">
                <div className="text-xl font-semibold text-text-primary">{k.connectedToday}<span className="ml-1 text-xs font-normal text-text-muted">({pct(k.connectedToday, k.callsToday)})</span></div>
                <div className="text-[10px] text-text-muted uppercase">Connected</div>
              </div>
              <div className="bg-bg-primary/40 rounded-xl p-3">
                <div className="text-xl font-semibold text-text-primary">{formatDuration(k.talkTimeToday)}</div>
                <div className="text-[10px] text-text-muted uppercase">Talk time</div>
              </div>
            </div>
            {isManager && (
              <div className="flex items-center justify-between text-xs border-t border-border-faint pt-4">
                <span className="text-text-muted flex items-center gap-1.5"><IndianRupee className="w-3.5 h-3.5" />Open pipeline</span>
                <span className="text-text-primary font-semibold">{formatINR(k.pipelineValue)}</span>
              </div>
            )}
            <Link href="/calls" className="text-xs flex items-center gap-1">Open call log <ArrowRight className="w-3 h-3" /></Link>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="My upcoming follow-ups" className="lg:col-span-2" bodyClassName="p-0"
          action={<Link href="/tasks" className="text-xs">View all</Link>}>
          {tasks.length === 0 ? (
            <Empty icon={<CheckCircle2 className="w-5 h-5" />} title="No pending follow-ups" hint="Schedule one from any lead profile." />
          ) : (
            <div className="divide-y divide-border-faint">
              {tasks.map((t) => {
                const overdue = new Date(t.dueAt).getTime() < Date.now();
                return (
                  <div key={t._id} className="px-5 py-3 flex items-center gap-3 hover:bg-card-bg-hover">
                    <div className={`w-1.5 h-10 rounded-full ${overdue ? 'bg-rose-500' : 'bg-gold'}`} />
                    <div className="flex-1 min-w-0 cursor-pointer" onClick={() => t.lead && router.push(`/leads/${t.lead._id}`)}>
                      <div className="text-sm text-text-primary truncate">{t.title}</div>
                      <div className={`text-[11px] ${overdue ? 'text-rose-400' : 'text-text-muted'}`}>{t.type} · {formatDateTime(t.dueAt)} ({timeAgo(t.dueAt)})</div>
                    </div>
                    {t.lead && <Button size="sm" variant="success" onClick={() => startCall(t.lead as unknown as Lead)}><PhoneCall className="w-3.5 h-3.5" />Call</Button>}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card title="Pipeline by stage">
          <BarList items={data.stages.map((s) => ({ label: s.name, value: s.count, color: s.color, sub: pct(s.count, stageTotal) }))}
            onClick={(label) => router.push(`/leads?status=${encodeURIComponent(label)}`)} />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="Lead sources (30 days)">
          <BarList items={data.sources.map((s) => ({ label: s.source, value: s.count, sub: `${pct(s.count, sourceTotal)} · ${s.won} won (${pct(s.won, s.count)})` }))}
            onClick={(label) => router.push(`/leads?source=${encodeURIComponent(label)}`)} />
        </Card>
        <Card title="Latest leads" className="lg:col-span-2" bodyClassName="p-0" action={<Link href="/leads" className="text-xs">View all</Link>}>
          <div className="divide-y divide-border-faint">
            {recent.map((l) => (
              <div key={l._id} onClick={() => router.push(`/leads/${l._id}`)} className="px-5 py-3 flex items-center gap-3 hover:bg-card-bg-hover cursor-pointer">
                <Avatar name={l.name} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-text-primary truncate">{l.name}</div>
                  <div className="text-[11px] text-text-muted">{l.phone} · {l.source} · {timeAgo(l.createdAt)}</div>
                </div>
                <span className="text-[11px] text-text-muted hidden md:block">{l.assignedTo || 'Unassigned'}</span>
                <StageBadge status={l.leadStatus} />
              </div>
            ))}
            {recent.length === 0 && <Empty title="No leads yet" />}
          </div>
        </Card>
      </div>

      {callModal}
      <LeadFormModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={(l) => router.push(`/leads/${l._id}`)} />
    </div>
  );
}
