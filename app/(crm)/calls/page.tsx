'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { PhoneIncoming, PhoneOutgoing, PhoneCall, Timer, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { CRM_API, errMsg, formatDateTime, formatDuration, toLocalInput } from '../../../lib/api';
import { useCrm } from '../../../lib/store/store';
import { Button, Card, Loading, Empty, Select, Input, StatTile, StageBadge, Field, cx } from '../../../components/ui';

export default function CallsPage() {
  const { users, isManager, settings } = useCrm();
  const [type, setType] = useState('call');
  const [user, setUser] = useState('');
  const [outcome, setOutcome] = useState('');
  const [direction, setDirection] = useState('');
  const [dateFrom, setDateFrom] = useState(toLocalInput(new Date()).slice(0, 10));
  const [dateTo, setDateTo] = useState(toLocalInput(new Date()).slice(0, 10));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Awaited<ReturnType<typeof CRM_API.listCalls>> | null>(null);

  const load = useCallback(async () => {
    try { setData(await CRM_API.listCalls({ type, user, outcome, direction, dateFrom, dateTo, page, limit: 50 })); }
    catch (e) { toast.error(errMsg(e)); }
  }, [type, user, outcome, direction, dateFrom, dateTo, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [type, user, outcome, direction, dateFrom, dateTo]);

  const s = data?.stats;
  const isCalls = type === 'call';

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="bg-card-bg border border-border-subtle rounded-2xl p-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-end">
        <Field label="Channel"><Select value={type} onChange={(e) => setType(e.target.value)} options={[{ value: 'call', label: 'Calls' }, { value: 'whatsapp', label: 'WhatsApp' }, { value: 'email', label: 'Email' }, { value: 'sms', label: 'SMS' }, { value: 'meeting,site_visit', label: 'Consultations & visits' }]} /></Field>
        <Field label="From"><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></Field>
        {isManager && <Field label="Agent"><Select value={user} onChange={(e) => setUser(e.target.value)} placeholder="Everyone" options={users.map((u) => ({ value: u._id, label: u.name || u.username }))} /></Field>}
        {isCalls && <Field label="Outcome"><Select value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="Any" options={settings?.meta.callOutcomes || []} /></Field>}
        {isCalls && <Field label="Direction"><Select value={direction} onChange={(e) => setDirection(e.target.value)} placeholder="Both" options={[{ value: 'outbound', label: 'Outgoing' }, { value: 'inbound', label: 'Incoming' }]} /></Field>}
      </div>

      {s && isCalls && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatTile label="Total calls" value={s.total} icon={<PhoneCall className="w-5 h-5" />} />
          <StatTile label="Connected" value={s.connected} sub={s.total ? `${Math.round((s.connected / s.total) * 100)}% connect rate` : undefined} tone="green" icon={<CheckCircle2 className="w-5 h-5" />} />
          <StatTile label="Talk time" value={formatDuration(s.totalDuration)} tone="blue" icon={<Timer className="w-5 h-5" />} />
          <StatTile label="Avg. connected call" value={formatDuration(s.connected ? Math.round(s.totalDuration / s.connected) : 0)} tone="purple" icon={<Timer className="w-5 h-5" />} />
        </div>
      )}

      <Card bodyClassName="p-0">
        {!data ? <Loading /> : data.items.length === 0 ? <Empty icon={<PhoneCall className="w-5 h-5" />} title="No activity in this period" /> : (<>
          {/* Phones: card list */}
          <ul className="md:hidden divide-y divide-border-faint">
            {data.items.map((a) => {
              const lead = typeof a.lead === 'object' ? a.lead : null;
              return (
                <li key={a._id} className="px-4 py-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {lead ? <Link href={`/leads/${lead._id}`} className="!text-text-primary hover:!text-gold font-medium text-sm break-words">{lead.name}</Link> : <span className="text-text-muted">—</span>}
                      {lead?.phone && <div className="text-xs text-text-muted">{lead.phone}</div>}
                    </div>
                    <span className="text-[11px] text-text-muted whitespace-nowrap shrink-0">{formatDateTime(a.occurredAt)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                    <span className="flex items-center gap-1.5 capitalize">
                      {a.type === 'call' && (a.direction === 'inbound' ? <PhoneIncoming className="w-3.5 h-3.5 text-sky-400" /> : <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-400" />)}
                      {a.type === 'call' ? (a.direction === 'inbound' ? 'Incoming' : 'Outgoing') : a.type.replace('_', ' ')}
                    </span>
                    {a.outcome && <span className={a.outcome === 'Connected' ? 'text-emerald-400' : ''}>{a.outcome}</span>}
                    {a.type === 'call' && <span className="flex items-center gap-1"><Timer className="w-3 h-3" />{formatDuration(a.duration)}</span>}
                    {lead && <StageBadge status={lead.leadStatus} className="!text-[10px] !py-0" />}
                  </div>
                  <div className="text-[11px] text-text-muted">by {a.userName}{a.provider && a.provider !== 'manual' ? ` · ${a.provider}` : ''}</div>
                  {a.message && <p className="text-xs text-text-muted line-clamp-2 break-words">{a.message}</p>}
                  {a.recordingUrl && <audio controls preload="none" src={a.recordingUrl} className="h-8 w-full" />}
                </li>
              );
            })}
          </ul>

          {/* Tablet and desktop: table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border-subtle text-[11px] uppercase text-text-muted tracking-wider bg-bg-secondary/40">
                  <th className="py-3 px-4">When</th><th className="py-3 px-4">Lead</th><th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Outcome</th><th className="py-3 px-4">Duration</th><th className="py-3 px-4">By</th><th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {data.items.map((a) => {
                  const lead = typeof a.lead === 'object' ? a.lead : null;
                  return (
                    <tr key={a._id} className="hover:bg-card-bg-hover">
                      <td className="py-3 px-4 text-xs text-text-muted whitespace-nowrap">{formatDateTime(a.occurredAt)}</td>
                      <td className="py-3 px-4">
                        {lead ? <Link href={`/leads/${lead._id}`} className="!text-text-primary hover:!text-gold font-medium">{lead.name}</Link> : '—'}
                        <div className="text-[11px] text-text-muted flex items-center gap-2">{lead?.phone}{lead && <StageBadge status={lead.leadStatus} className="!text-[10px] !py-0" />}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-text-secondary">
                        <span className="flex items-center gap-1.5">
                          {a.type === 'call' && (a.direction === 'inbound' ? <PhoneIncoming className="w-3.5 h-3.5 text-sky-400" /> : <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-400" />)}
                          {a.type === 'call' ? (a.direction === 'inbound' ? 'Incoming' : 'Outgoing') : a.type.replace('_', ' ')}
                        </span>
                        {a.provider && a.provider !== 'manual' && <div className="text-[10px] text-text-faint">{a.provider}</div>}
                      </td>
                      <td className="py-3 px-4"><span className={cx('text-xs', a.outcome === 'Connected' ? 'text-emerald-400' : 'text-text-secondary')}>{a.outcome || '—'}</span></td>
                      <td className="py-3 px-4 text-xs text-text-secondary">{a.type === 'call' ? formatDuration(a.duration) : '—'}</td>
                      <td className="py-3 px-4 text-xs text-text-secondary">{a.userName}</td>
                      <td className="py-3 px-4 text-xs text-text-muted max-w-xs">
                        <div className="truncate" title={a.message}>{a.message || ''}</div>
                        {a.recordingUrl && <audio controls preload="none" src={a.recordingUrl} className="h-7 mt-1 w-48" />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>)}
        {data && data.pagination.totalPages > 1 && (
          <div className="px-4 sm:px-5 py-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted">
            <span>{data.pagination.total} records · page {data.pagination.currentPage} of {data.pagination.totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="w-4 h-4" /></Button>
              <Button size="sm" disabled={page >= data.pagination.totalPages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="w-4 h-4" /></Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
