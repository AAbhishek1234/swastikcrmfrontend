'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Users, Trophy, Percent, IndianRupee, PhoneCall, Timer, Table2 } from 'lucide-react';
import { CRM_API, Overview, TeamRow, errMsg, formatINR, formatDuration, toLocalInput, pct } from '../../../lib/api';
import { useCrm } from '../../../lib/store/store';
import { Card, Loading, StatTile, Select, Input, Field, Empty } from '../../../components/ui';
import { ColumnTrend, BarList } from '../../../components/Charts';

const day = (offset: number) => toLocalInput(new Date(Date.now() - offset * 86400000)).slice(0, 10);
const PRESETS = [
  { label: 'Today', from: () => day(0) },
  { label: '7 days', from: () => day(6) },
  { label: '30 days', from: () => day(29) },
  { label: '90 days', from: () => day(89) },
];

const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + (f(r) || 0), 0);

/** A number with its percentage in small muted text. */
function NumPct({ n, p, title }: { n: React.ReactNode; p: string; title?: string }) {
  return <span title={title}>{n}<span className="ml-1 text-[10px] font-normal text-text-muted">({p})</span></span>;
}

export default function ReportsPage() {
  const router = useRouter();
  const { users, isManager } = useCrm();
  const [from, setFrom] = useState(day(29));
  const [to, setTo] = useState(day(0));
  const [user, setUser] = useState('');
  const [data, setData] = useState<Overview | null>(null);
  const [team, setTeam] = useState<TeamRow[] | null>(null);
  const [showTable, setShowTable] = useState(false);
  // "Overall" starts at the oldest lead in the CRM (so old imported data is included)
  const [overallFrom, setOverallFrom] = useState<string | null>(null);
  useEffect(() => {
    CRM_API.getLeads({ sort: 'oldest', page: 1, limit: 1 })
      .then((d) => setOverallFrom(d.leads[0] ? toLocalInput(new Date(d.leads[0].createdAt)).slice(0, 10) : day(0)))
      .catch(() => setOverallFrom('2024-01-01'));
  }, []);

  const load = useCallback(async () => {
    try {
      const [o, t] = await Promise.all([
        CRM_API.getOverview({ from, to, user: user || undefined }),
        isManager ? CRM_API.getTeamPerformance({ from, to }) : Promise.resolve(null),
      ]);
      setData(o); setTeam(t?.rows || null);
    } catch (e) { toast.error(errMsg(e)); }
  }, [from, to, user, isManager]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <Loading />;
  const k = data.kpis;
  const stageTotal = sum(data.stages, (s) => s.count);
  const sourceTotal = sum(data.sources, (s) => s.count);
  const outcomeTotal = sum(data.callOutcomes, (c) => c.count);
  const lostTotal = sum(data.lostReasons, (c) => c.count);
  const T = team ? {
    leads: sum(team, (r) => r.leadsAssigned), dnp: sum(team, (r) => r.dnpLeads), fu: sum(team, (r) => r.followUpLeads),
    calls: sum(team, (r) => r.calls), talk: sum(team, (r) => r.talkTime),
  } : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Filters in one row above the charts */}
      <div className="bg-card-bg border border-border-subtle rounded-2xl p-3 sm:p-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5 w-full sm:w-auto">
          <span className="block text-[10px] text-text-muted uppercase font-medium tracking-wide">Period</span>
          <div className="flex p-1 gap-1 rounded-xl bg-bg-primary/50 border border-border-subtle">
            {[...PRESETS, ...(overallFrom ? [{ label: 'Overall', from: () => overallFrom }] : [])].map((p) => {
              const active = from === p.from() && to === day(0);
              return (
                <button key={p.label} type="button" onClick={() => { setFrom(p.from()); setTo(day(0)); }}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${active ? 'bg-gold text-bg-primary shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-card-bg-hover'}`}>
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        <Field label="From" className="flex-1 sm:flex-none sm:w-40"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To" className="flex-1 sm:flex-none sm:w-40"><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        {isManager && <Field label="Agent" className="w-full sm:w-48"><Select value={user} onChange={(e) => setUser(e.target.value)} placeholder="Whole team" options={users.map((u) => ({ value: u._id, label: u.name || u.username }))} /></Field>}
      </div>

      {/* Revenue is shown to managers and admins only */}
      <div className={`grid grid-cols-2 sm:grid-cols-3 gap-4 ${isManager ? '2xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
        <StatTile label="Leads" value={k.totalLeads} icon={<Users className="w-5 h-5" />} />
        <StatTile label="Won" value={k.won} sub={`${pct(k.won, k.totalLeads)} of leads`} tone="green" icon={<Trophy className="w-5 h-5" />} />
        <StatTile label="Conversion" value={`${k.conversionRate}%`} tone="purple" icon={<Percent className="w-5 h-5" />} />
        {isManager && <StatTile label="Revenue won" value={formatINR(k.wonValue)} tone="green" icon={<IndianRupee className="w-5 h-5" />} />}
        <StatTile label="Calls" value={k.callsInRange} sub={`${k.connectedInRange} connected (${pct(k.connectedInRange, k.callsInRange)})`} tone="blue" icon={<PhoneCall className="w-5 h-5" />} />
        <StatTile label="Talk time" value={formatDuration(k.talkTimeInRange)} tone="blue" icon={<Timer className="w-5 h-5" />} />
      </div>

      {/* Per-executive breakdown right under the team totals */}
      {team && (
        <Card title="Team leaderboard" bodyClassName="p-0">
          {team.length === 0 ? <Empty title="No team members" /> : (<>
            {/* Phones: card list */}
            <ul className="md:hidden divide-y divide-border-faint">
              {team.map((r, i) => (
                <li key={r.userId} onClick={() => setUser(r.userId)} className="px-4 py-3.5 space-y-2.5 cursor-pointer active:bg-card-bg-hover">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-bg-primary/40 border border-border-faint flex items-center justify-center text-xs text-text-muted shrink-0">{i === 0 && r.won > 0 ? '🏆' : i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-text-primary font-medium text-sm truncate">{r.name}</div>
                      <div className="text-[10px] text-text-muted capitalize">{r.role}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm text-emerald-400 font-semibold tabular-nums">{r.won} won<span className="ml-1 text-[10px] font-normal text-text-muted" title="Conversion">({r.conversionRate}%)</span></div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { l: 'New leads', v: <NumPct n={r.leadsAssigned} p={pct(r.leadsAssigned, T!.leads)} /> },
                      { l: 'DNP', v: <NumPct n={r.dnpLeads} p={pct(r.dnpLeads, T!.dnp)} /> },
                      { l: 'Follow up', v: <NumPct n={r.followUpLeads} p={pct(r.followUpLeads, T!.fu)} /> },
                      { l: 'Connected / calls', v: <NumPct n={`${r.connectedCalls} / ${r.calls}`} p={pct(r.connectedCalls, r.calls)} /> },
                      { l: 'Talk time', v: <NumPct n={formatDuration(r.talkTime)} p={pct(r.talkTime, T!.talk)} /> },
                      { l: 'Today / target', v: `${r.callsToday}${r.dailyCallTarget ? ` / ${r.dailyCallTarget}` : ''}`, cls: r.dailyCallTarget && r.callsToday < r.dailyCallTarget ? 'text-amber-400' : '' },
                    ].map((x) => (
                      <div key={x.l} className="rounded-lg bg-bg-primary/30 border border-border-faint py-1.5 px-1">
                        <div className={`text-sm tabular-nums text-text-primary ${x.cls || ''}`}>{x.v}</div>
                        <div className="text-[10px] text-text-muted leading-tight">{x.l}</div>
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            {/* Tablet and desktop: table */}
            <div className="hidden md:block table-scroll">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-border-subtle text-[11px] uppercase text-text-muted tracking-wider bg-bg-secondary/40">
                    <th className="py-3 px-4">#</th><th className="py-3 px-4">Agent</th><th className="py-3 px-4 text-right">New leads</th><th className="py-3 px-4 text-right">DNP</th><th className="py-3 px-4 text-right">Follow up</th>
                    <th className="py-3 px-4 text-right">Won</th>
                    <th className="py-3 px-4 text-right">Calls</th><th className="py-3 px-4 text-right">Connected</th><th className="py-3 px-4 text-right">Talk time</th>
                    <th className="py-3 px-4 text-right">Today / target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-faint">
                  {team.map((r, i) => (
                    <tr key={r.userId} className="hover:bg-card-bg-hover cursor-pointer" onClick={() => setUser(r.userId)}>
                      <td className="py-3 px-4 text-text-muted">{i === 0 && r.won > 0 ? '🏆' : i + 1}</td>
                      <td className="py-3 px-4"><div className="text-text-primary font-medium">{r.name}</div><div className="text-[10px] text-text-muted capitalize">{r.role}</div></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap"><NumPct n={r.leadsAssigned} p={pct(r.leadsAssigned, T!.leads)} title="Share of the team's new leads" /></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap"><NumPct n={r.dnpLeads} p={pct(r.dnpLeads, T!.dnp)} title="Share of the team's DNP leads" /></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap"><NumPct n={r.followUpLeads} p={pct(r.followUpLeads, T!.fu)} title="Share of the team's follow-up leads" /></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap text-emerald-400 font-semibold"><NumPct n={r.won} p={`${r.conversionRate}%`} title="Conversion: won out of this agent's new leads" /></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap"><NumPct n={r.calls} p={pct(r.calls, T!.calls)} title="Share of the team's calls" /></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap"><NumPct n={r.connectedCalls} p={pct(r.connectedCalls, r.calls)} title="Connected out of this agent's calls" /></td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap"><NumPct n={formatDuration(r.talkTime)} p={pct(r.talkTime, T!.talk)} title="Share of the team's talk time" /></td>
                      <td className={`py-3 px-4 text-right tabular-nums ${r.dailyCallTarget && r.callsToday < r.dailyCallTarget ? 'text-amber-400' : ''}`}>{r.callsToday}{r.dailyCallTarget ? ` / ${r.dailyCallTarget}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>)}
        </Card>
      )}

      {/* Lead-volume trend is for managers and admins only */}
      {isManager && (
        <Card title="Leads created per day" action={<button onClick={() => setShowTable(!showTable)} className="text-xs text-text-muted hover:text-gold flex items-center gap-1 cursor-pointer"><Table2 className="w-3.5 h-3.5" />{showTable ? 'Chart' : 'Table'}</button>}>
          {showTable ? (
            <div className="max-h-72 overflow-y-auto text-xs">
              <table className="w-full"><thead className="sticky top-0 bg-bg-secondary"><tr className="text-text-muted text-left"><th className="py-1.5">Date</th><th className="text-right">Leads</th><th className="text-right">Won</th></tr></thead>
                <tbody>{data.trend.map((d) => <tr key={d.date} className="border-t border-border-faint"><td className="py-1.5 text-text-secondary whitespace-nowrap">{d.date}</td><td className="text-right tabular-nums text-text-primary">{d.leads}</td><td className="text-right tabular-nums text-text-primary">{d.won}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <ColumnTrend data={data.trend} valueKey="leads" label="leads" height={220} />}
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="Current pipeline by stage">
          <BarList items={data.stages.map((s) => ({ label: s.name, value: s.count, color: s.color, sub: [pct(s.count, stageTotal), isManager && s.value ? formatINR(s.value) : ''].filter(Boolean).join(' · ') }))}
            onClick={(l) => router.push(`/leads?status=${encodeURIComponent(l)}`)} />
        </Card>
        <Card title="Source performance">
          <BarList items={data.sources.map((s) => ({ label: s.source, value: s.count, sub: `${pct(s.count, sourceTotal)} · ${s.won} won (${pct(s.won, s.count)})` }))}
            onClick={(l) => router.push(`/leads?source=${encodeURIComponent(l)}`)} />
        </Card>
        <div className="space-y-6">
          <Card title="Call outcomes"><BarList items={data.callOutcomes.map((c) => ({ label: c.outcome, value: c.count, sub: pct(c.count, outcomeTotal) }))} emptyLabel="No calls in this period" /></Card>
          <Card title="Lost reasons"><BarList items={data.lostReasons.map((c) => ({ label: c.reason, value: c.count, sub: pct(c.count, lostTotal) }))} emptyLabel="No lost leads with a reason" /></Card>
        </div>
      </div>

    </div>
  );
}
