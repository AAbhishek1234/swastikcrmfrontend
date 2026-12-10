'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { Phone, Copy, Save, X } from 'lucide-react';
import { CRM_API, Lead, Activity, errMsg, toLocalInput, fromLocalInput, timeAgo, formatDateTime } from '../lib/api';
import { useCrm } from '../lib/store/store';
import { Button, Textarea, cx } from './ui';
import { FollowUpPicker } from './LeadActions';

const WIDTH = 400;
const NOTE_ONLY = '__note__';
const DEFAULT_OUTCOMES = ['Connected', 'No Answer', 'Busy', 'Switched Off', 'Not Reachable', 'Call Back Later', 'Wrong Number'];

/** The few lead fields the box needs (a list row or a populated call is enough). */
export type QuickLead = Pick<Lead, '_id' | 'name' | 'phone'> & Partial<Pick<Lead, 'alternatePhone' | 'leadCode' | 'nextFollowUpAt'>>;

/**
 * Small box to record a call result, a remark and the next follow-up.
 * Opens in the middle of the screen when the pointer rests on the trigger (or on tap, for touch
 * screens) and stays open until closed with X, Escape or a click outside.
 * With a call result the entry is saved as a call (it shows under Follow-ups → Calls done);
 * "Just a note" saves only a remark.
 */
export function QuickRemark({ lead, onSaved, children, openOnHover = true }: {
  lead: QuickLead;
  onSaved?: (lead: Lead) => void;
  children: React.ReactNode;
  openOnHover?: boolean;
}) {
  const { settings } = useCrm();
  const outcomes = (settings?.meta.callOutcomes || DEFAULT_OUTCOMES).filter((o) => o !== 'Initiated' && o !== 'Failed');

  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState('Connected');
  const [remark, setRemark] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [last, setLast] = useState<Activity | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [followUpInPast, setFollowUpInPast] = useState(false);

  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialFollowUp = toLocalInput(lead.nextFollowUpAt);
  const followUpChanged = followUp !== initialFollowUp;
  const isCall = outcome !== NOTE_ONLY;
  const unsaved = remark.trim() !== '' || followUpChanged;

  const show = () => {
    setOutcome('Connected');
    setRemark('');
    setFollowUp(initialFollowUp);
    setFollowUpInPast(false);
    setLast(undefined);
    setOpen(true);
    // Latest remark: a note, or a call that has notes
    CRM_API.getTimeline(lead._id)
      .then((items) => setLast(items.find((a) => a.type === 'note' || (a.type === 'call' && a.message)) || null))
      .catch(() => setLast(null));
  };
  const close = useCallback(() => setOpen(false), []);
  /** Backdrop / Escape: ask before throwing away a remark or date that was not saved. */
  const requestClose = useCallback(() => {
    if (unsaved && !confirm('Close without saving?')) return;
    setOpen(false);
  }, [unsaved]);

  // Hover opens after a short pause; moving away before that cancels it. Once open it stays until closed.
  const onTriggerEnter = () => {
    if (!openOnHover || open) return;
    openTimer.current = setTimeout(show, 350);
  };
  const onTriggerLeave = () => { if (openTimer.current) clearTimeout(openTimer.current); };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, requestClose]);

  useEffect(() => () => { if (openTimer.current) clearTimeout(openTimer.current); }, []);

  // Checked when a date is picked (not during render, which must stay pure)
  const pickFollowUp = (v: string) => { setFollowUp(v); setFollowUpInPast(!!v && new Date(v).getTime() < Date.now()); };

  const save = async () => {
    const text = remark.trim();
    if (!isCall && !text && !followUpChanged) return toast.error('Write a remark or pick a follow-up');
    setSaving(true);
    try {
      let updated: Lead | null = null;
      const newFollowUp = fromLocalInput(followUp);
      if (isCall) {
        // Logs the call (Calls done), closes the follow-up it answers and books the next one
        const res = await CRM_API.logCall(lead._id, {
          outcome, notes: text || undefined, direction: 'outbound',
          nextFollowUpAt: followUpChanged && newFollowUp ? newFollowUp : undefined,
        });
        updated = res.lead;
        if (followUpChanged && !newFollowUp && updated.nextFollowUpAt) updated = await CRM_API.updateLead(lead._id, { nextFollowUpAt: null });
      } else {
        if (text) updated = await CRM_API.addLeadNote(lead._id, text);
        if (followUpChanged) updated = await CRM_API.updateLead(lead._id, { nextFollowUpAt: newFollowUp });
      }
      if (updated) onSaved?.(updated);
      const parts = [
        isCall ? `Call logged (${outcome})` : text && 'Remark saved',
        followUpChanged && (newFollowUp ? `next follow-up ${formatDateTime(newFollowUp)}` : 'follow-up removed'),
      ].filter(Boolean);
      toast.success(parts.join(' · '));
      setOpen(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  const copyPhone = async () => {
    try { await navigator.clipboard.writeText(lead.phone); toast.success('Number copied'); } catch { /* clipboard blocked */ }
  };

  const saveLabel = isCall
    ? (followUpChanged && followUp ? 'Save call & follow-up' : 'Save call')
    : remark.trim() && followUpChanged ? 'Save remark & follow-up' : followUpChanged ? (followUp ? 'Save follow-up' : 'Remove follow-up') : 'Save remark';

  const chip = (value: string, label: string) => (
    <button key={value} type="button" onClick={() => setOutcome(value)}
      className={cx('px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer',
        outcome === value ? 'bg-gold text-white border-gold font-semibold' : 'border-border-subtle text-text-secondary hover:border-gold')}>
      {label}
    </button>
  );

  return (
    <>
      <span onMouseEnter={onTriggerEnter} onMouseLeave={onTriggerLeave}
        onClick={openOnHover ? undefined : (e) => { e.stopPropagation(); if (!open) show(); }}
        className="inline-flex min-w-0">
        {children}
      </span>

      {open && createPortal(
        // Centred on screen over a dim backdrop. Portal events still bubble through React,
        // so stop them here or the click would also open the lead row underneath.
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-150"
          onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) requestClose(); }}
          onMouseDown={(e) => e.stopPropagation()}>
          <div role="dialog" aria-modal="true" aria-label={`Call remark for ${lead.name}`}
            style={{ width: WIDTH }}
            className="max-w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain bg-bg-secondary border border-border-subtle rounded-2xl shadow-2xl p-5 space-y-3 text-left cursor-default">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-text-primary truncate">{lead.name}</div>
                {lead.leadCode && <div className="text-[10px] text-text-faint font-mono">{lead.leadCode}</div>}
              </div>
              <button type="button" onClick={close} aria-label="Close" className="p-1 rounded-lg text-text-muted hover:text-text-primary cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex items-center gap-2 bg-bg-primary/60 border border-border-faint rounded-xl px-3 py-2">
              <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
              <a href={`tel:${lead.phone}`} className="text-base font-semibold tracking-wide !text-text-primary flex-1">{lead.phone}</a>
              <button type="button" onClick={copyPhone} title="Copy number" aria-label="Copy number" className="p-1 rounded-lg text-text-muted hover:text-gold cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
            </div>
            {lead.alternatePhone && <div className="text-[11px] text-text-muted -mt-1.5 pl-1">Alt: <a href={`tel:${lead.alternatePhone}`} className="!text-text-secondary">{lead.alternatePhone}</a></div>}

            <div className="text-[11px] rounded-xl border border-dashed border-border-subtle px-3 py-2">
              <div className="text-text-muted uppercase tracking-wide text-[10px] mb-0.5">Last remark</div>
              {last === undefined ? <span className="text-text-faint">Loading…</span>
                : last ? (
                  <>
                    <p className="text-text-secondary whitespace-pre-wrap break-words line-clamp-3">{last.message}</p>
                    <div className="text-text-faint mt-0.5">
                      {last.type === 'call' ? `Call · ${last.outcome} · ` : ''}{last.userName} · {timeAgo(last.occurredAt)}
                    </div>
                  </>
                ) : <span className="text-text-faint">No remarks yet</span>}
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] text-text-muted uppercase tracking-wide font-medium">Call result</div>
              <div className="flex flex-wrap gap-1.5">
                {outcomes.map((o) => chip(o, o))}
                {chip(NOTE_ONLY, 'No call — just a note')}
              </div>
            </div>

            <Textarea rows={2} className="min-h-[64px] text-xs" value={remark} onChange={(e) => setRemark(e.target.value)}
              placeholder="Remark, e.g. Interested in LASIK, will visit Saturday"
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); }} />

            <div className="space-y-2 pt-2 border-t border-border-faint">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-text-muted uppercase tracking-wide font-medium">Next follow-up</span>
                <span className="text-[10px] text-text-faint">Now: {lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : 'none'}</span>
              </div>
              <FollowUpPicker value={followUp} onChange={pickFollowUp} />
              {followUpInPast && followUpChanged && <p className="text-[11px] text-amber-600">This time has already passed — it will show under Overdue.</p>}
            </div>

            <Button variant="primary" className="w-full" loading={saving} disabled={!isCall && !remark.trim() && !followUpChanged} onClick={save}>
              <Save className="w-4 h-4" />{saveLabel}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
