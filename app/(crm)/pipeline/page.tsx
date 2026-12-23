'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Phone, RefreshCw, IndianRupee, ArrowRightLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { CRM_API, Lead, Stage, errMsg, formatINR, SURGERY_DATE_STAGE, SURGERY_COST_STAGE, newSurgeryCost, costInput, toDateInput, fromDateInput } from '../../../lib/api';
import { useCrm } from '../../../lib/store/store';
import { Button, Loading, Select, PriorityBadge, Modal, Field, Textarea, cx } from '../../../components/ui';
import { FollowUpLabel, useCallFlow, PaymentModePicker, SurgeryDateField, SurgeryCostField, costBlocks } from '../../../components/LeadActions';

type Column = { stage: Stage; count: number; value: number; leads: Lead[] };

export default function PipelinePage() {
  const router = useRouter();
  const { users, isManager, settings, canSetStage, canCloseFrom } = useCrm();
  const [columns, setColumns] = useState<Column[] | null>(null);
  const [assignee, setAssignee] = useState('');
  const [source, setSource] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [pendingMove, setPendingMove] = useState<{ lead: Lead; to: string } | null>(null);
  const [lostReason, setLostReason] = useState('');
  const [comment, setComment] = useState('');
  const [payment, setPayment] = useState('');
  const [surgery, setSurgery] = useState('');
  const [cost, setCost] = useState('');
  // Phones show one stage at a time (drag and drop does not work on touch screens).
  const [mobileStage, setMobileStage] = useState<string | null>(null);

  // Drag-and-drop board: holding a card near the left/right edge scrolls the board,
  // so a far-away stage can be reached in one drag. Faster the closer to the edge.
  const boardRef = useRef<HTMLDivElement>(null);
  const scrollSpeed = useRef(0);
  const scrollRaf = useRef<number | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const updateEdges = () => {
    const el = boardRef.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  function autoScrollTick() {
    const el = boardRef.current;
    if (!el || !scrollSpeed.current) { scrollRaf.current = null; return; }
    el.scrollLeft += scrollSpeed.current;
    scrollRaf.current = requestAnimationFrame(autoScrollTick);
  }
  const stopAutoScroll = () => {
    scrollSpeed.current = 0;
    if (scrollRaf.current !== null) cancelAnimationFrame(scrollRaf.current);
    scrollRaf.current = null;
  };
  const onBoardDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const el = boardRef.current;
    if (!el || !dragId) return;
    const r = el.getBoundingClientRect();
    const zone = Math.min(160, r.width * 0.2);
    let v = 0;
    if (e.clientX < r.left + zone) v = -Math.ceil(((r.left + zone - e.clientX) / zone) * 24);
    else if (e.clientX > r.right - zone) v = Math.ceil(((e.clientX - (r.right - zone)) / zone) * 24);
    scrollSpeed.current = v;
    if (v && scrollRaf.current === null) scrollRaf.current = requestAnimationFrame(autoScrollTick);
  };
  const onBoardDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!boardRef.current?.contains(e.relatedTarget as Node | null)) stopAutoScroll();
  };
  const startDrag = (id: string) => { setDragId(id); updateEdges(); };
  const endDrag = () => { setDragId(null); stopAutoScroll(); };
  useEffect(() => stopAutoScroll, []);

  const load = useCallback(async () => {
    try { setColumns(await CRM_API.getPipeline({ assignee: assignee || undefined, source: source || undefined })); }
    catch (e) { toast.error(errMsg(e)); }
  }, [assignee, source]);
  useEffect(() => { load(); }, [load]);
  const { startCall, callModal } = useCallFlow(() => load());

  const move = async (lead: Lead, to: string, reason?: string, note?: string, paymentMode?: string, surgeryAt?: string, surgeryCost?: number) => {
    if (!columns) return;
    // Optimistic move
    const prev = columns;
    const value = surgeryCost ?? lead.dealValue ?? 0;
    setColumns(columns.map((c) => {
      if (c.stage.name === lead.leadStatus) return { ...c, count: c.count - 1, value: c.value - (lead.dealValue || 0), leads: c.leads.filter((l) => l._id !== lead._id) };
      if (c.stage.name === to) return { ...c, count: c.count + 1, value: c.value + value, leads: [{ ...lead, leadStatus: to, paymentMode: paymentMode || lead.paymentMode, surgeryAt: surgeryAt || lead.surgeryAt, surgeryCost: surgeryCost ?? lead.surgeryCost, dealValue: value }, ...c.leads] };
      return c;
    }));
    try {
      await CRM_API.updateLeadStatus(lead._id, to, note || 'Moved on pipeline board', reason, paymentMode, surgeryAt, surgeryCost);
      toast.success(`${lead.name} → ${to}`);
    } catch (e) { setColumns(prev); toast.error(errMsg(e)); }
  };

  const stageCatOf = (name: string) => settings?.stages.find((x) => x.name === name)?.category;

  // Won and lost stages ask for a comment (and a reason for lost) before moving.
  const requestMove = (lead: Lead, to: string) => {
    if (lead.leadStatus === to) return;
    if (!canCloseFrom(lead.leadStatus, to)) {
      toast.error(`Move ${lead.name} to "Interested" first. "${to}" is available from Interested onwards.`);
      return;
    }
    if (!canSetStage(lead.leadStatus, to)) {
      toast.error(stageCatOf(lead.leadStatus) === 'won' ? 'This lead is won: its stage is locked and cannot be changed.' : 'Only an admin can mark a lead as won. Ask your admin to confirm the sale.');
      return;
    }
    const cat = columns?.find((c) => c.stage.name === to)?.stage.category;
    // Won/lost ask for a comment (and a reason for lost); the first move from "New" asks for the mode of payment.
    const askPayment = cat !== 'lost' && lead.leadStatus === 'New';
    const askSurgery = to === SURGERY_DATE_STAGE;
    const askCost = to === SURGERY_COST_STAGE;
    if (cat === 'lost' || cat === 'won' || askPayment || askSurgery || askCost) {
      setPendingMove({ lead, to }); setLostReason(''); setComment(''); setPayment(lead.paymentMode || ''); setSurgery(toDateInput(lead.surgeryAt)); setCost(costInput(lead.surgeryCost));
    }
    else move(lead, to);
  };

  const onDrop = (to: string) => {
    setOverStage(null);
    stopAutoScroll();
    const lead = columns?.flatMap((c) => c.leads).find((l) => l._id === dragId);
    setDragId(null);
    if (lead) requestMove(lead, to);
  };

  if (!columns) return <Loading />;
  const openValue = columns.filter((c) => c.stage.category === 'open').reduce((a, c) => a + c.value, 0);
  const activeCol = columns.find((c) => c.stage.name === mobileStage) || columns[0];
  const stageOptions = columns.map((c) => c.stage.name);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="flex flex-wrap items-center gap-3">
        {isManager && <Select className="flex-1 sm:flex-none sm:w-48" value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="All owners"
          options={[{ value: 'me', label: 'My leads' }, { value: 'unassigned', label: 'Unassigned' }, ...users.map((u) => ({ value: u._id, label: u.name || u.username }))]} />}
        <Select className="flex-1 sm:flex-none sm:w-44" value={source} onChange={(e) => setSource(e.target.value)} placeholder="All sources" options={settings?.sources || []} />
        <Button onClick={load} aria-label="Refresh"><RefreshCw className="w-4 h-4" /></Button>
        {isManager && (
          <div className="basis-full sm:basis-auto sm:ml-auto text-xs text-text-muted flex items-center gap-1.5"><IndianRupee className="w-3.5 h-3.5" />Open pipeline: <span className="text-text-primary font-semibold">{formatINR(openValue)}</span></div>
        )}
      </div>
      <p className="hidden md:block text-[11px] text-text-faint">Drag a card to another column to change its stage. Each column shows the 50 most recently updated leads.</p>

      {/* Phones: stage switcher + one list, with a "Move to" menu on each card */}
      {activeCol && (
        <div className="md:hidden space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 snap-x">
            {columns.map((col) => {
              const on = col.stage.name === activeCol.stage.name;
              return (
                <button key={col.stage.name} onClick={() => setMobileStage(col.stage.name)}
                  className={cx('snap-start shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors',
                    on ? 'text-text-primary font-semibold' : 'border-border-subtle bg-card-bg text-text-secondary')}
                  style={on ? { borderColor: col.stage.color, backgroundColor: `${col.stage.color}22` } : undefined}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: col.stage.color }} />
                  {col.stage.name}
                  <span className="text-[10px] text-text-muted bg-bg-primary/60 px-1.5 py-0.5 rounded-full">{col.count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-text-muted px-1">
            <span>{activeCol.count} lead{activeCol.count === 1 ? '' : 's'}{activeCol.count > activeCol.leads.length ? ` · showing ${activeCol.leads.length} most recent` : ''}</span>
            {isManager && activeCol.value > 0 && <span>{formatINR(activeCol.value)}</span>}
          </div>

          <div className="space-y-2">
            {activeCol.leads.map((l) => (
              <div key={l._id} onClick={() => router.push(`/leads/${l._id}`)}
                className="bg-card-bg border border-border-subtle rounded-xl p-3 cursor-pointer active:bg-card-bg-hover">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-text-primary break-words">{l.name}</div>
                    <div className="text-[11px] text-text-muted truncate">{l.phone}{l.city ? ` · ${l.city}` : ''}</div>
                    {(l.diseaseName || l.diseaseCategory) && <div className="text-[11px] text-gold font-medium truncate">{l.diseaseName || l.diseaseCategory}</div>}
                  </div>
                  <button aria-label={`Call ${l.name}`} onClick={(e) => { e.stopPropagation(); startCall(l); }} className="p-2 rounded-lg text-emerald-400 hover:bg-emerald-500/10 cursor-pointer shrink-0"><Phone className="w-4 h-4" /></button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {l.priority !== 'Medium' && <PriorityBadge priority={l.priority} />}
                  <span className="text-[10px] text-text-muted">{l.source}</span>
                  {isManager && l.dealValue > 0 && <span className="text-[10px] text-gold">{formatINR(l.dealValue)}</span>}
                  <span className="text-[10px] text-text-faint truncate">· {l.assignedTo || 'Unassigned'}</span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-2.5" onClick={(e) => e.stopPropagation()}>
                  {l.nextFollowUpAt ? <FollowUpLabel at={l.nextFollowUpAt} /> : <span />}
                  <label className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border-subtle text-[11px] text-text-secondary">
                    <ArrowRightLeft className="w-3.5 h-3.5" />Move to
                    <select aria-label={`Move ${l.name} to stage`} value="" onChange={(e) => e.target.value && requestMove(l, e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer [&>option]:bg-bg-secondary [&>option]:text-text-primary">
                      <option value="">Move to…</option>
                      {stageOptions.filter((n) => n !== l.leadStatus && canSetStage(l.leadStatus, n)).map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            ))}
            {activeCol.leads.length === 0 && <div className="text-center text-xs text-text-faint py-12 bg-card-bg border border-border-subtle rounded-xl">No leads in this stage</div>}
          </div>
        </div>
      )}

      {/* Tablet and desktop: drag-and-drop board */}
      <div className="relative hidden md:block">
      {dragId && edges.left && (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 rounded-l-2xl bg-gradient-to-r from-gold/20 to-transparent flex items-center justify-start pl-1">
          <ChevronLeft className="w-6 h-6 text-gold animate-pulse" />
        </div>
      )}
      {dragId && edges.right && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 rounded-r-2xl bg-gradient-to-l from-gold/20 to-transparent flex items-center justify-end pr-1">
          <ChevronRight className="w-6 h-6 text-gold animate-pulse" />
        </div>
      )}
      <div ref={boardRef} onDragOver={onBoardDragOver} onDragLeave={onBoardDragLeave} onScroll={updateEdges}
        className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: '65vh' }}>
        {columns.map((col) => (
          <div key={col.stage.name}
            onDragOver={(e) => { e.preventDefault(); setOverStage(col.stage.name); }}
            onDragLeave={() => setOverStage((s) => (s === col.stage.name ? null : s))}
            onDrop={() => onDrop(col.stage.name)}
            className={cx('w-72 shrink-0 rounded-2xl border flex flex-col transition-colors', overStage === col.stage.name ? 'border-gold bg-gold/5' : 'border-border-subtle bg-card-bg')}>
            <div className="px-4 py-3 border-b border-border-subtle" style={{ borderTop: `3px solid ${col.stage.color}`, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-text-primary">{col.stage.name}</span>
                <span className="text-xs text-text-muted bg-bg-primary/60 px-2 py-0.5 rounded-full">{col.count}</span>
              </div>
              {isManager && col.value > 0 && <div className="text-[11px] text-text-muted mt-0.5">{formatINR(col.value)}</div>}
            </div>
            <div className="p-2 space-y-2 flex-1 overflow-y-auto max-h-[70vh]">
              {col.leads.map((l) => (
                <div key={l._id} draggable={canSetStage(l.leadStatus, '')} onDragStart={() => startDrag(l._id)} onDragEnd={endDrag}
                  onClick={() => router.push(`/leads/${l._id}`)}
                  className={cx('bg-bg-secondary border border-border-subtle rounded-xl p-3 cursor-grab active:cursor-grabbing hover:border-gold/50 transition-colors', dragId === l._id && 'opacity-40')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-text-primary truncate">{l.name}</div>
                      <div className="text-[11px] text-text-muted">{l.phone}{l.city ? ` · ${l.city}` : ''}</div>
                    {(l.diseaseName || l.diseaseCategory) && <div className="text-[11px] text-gold font-medium truncate">{l.diseaseName || l.diseaseCategory}</div>}
                    </div>
                    <button aria-label={`Call ${l.name}`} onClick={(e) => { e.stopPropagation(); startCall(l); }} className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"><Phone className="w-3.5 h-3.5" /></button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {l.priority !== 'Medium' && <PriorityBadge priority={l.priority} />}
                    <span className="text-[10px] text-text-muted">{l.source}</span>
                    {isManager && l.dealValue > 0 && <span className="text-[10px] text-gold">{formatINR(l.dealValue)}</span>}
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] text-text-faint truncate">{l.assignedTo || 'Unassigned'}</span>
                    {l.nextFollowUpAt && <FollowUpLabel at={l.nextFollowUpAt} />}
                  </div>
                </div>
              ))}
              {col.leads.length === 0 && <div className="text-center text-[11px] text-text-faint py-8">Drop leads here</div>}
            </div>
          </div>
        ))}
      </div>
      </div>

      {pendingMove && (() => {
        const lost = columns.find((c) => c.stage.name === pendingMove.to)?.stage.category === 'lost';
        // Mode of payment is asked only when the lead leaves "New"
        const askPayment = !lost && pendingMove.lead.leadStatus === 'New';
        const needsPayment = askPayment && !pendingMove.lead.paymentMode;
        const newPayment = askPayment && payment && payment !== pendingMove.lead.paymentMode ? payment : undefined;
        const askSurgery = pendingMove.to === SURGERY_DATE_STAGE;
        const needsSurgery = askSurgery && !pendingMove.lead.surgeryAt;
        const newSurgery = askSurgery && surgery && surgery !== toDateInput(pendingMove.lead.surgeryAt) ? fromDateInput(surgery) : undefined;
        const askCost = pendingMove.to === SURGERY_COST_STAGE;
        const needsCost = askCost && (pendingMove.lead.surgeryCost === null || pendingMove.lead.surgeryCost === undefined);
        const newCost = askCost ? newSurgeryCost(cost, pendingMove.lead.surgeryCost) : undefined;
        return (
        <Modal open onClose={() => setPendingMove(null)} size="sm" title={`Move to ${pendingMove.to}`} subtitle={pendingMove.lead.name}
          footer={<><Button onClick={() => setPendingMove(null)}>Cancel</Button><Button variant="primary" disabled={(needsPayment && !payment) || (needsSurgery && !surgery) || (askCost && costBlocks(cost, needsCost))}
            onClick={() => { move(pendingMove.lead, pendingMove.to, lostReason || undefined, comment, newPayment, newSurgery, newCost); setPendingMove(null); }}>Confirm</Button></>}>
          <div className="space-y-4">
            {askPayment && <PaymentModePicker options={settings?.paymentModes || []} value={payment} onChange={setPayment} required={needsPayment} />}
            {askSurgery && <SurgeryDateField value={surgery} onChange={setSurgery} required={needsSurgery} />}
            {askCost && <SurgeryCostField value={cost} onChange={setCost} required={needsCost} />}
            {lost && (
              <Field label="Lost reason"><Select value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="Choose a reason" options={settings?.lostReasons || []} /></Field>
            )}
            <Field label="Comment"><Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
          </div>
        </Modal>
        );
      })()}
      {callModal}
    </div>
  );
}
