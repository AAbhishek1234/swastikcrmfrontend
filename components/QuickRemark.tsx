'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { Phone, Copy, Save, X, Paperclip, FileAudio } from 'lucide-react';
import { CRM_API, Lead, Activity, errMsg, toLocalInput, fromLocalInput, timeAgo, formatDateTime } from '../lib/api';
import { useCrm } from '../lib/store/store';
import { Button, Textarea, Select } from './ui';
import { FollowUpPicker } from './LeadActions';
import { Attachments } from './Attachments';

const WIDTH = 400;
const NOTE_ONLY = '__note__';
const DEFAULT_OUTCOMES = ['Connected', 'No Answer', 'Busy', 'Switched Off', 'Not Reachable', 'Call Back Later', 'Wrong Number'];
const MAX_RECORDING_MB = 15; // same limit as the backend upload
const RECORDING_TYPES = 'audio/*,.mp3,.m4a,.wav,.amr,.aac,.ogg,.opus,.3gp';

/** The few lead fields the box needs (a list row or a populated call is enough). */
export type QuickLead = Pick<Lead, '_id' | 'name' | 'phone'> & Partial<Pick<Lead, 'alternatePhone' | 'leadCode' | 'nextFollowUpAt'>>;

/**
 * Small box to record a call result, a remark and the next follow-up.
 * Opens in the middle of the screen when the pointer rests on the trigger (or on tap, for touch
 * screens). When opened by hover it closes again once the pointer leaves the box, unless a remark
 * or follow-up is half-entered or a field is in use; X, Escape or a click outside always close it.
 * Shows every earlier remark (notes and calls with a remark), newest first. A call recording can be
 * attached: it is saved to the lead's Files (category "Call recording") and linked to the call or
 * remark, which then shows it with a play button.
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
  const [remarks, setRemarks] = useState<Activity[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [followUpInPast, setFollowUpInPast] = useState(false);
  const [recording, setRecording] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  // The file chooser takes the pointer out of the page; the box must not close behind it
  const pickingFile = useRef(false);

  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const initialFollowUp = toLocalInput(lead.nextFollowUpAt);
  const followUpChanged = followUp !== initialFollowUp;
  const isCall = outcome !== NOTE_ONLY;
  const unsaved = remark.trim() !== '' || followUpChanged || !!recording;

  const show = () => {
    setOutcome('Connected');
    setRemark('');
    setFollowUp(initialFollowUp);
    setFollowUpInPast(false);
    setRecording(null);
    setRemarks(null);
    setOpen(true);
    // Every remark: notes, and calls that have one (newest first)
    CRM_API.getTimeline(lead._id)
      .then((items) => setRemarks(items.filter((a) => (a.type === 'note' || a.type === 'call') && (a.message?.trim() || a.files?.length))))
      .catch(() => setRemarks([]));
  };
  const close = useCallback(() => setOpen(false), []);
  /** Backdrop / Escape: ask before throwing away a remark or date that was not saved. */
  const requestClose = useCallback(() => {
    if (unsaved && !confirm('Close without saving?')) return;
    setOpen(false);
  }, [unsaved]);

  // Hover opens after a short pause; moving away before that cancels it.
  const onTriggerEnter = () => {
    if (!openOnHover || open) return;
    openTimer.current = setTimeout(show, 350);
  };
  const onTriggerLeave = () => { if (openTimer.current) clearTimeout(openTimer.current); };

  // Pointer left the box: close shortly after, unless it comes back, something is half-entered,
  // or a field (remark, date picker) is in use, so nothing typed is lost.
  const onBoxEnter = () => { if (closeTimer.current) clearTimeout(closeTimer.current); };
  const onBoxLeave = () => {
    if (!openOnHover) return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      const active = document.activeElement;
      const fieldInUse = !!active && boxRef.current?.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
      if (unsavedRef.current || fieldInUse || savingRef.current || pickingFile.current) return;
      setOpen(false);
    }, 250);
  };
  const unsavedRef = useRef(false);
  const savingRef = useRef(false);
  useEffect(() => { unsavedRef.current = unsaved; savingRef.current = saving; }, [unsaved, saving]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, requestClose]);

  useEffect(() => () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  // Checked when a date is picked (not during render, which must stay pure)
  const pickFollowUp = (v: string) => { setFollowUp(v); setFollowUpInPast(!!v && new Date(v).getTime() < Date.now()); };

  const pickRecording = (e: React.ChangeEvent<HTMLInputElement>) => {
    pickingFile.current = false;
    const f = e.target.files?.[0] || null;
    e.target.value = '';
    if (f && f.size > MAX_RECORDING_MB * 1024 * 1024) { toast.error(`Recording is too large (max ${MAX_RECORDING_MB} MB)`); return; }
    setRecording(f);
  };

  const openFilePicker = () => {
    pickingFile.current = true;
    // Cancelled chooser: no change event, so clear the flag once the window has focus again
    window.addEventListener('focus', () => setTimeout(() => { pickingFile.current = false; }, 500), { once: true });
    fileInput.current?.click();
  };

  const save = async () => {
    const text = remark.trim();
    if (!isCall && !text && !followUpChanged && !recording) return toast.error('Write a remark, attach a recording or pick a follow-up');
    setSaving(true);
    try {
      // Upload the recording first so the call / remark can point to it (shown under it with a play button)
      let fileIds: string[] | undefined;
      if (recording) {
        try { fileIds = (await CRM_API.uploadFiles(lead._id, [recording], 'Call recording')).map((f) => f._id); }
        catch (e) { toast.error(`Recording did not upload, nothing was saved: ${errMsg(e)}`); return; }
      }
      let updated: Lead | null = null;
      const newFollowUp = fromLocalInput(followUp);
      if (isCall) {
        // Logs the call (Calls done), closes the follow-up it answers and books the next one
        const res = await CRM_API.logCall(lead._id, {
          outcome, notes: text || undefined, direction: 'outbound', fileIds,
          nextFollowUpAt: followUpChanged && newFollowUp ? newFollowUp : undefined,
        });
        updated = res.lead;
        if (followUpChanged && !newFollowUp && updated.nextFollowUpAt) updated = await CRM_API.updateLead(lead._id, { nextFollowUpAt: null });
      } else {
        if (text || fileIds) updated = await CRM_API.addLeadNote(lead._id, text || 'Call recording attached', fileIds);
        if (followUpChanged) updated = await CRM_API.updateLead(lead._id, { nextFollowUpAt: newFollowUp });
      }
      if (updated) onSaved?.(updated);
      const parts = [
        isCall ? `Call logged (${outcome})` : text && 'Remark saved',
        followUpChanged && (newFollowUp ? `next follow-up ${formatDateTime(newFollowUp)}` : 'follow-up removed'),
        fileIds && 'recording attached',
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
    : remark.trim() && followUpChanged ? 'Save remark & follow-up'
      : followUpChanged ? (followUp ? 'Save follow-up' : 'Remove follow-up')
        : !remark.trim() && recording ? 'Save recording' : 'Save remark';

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
          <div role="dialog" aria-modal="true" aria-label={`Call remark for ${lead.name}`} ref={boxRef}
            onMouseEnter={onBoxEnter} onMouseLeave={onBoxLeave}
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

            <div className="text-[11px] rounded-xl border border-dashed border-border-subtle">
              <div className="flex items-center justify-between px-3 pt-2 pb-1">
                <span className="text-text-muted uppercase tracking-wide text-[10px]">All remarks</span>
                {remarks && remarks.length > 0 && <span className="text-[10px] text-text-faint">{remarks.length}</span>}
              </div>
              {remarks === null ? <div className="px-3 pb-2 text-text-faint">Loading…</div>
                : remarks.length ? (
                  <ul className="max-h-44 overflow-y-auto overscroll-contain divide-y divide-border-faint px-3">
                    {remarks.map((a) => (
                      <li key={a._id} className="py-1.5">
                        {a.message && <p className="text-text-secondary whitespace-pre-wrap break-words">{a.message}</p>}
                        <Attachments leadId={lead._id} files={a.files} />
                        <div className="text-text-faint mt-0.5">
                          {a.type === 'call' ? `Call · ${a.outcome} · ` : 'Note · '}{a.userName} · {formatDateTime(a.occurredAt)} ({timeAgo(a.occurredAt)})
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <div className="px-3 pb-2 text-text-faint">No remarks yet</div>}
            </div>

            <label className="block space-y-1.5">
              <span className="block text-[10px] text-text-muted uppercase tracking-wide font-medium">Call result</span>
              <Select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="text-sm"
                options={[...outcomes, { value: NOTE_ONLY, label: 'No call — just a note' }]} />
            </label>

            <div className="space-y-1.5">
              <Textarea rows={2} className="min-h-[64px] text-xs" value={remark} onChange={(e) => setRemark(e.target.value)}
                placeholder="Remark, e.g. Interested in LASIK, will visit Saturday"
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); }} />
              <input ref={fileInput} type="file" accept={RECORDING_TYPES} className="hidden" onChange={pickRecording} />
              {recording ? (
                <div className="flex items-center gap-2 rounded-lg border border-border-faint bg-bg-primary/40 px-2.5 py-1.5 text-[11px]">
                  <FileAudio className="w-4 h-4 text-gold shrink-0" />
                  <span className="truncate flex-1 text-text-secondary" title={recording.name}>{recording.name}</span>
                  <span className="text-text-faint shrink-0">{recording.size < 1024 * 1024 ? `${Math.max(1, Math.round(recording.size / 1024))} KB` : `${(recording.size / 1024 / 1024).toFixed(1)} MB`}</span>
                  <button type="button" aria-label="Remove recording" onClick={() => setRecording(null)} className="p-0.5 rounded text-text-muted hover:text-rose-500 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                </div>
              ) : (
                <button type="button" onClick={openFilePicker}
                  className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary hover:text-gold cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" />Attach call recording
                </button>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-border-faint">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-text-muted uppercase tracking-wide font-medium">Next follow-up</span>
                <span className="text-[10px] text-text-faint">Now: {lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : 'none'}</span>
              </div>
              <FollowUpPicker value={followUp} onChange={pickFollowUp} />
              {followUpInPast && followUpChanged && <p className="text-[11px] text-amber-600">This time has already passed — it will show under Overdue.</p>}
            </div>

            <Button variant="primary" className="w-full" loading={saving} disabled={!isCall && !remark.trim() && !followUpChanged && !recording} onClick={save}>
              <Save className="w-4 h-4" />{saveLabel}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
