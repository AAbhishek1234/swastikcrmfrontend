'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Phone, MessageCircle, Mail, CalendarPlus, UserPlus, Pencil, Clock } from 'lucide-react';
import {
  CRM_API, Lead, Template, Task, errMsg, toLocalInput, fromLocalInput, toDateInput, fromDateInput, SURGERY_DATE_STAGE, SURGERY_COST_STAGE, newSurgeryCost, costInput, whatsAppUrl, telUrl,
} from '../lib/api';
import { useCrm } from '../lib/store/store';
import { Modal, Button, Field, Input, Textarea, Select, Tag, WhatsAppIcon } from './ui';

const plusHours = (h: number) => toLocalInput(new Date(Date.now() + h * 3600000));
const tomorrowAt = (hour: number) => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(hour, 0, 0, 0); return toLocalInput(d); };

/** Quick-pick chips for follow-up dates. */
export function FollowUpPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const chips = [
    { label: 'None', v: '' },
    { label: '+2 hrs', v: plusHours(2) },
    { label: 'Tomorrow 11am', v: tomorrowAt(11) },
    { label: '+3 days', v: toLocalInput(new Date(Date.now() + 3 * 86400000)) },
    { label: '+1 week', v: toLocalInput(new Date(Date.now() + 7 * 86400000)) },
  ];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button key={c.label} type="button" onClick={() => onChange(c.v)}
            className="px-2.5 py-1 rounded-lg text-[11px] border border-border-subtle text-text-secondary hover:border-gold hover:text-gold cursor-pointer">
            {c.label}
          </button>
        ))}
      </div>
      <Input type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/**
 * Mode of payment as big tap targets (Insurance / EMI / Cash). Asked in the stage-change box
 * only when a lead leaves "New"; required then if the lead has none (the server enforces it too).
 */
export function PaymentModePicker({ options, value, onChange, required }: {
  options: string[]; value: string; onChange: (v: string) => void; required?: boolean;
}) {
  const list = value && !options.includes(value) ? [...options, value] : options;
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label="Mode of payment">
      <span className="block text-[10px] text-text-muted uppercase font-medium tracking-wide">
        Mode of payment {required && <span className="text-rose-400">*</span>}
      </span>
      <div className="grid grid-cols-3 gap-2">
        {list.map((m) => {
          const on = value === m;
          return (
            <button key={m} type="button" role="radio" aria-checked={on} onClick={() => onChange(m)}
              className={'px-2 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors break-words ' +
                (on ? 'border-gold bg-gold/10 text-gold' : 'border-border-subtle text-text-secondary hover:border-gold/50 hover:text-text-primary')}>
              {m}
            </button>
          );
        })}
      </div>
      {required && !value && <span className="block text-[10px] text-text-faint">Choose how the patient will pay to move this lead.</span>}
    </div>
  );
}

/**
 * Opens the user's own WhatsApp (app on phones, WhatsApp Web / Desktop on computers) with a chat to the
 * lead's number, and notes it on the lead's timeline. The window opens first, inside the click, so
 * browsers do not block it.
 */
// export function openWhatsAppChat(lead: Pick<Lead, '_id' | 'phone'>, onLogged?: () => void) {
//   if (!lead.phone) { toast.error('No phone number on this lead'); return; }
//   window.open(whatsAppUrl(lead.phone), '_blank', 'noopener');
//   CRM_API.logActivity(lead._id, { type: 'whatsapp', message: 'Opened WhatsApp chat' }).then(() => onLogged?.()).catch(() => {});
// }

export function openWhatsAppChat(
  lead: Pick<Lead, '_id' | 'phone'>,
  onLogged?: () => void
) {
  if (!lead.phone) {
    toast.error('No phone number on this lead');
    return;
  }

  let digits = lead.phone.replace(/\D/g, '');

  if (digits.length === 10) {
    digits = '91' + digits;
  }

  window.location.href = `whatsapp://send?phone=${digits}`;

  CRM_API.logActivity(lead._id, {
    type: 'whatsapp',
    message: 'Opened WhatsApp chat'
  }).then(() => onLogged?.()).catch(() => {});
}

/** Date of surgery, asked when a lead moves to "OPD Schedule". */
export function SurgeryDateField({ value, onChange, required }: { value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <Field label="Date of surgery" required={required} hint={required && !value ? 'Choose the surgery date to move this lead.' : undefined}>
      <Input type="date" value={value} min={toDateInput(new Date())} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Surgery cost, asked when a lead moves to "IPD Done". */
export function SurgeryCostField({ value, onChange, required }: { value: string; onChange: (v: string) => void; required?: boolean }) {
  const bad = value.trim() !== '' && !(Number(value) >= 0);
  return (
    <Field label="Surgery cost (₹)" required={required}
      hint={bad ? 'Enter a valid amount.' : required && !value.trim() ? 'Enter the surgery cost to move this lead.' : undefined}>
      <Input type="number" min={0} step="1" inputMode="numeric" autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder="e.g. 45000" />
    </Field>
  );
}
/** True when the cost box blocks saving: required and empty, or not a valid amount. */
export const costBlocks = (value: string, required: boolean) => (required && !value.trim()) || (value.trim() !== '' && !(Number(value) >= 0));

// ─────────────────────────────────────────────────────────────────────────────
// Call: start + log outcome
// ─────────────────────────────────────────────────────────────────────────────

export function CallLogModal({ lead, open, onClose, onSaved, activityId, startedAt }: {
  lead: Lead; open: boolean; onClose: () => void; onSaved?: (lead: Lead) => void; activityId?: string; startedAt?: number;
}) {
  const { settings, canSetStage } = useCrm();
  const [outcome, setOutcome] = useState('Connected');
  const [minutes, setMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [surgery, setSurgery] = useState('');
  const [cost, setCost] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [direction, setDirection] = useState('outbound');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOutcome('Connected'); setNotes(''); setNewStatus(''); setPayment(lead.paymentMode || ''); setSurgery(toDateInput(lead.surgeryAt)); setCost(costInput(lead.surgeryCost)); setFollowUp(''); setDirection('outbound');
    setMinutes(startedAt ? String(Math.max(0, Math.round((Date.now() - startedAt) / 60000))) : '');
  }, [open, startedAt, lead.paymentMode, lead.surgeryAt, lead.surgeryCost]);

  // Moving the lead out of "New" (not closing it as lost) asks for the mode of payment.
  const movingCat = newStatus ? settings?.stages.find((s) => s.name === newStatus)?.category : undefined;
  const askPayment = !!newStatus && movingCat !== 'lost' && lead.leadStatus === 'New';
  const needsPayment = askPayment && !lead.paymentMode;
  // Moving to "OPD Schedule" asks for the date of surgery
  const askSurgery = newStatus === SURGERY_DATE_STAGE && lead.leadStatus !== SURGERY_DATE_STAGE;
  const needsSurgery = askSurgery && !lead.surgeryAt;
  // Moving to "IPD Done" asks for the surgery cost
  const askCost = newStatus === SURGERY_COST_STAGE && lead.leadStatus !== SURGERY_COST_STAGE;
  const needsCost = askCost && (lead.surgeryCost === null || lead.surgeryCost === undefined);

  const save = async () => {
    setSaving(true);
    try {
      const res = await CRM_API.logCall(lead._id, {
        outcome,
        duration: outcome === 'Connected' ? Math.round(parseFloat(minutes || '0') * 60) : 0,
        notes, direction,
        newStatus: newStatus || undefined,
        paymentMode: askPayment && payment && payment !== lead.paymentMode ? payment : undefined,
        surgeryAt: askSurgery && surgery && surgery !== toDateInput(lead.surgeryAt) ? fromDateInput(surgery) : undefined,
        surgeryCost: askCost ? newSurgeryCost(cost, lead.surgeryCost) : undefined,
        nextFollowUpAt: fromLocalInput(followUp),
        activityId,
      });
      toast.success('Call logged');
      onSaved?.(res.lead);
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally { setSaving(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Log call — ${lead.name}`} subtitle={lead.phone} icon={<Phone className="w-4 h-4" />}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} disabled={(needsPayment && !payment) || (needsSurgery && !surgery) || (askCost && costBlocks(cost, needsCost))} onClick={save}>Save call</Button></>}>
      <div className="space-y-4">
        <Field label="Outcome" required>
          <div className="flex flex-wrap gap-1.5">
            {(settings?.meta.callOutcomes || []).filter((o) => o !== 'Initiated').map((o) => (
              <button key={o} type="button" onClick={() => setOutcome(o)}
                className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${outcome === o ? 'bg-gold text-bg-primary border-gold font-semibold' : 'border-border-subtle text-text-secondary hover:border-gold'}`}>
                {o}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Direction">
            <Select value={direction} onChange={(e) => setDirection(e.target.value)} options={[{ value: 'outbound', label: 'Outgoing' }, { value: 'inbound', label: 'Incoming' }]} />
          </Field>
          <Field label="Duration (minutes)">
            <Input type="number" min={0} step="0.5" value={minutes} disabled={outcome !== 'Connected'} onChange={(e) => setMinutes(e.target.value)} placeholder="e.g. 3" />
          </Field>
        </div>
        <Field label="Call notes">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was discussed? Eye problem, budget, insurance, next step..." />
        </Field>
        <Field label="Move to stage">
          <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} placeholder={`Keep "${lead.leadStatus}"`}
            options={(settings?.stages || []).map((s) => s.name).filter((n) => n !== lead.leadStatus && canSetStage(lead.leadStatus, n))} />
        </Field>
        {askPayment && <PaymentModePicker options={settings?.paymentModes || []} value={payment} onChange={setPayment} required={needsPayment} />}
        {askSurgery && <SurgeryDateField value={surgery} onChange={setSurgery} required={needsSurgery} />}
        {askCost && <SurgeryCostField value={cost} onChange={setCost} required={needsCost} />}
        <Field label="Next follow-up">
          <FollowUpPicker value={followUp} onChange={setFollowUp} />
        </Field>
      </div>
    </Modal>
  );
}

/** Starts a call (cloud telephony or phone dialer) and opens the outcome form. */
export function useCallFlow(onSaved?: (lead: Lead) => void) {
  const { settings } = useCrm();
  const [state, setState] = useState<{ lead: Lead; activityId?: string; startedAt: number } | null>(null);
  const cloudCalling = !!settings?.meta?.integrations?.telephony?.enabled;

  const startCall = async (lead: Lead) => {
    // No cloud calling: open the phone's dial pad right inside the click (no server round trip,
    // so phones never block it and it opens at once). The outcome is logged later with "Log activity".
    if (!cloudCalling) {
      window.location.href = telUrl(lead.phone);
      return;
    }
    try {
      const r = await CRM_API.initiateCall(lead._id);
      if (r.provider === 'dialer') {
        // Phone dialer: only open the keypad. The outcome can be logged later with "Log a past call".
        window.location.href = telUrl(lead.phone);
        return;
      }
      toast.success('Connecting… your phone will ring first');
      setState({ lead, activityId: r.activityId, startedAt: Date.now() });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const modal = state ? (
    <CallLogModal open lead={state.lead} activityId={state.activityId} startedAt={state.startedAt}
      onClose={() => setState(null)} onSaved={onSaved} />
  ) : null;

  return { startCall, callModal: modal, logCallFor: (lead: Lead) => setState({ lead, startedAt: 0 }) };
}

// ─────────────────────────────────────────────────────────────────────────────
// WhatsApp / Email / SMS
// ─────────────────────────────────────────────────────────────────────────────

const fill = (body: string, lead: Lead, agent: string) => body
  .replace(/\{\{\s*first_name\s*\}\}/g, lead.name.split(' ')[0])
  .replace(/\{\{\s*name\s*\}\}/g, lead.name)
  .replace(/\{\{\s*phone\s*\}\}/g, lead.phone)
  .replace(/\{\{\s*city\s*\}\}/g, lead.city || '')
  .replace(/\{\{\s*company\s*\}\}/g, lead.company || '')
  .replace(/\{\{\s*disease\s*\}\}/g, lead.diseaseName || lead.service || '')
  .replace(/\{\{\s*hospital\s*\}\}/g, lead.hospitalName || '')
  .replace(/\{\{\s*doctor\s*\}\}/g, lead.doctorName || '')
  .replace(/\{\{\s*appointment\s*\}\}/g, lead.appointmentAt ? new Date(lead.appointmentAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
  .replace(/\{\{\s*agent\s*\}\}/g, agent);

export function MessageModal({ lead, channel, open, onClose, onSent }: {
  lead: Lead; channel: 'whatsapp' | 'email' | 'sms'; open: boolean; onClose: () => void; onSent?: () => void;
}) {
  const { user } = useCrm();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const agent = user?.name || user?.username || '';

  useEffect(() => {
    if (!open) return;
    setTemplateId(''); setSubject(''); setMessage('');
    CRM_API.listTemplates(channel).then(setTemplates).catch(() => setTemplates([]));
  }, [open, channel]);

  const pickTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates.find((x) => x._id === id);
    if (t) { setMessage(fill(t.body, lead, agent)); setSubject(fill(t.subject || '', lead, agent)); }
  };

  const send = async () => {
    if (!message.trim()) return toast.error('Write a message first');
    setSending(true);
    try {
      if (channel === 'whatsapp') {
        // Open the tab now, inside the click: opening it after the server replies gets blocked as a pop-up
        const win = window.open('', '_blank');
        let r: { sent: boolean; link: string | null };
        try { r = await CRM_API.sendWhatsApp(lead._id, { message }); } catch (err) { win?.close(); throw err; }
        if (r.link && win) win.location.href = r.link;
        else if (r.link) window.open(r.link, '_blank');
        else win?.close();
        toast.success(r.sent ? 'WhatsApp sent' : 'Opened WhatsApp — logged on timeline');
      } else if (channel === 'email') {
        if (!subject.trim()) { setSending(false); return toast.error('Subject is required'); }
        const r = await CRM_API.sendEmail(lead._id, { subject, message });
        if (r.link) window.location.href = r.link;
        toast.success(r.sent ? 'Email sent' : 'Opened mail app — logged on timeline');
      } else {
        await CRM_API.logActivity(lead._id, { type: 'sms', message });
        window.location.href = `sms:${lead.phone}?body=${encodeURIComponent(message)}`;
        toast.success('SMS logged');
      }
      onSent?.();
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally { setSending(false); }
  };

  const title = { whatsapp: 'WhatsApp', email: 'Email', sms: 'SMS' }[channel];
  const Icon = channel === 'email' ? Mail : channel === 'whatsapp' ? WhatsAppIcon : MessageCircle;

  return (
    <Modal open={open} onClose={onClose} title={`${title} — ${lead.name}`} subtitle={channel === 'email' ? lead.email : lead.phone} icon={<Icon className="w-4 h-4" />}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={sending} onClick={send}>Send {title}</Button></>}>
      <div className="space-y-4">
        <Field label="Template" hint={templates.length ? undefined : 'No templates yet — create them in Settings → Templates'}>
          <Select value={templateId} onChange={(e) => pickTemplate(e.target.value)} placeholder="Write a custom message"
            options={templates.map((t) => ({ value: t._id, label: t.name }))} />
        </Field>
        {channel === 'email' && (
          <Field label="Subject" required><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        )}
        <Field label="Message" required hint="Placeholders: {{name}} {{first_name}} {{city}} {{disease}} {{hospital}} {{doctor}} {{appointment}} {{agent}}">
          <Textarea rows={7} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={`Hi ${lead.name.split(' ')[0]}, ...`} />
        </Field>
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Task / follow-up
// ─────────────────────────────────────────────────────────────────────────────

export function TaskModal({ open, onClose, onSaved, lead, task }: {
  open: boolean; onClose: () => void; onSaved?: () => void; lead?: Pick<Lead, '_id' | 'name' | 'assignedUser'> | null; task?: Task | null;
}) {
  const { settings, users, isManager, user } = useCrm();
  const [form, setForm] = useState({ title: '', type: 'Follow Up', dueAt: '', priority: 'Medium', description: '', assignedUser: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (task) {
      setForm({
        title: task.title, type: task.type, dueAt: toLocalInput(task.dueAt), priority: task.priority,
        description: task.description || '', assignedUser: task.assignedUser?._id || '',
      });
    } else {
      setForm({
        title: lead ? `Follow up with ${lead.name}` : '', type: 'Follow Up', dueAt: tomorrowAt(11), priority: 'Medium', description: '',
        assignedUser: (lead?.assignedUser as string) || user?._id || '',
      });
    }
  }, [open, task, lead, user]);

  const save = async () => {
    if (!form.dueAt) return toast.error('Pick a due date');
    setSaving(true);
    try {
      const body = {
        title: form.title, type: form.type, description: form.description, priority: form.priority,
        dueAt: fromLocalInput(form.dueAt) as string,
        ...(isManager && form.assignedUser ? { assignedUser: form.assignedUser } : {}),
      };
      if (task) await CRM_API.updateTask(task._id, body);
      else await CRM_API.createTask({ ...body, lead: lead?._id || null });
      toast.success(task ? 'Task updated' : 'Follow-up scheduled');
      onSaved?.();
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally { setSaving(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={task ? 'Edit task' : 'Schedule follow-up'} subtitle={lead?.name || task?.lead?.name} icon={<CalendarPlus className="w-4 h-4" />}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={save}>{task ? 'Save' : 'Schedule'}</Button></>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Title" className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} options={settings?.meta.taskTypes || ['Follow Up']} /></Field>
        <Field label="Priority"><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} options={['Low', 'Medium', 'High']} /></Field>
        <Field label="Due" required className="sm:col-span-2"><FollowUpPicker value={form.dueAt} onChange={(v) => setForm({ ...form, dueAt: v })} /></Field>
        {isManager && (
          <Field label="Assign to" className="sm:col-span-2">
            <Select value={form.assignedUser} onChange={(e) => setForm({ ...form, assignedUser: e.target.value })} placeholder="Lead owner"
              options={users.map((u) => ({ value: u._id, label: u.name || u.username }))} />
          </Field>
        )}
        <Field label="Notes" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Create / edit lead
// ─────────────────────────────────────────────────────────────────────────────

const emptyLead = {
  name: '', phone: '', alternatePhone: '', email: '', city: '', state: '', address: '', age: '', gender: '',
  source: 'Meta Ads', service: '', referralAgent: '', campaignName: '', priority: 'Medium', dealValue: '',
  diseaseCategory: '', diseaseName: '', appointmentType: '', appointmentAt: '', paymentMode: '', insuranceProvider: '',
  hospitalName: '', doctorName: '', surgeryAt: '', surgeryCost: '',
  tags: [] as string[], assignedUser: '', nextFollowUpAt: '', customFields: {} as Record<string, string>,
};
type LeadForm = typeof emptyLead;

/** 10-digit Indian mobile number; "+91", a leading 0, spaces and dashes are ignored. */
const isTenDigitPhone = (raw: string) => {
  let d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10;
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const leadToForm = (lead: Lead): LeadForm => ({
  name: lead.name, phone: lead.phone, alternatePhone: lead.alternatePhone || '', email: lead.email || '',
  city: lead.city || '', state: lead.state || '', address: lead.address || '',
  age: lead.age ? String(lead.age) : '', gender: lead.gender || '',
  source: lead.source, service: lead.service || '', referralAgent: lead.referralAgent || '', campaignName: lead.campaignName || '',
  priority: lead.priority || 'Medium', dealValue: lead.dealValue ? String(lead.dealValue) : '',
  diseaseCategory: lead.diseaseCategory || '', diseaseName: lead.diseaseName || '',
  appointmentType: lead.appointmentType || '', appointmentAt: toLocalInput(lead.appointmentAt),
  paymentMode: lead.paymentMode || '', insuranceProvider: lead.insuranceProvider || '',
  hospitalName: lead.hospitalName || '', doctorName: lead.doctorName || '', surgeryAt: toLocalInput(lead.surgeryAt), surgeryCost: costInput(lead.surgeryCost),
  tags: lead.tags || [], assignedUser: (lead.assignedUser as string) || '', nextFollowUpAt: toLocalInput(lead.nextFollowUpAt),
  customFields: { ...(lead.customFields || {}) },
});

/** Same keyword rules as the backend: guesses the disease category from the service asked about. */
const guessCategory = (service: string, categories: string[]) => {
  const rules: [RegExp, string][] = [
    [/kala\s*motiya|glaucoma/i, 'GLAUCOMA'],
    [/lasik|smile|prk|icl|contoura|refractive/i, 'REFRACTIVE'],
    [/cataract|motiya|phaco/i, 'CATARACT'],
    [/retina|diabetic/i, 'RETINA'],
    [/cornea|keratoconus/i, 'CORNEA'],
    [/oculoplast|ptosis|eyelid/i, 'OCULOPLASTY'],
    [/squint|paediatric|pediatric/i, 'PAEDIATRIC & SQUINT'],
    [/examination|comprehensive|preventive/i, 'GENERAL EYE CARE'],
  ];
  const hit = rules.find(([re]) => re.test(service))?.[1];
  return hit && categories.includes(hit) ? hit : '';
};

/** Keeps a saved value selectable even if it was removed from Settings. */
const withCurrent = (list: string[] | undefined, current: string) =>
  Array.from(new Set([...(list || []), ...(current ? [current] : [])]));

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-gold border-b border-border-subtle pb-1.5">{title}</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
    </section>
  );
}

export function LeadFormModal({ open, onClose, onSaved, lead }: { open: boolean; onClose: () => void; onSaved?: (l: Lead) => void; lead?: Lead | null }) {
  const { settings, users, isManager } = useCrm();
  const [form, setForm] = useState<LeadForm>(emptyLead);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTagInput('');
    setForm(lead ? leadToForm(lead) : emptyLead);
  }, [open, lead]);

  const set = <K extends keyof LeadForm>(k: K, v: LeadForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const addTag = (t: string) => { const x = t.trim(); if (x && !form.tags.includes(x)) set('tags', [...form.tags, x]); setTagInput(''); };

  const catalog = useMemo(() => settings?.diseaseCatalog || [], [settings]);
  const categories = catalog.map((g) => g.category);
  const diseaseOptions = catalog.find((g) => g.category === form.diseaseCategory)?.diseases || [];
  const doctors = (settings?.doctors || []).filter((d) => !form.hospitalName || !d.hospital || d.hospital === form.hospitalName);
  const needsInsurer = /insurance/i.test(form.paymentMode);
  const isNew = !lead;

  const pickService = (service: string) => setForm((f) => ({
    ...f, service,
    diseaseCategory: f.diseaseCategory || guessCategory(service, categories),
  }));
  const pickCategory = (diseaseCategory: string) => setForm((f) => ({
    ...f, diseaseCategory,
    // Clear the disease if it does not belong to the new category
    diseaseName: catalog.find((g) => g.category === diseaseCategory)?.diseases.includes(f.diseaseName) ? f.diseaseName : '',
  }));

  const save = async () => {
    if (!form.name.trim() || !form.phone.trim()) return toast.error('Name and phone are required');
    // New leads only: an old lead can still be edited without these
    if (isNew && !isTenDigitPhone(form.phone)) return toast.error('Phone number must be 10 digits');
    if (isNew && form.alternatePhone.trim() && !isTenDigitPhone(form.alternatePhone)) return toast.error('Alternate number must be 10 digits');
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) return toast.error('Enter a valid email');
    if (!form.city.trim()) return toast.error('City is required');
    if (isNew && !form.hospitalName.trim()) return toast.error('Hospital name is required');
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: form.name, phone: form.phone, alternatePhone: form.alternatePhone, email: form.email,
        city: form.city, state: form.state, address: form.address, age: form.age, gender: form.gender,
        source: form.source, service: form.service, referralAgent: form.referralAgent, campaignName: form.campaignName,
        priority: form.priority, dealValue: Number(form.dealValue) || 0,
        diseaseCategory: form.diseaseCategory, diseaseName: form.diseaseName,
        appointmentType: form.appointmentType, appointmentAt: fromLocalInput(form.appointmentAt),
        paymentMode: form.paymentMode, insuranceProvider: needsInsurer ? form.insuranceProvider : '',
        hospitalName: form.hospitalName, doctorName: form.doctorName, surgeryAt: fromLocalInput(form.surgeryAt),
        surgeryCost: form.surgeryCost.trim() === '' ? null : Number(form.surgeryCost) || 0,
        tags: form.tags, customFields: form.customFields,
      };
      if (!isManager) { delete body.dealValue; delete body.insuranceProvider; }
      let saved: Lead;
      // On edit, send the follow-up only when it was changed (the picker drops seconds, so compare at minute level)
      if (!lead || form.nextFollowUpAt !== toLocalInput(lead.nextFollowUpAt)) body.nextFollowUpAt = fromLocalInput(form.nextFollowUpAt);
      if (lead) {
        saved = await CRM_API.updateLead(lead._id, body as Partial<Lead>);
      } else {
        if (isManager && form.assignedUser) body.assignedUser = form.assignedUser;
        saved = await CRM_API.createLead(body as Partial<Lead>);
      }
      toast.success(lead ? 'Lead updated' : `Lead "${saved.name}" added${saved.assignedTo ? ` → ${saved.assignedTo}` : ''}`);
      onSaved?.(saved);
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally { setSaving(false); }
  };

  const tagSuggestions = useMemo(() => (settings?.tags || []).filter((t) => !form.tags.includes(t)), [settings, form.tags]);

  return (
    <Modal open={open} onClose={onClose} size="lg" title={lead ? 'Edit patient lead' : 'Add patient lead'}
      subtitle={lead?.leadCode || 'Eye consultation enquiry'} icon={lead ? <Pencil className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={save}>{lead ? 'Save changes' : 'Add lead'}</Button></>}>
      <div className="space-y-6">
        <FormSection title="Patient details">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Rajesh Kumar" /></Field>
          <Field label="Phone" required error={isNew && form.phone && !isTenDigitPhone(form.phone) ? 'Enter a 10-digit mobile number' : undefined}>
            <Input type="tel" inputMode="numeric" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="e.g. 9876543210" />
          </Field>
          <div className="grid grid-cols-2 gap-4 min-w-0">
            <Field label="Age"><Input type="number" min={0} max={120} value={form.age} onChange={(e) => set('age', e.target.value)} placeholder="e.g. 45" /></Field>
            <Field label="Gender"><Select value={form.gender} onChange={(e) => set('gender', e.target.value)} placeholder="—" options={['Male', 'Female', 'Other']} /></Field>
          </div>
          <Field label="Alternate number" error={isNew && form.alternatePhone && !isTenDigitPhone(form.alternatePhone) ? 'Enter a 10-digit mobile number' : undefined}><Input type="tel" inputMode="numeric" value={form.alternatePhone} onChange={(e) => set('alternatePhone', e.target.value)} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="e.g. patient@gmail.com" /></Field>
          <Field label="City" required><Input value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="e.g. Delhi" /></Field>
          <Field label="State"><Input value={form.state} onChange={(e) => set('state', e.target.value)} /></Field>
          <Field label="Address"><Input value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
        </FormSection>

        <FormSection title="Enquiry">
          <Field label="Lead source"><Select value={form.source} onChange={(e) => set('source', e.target.value)} options={withCurrent(settings?.sources, form.source)} /></Field>
          <Field label="Service interested in">
            <Select value={form.service} onChange={(e) => pickService(e.target.value)} placeholder="—" options={withCurrent(settings?.services, form.service)} />
          </Field>
          <Field label="Referral agent"><Input value={form.referralAgent} onChange={(e) => set('referralAgent', e.target.value)} placeholder="Who referred this patient?" /></Field>
          <Field label="Priority"><Select value={form.priority} onChange={(e) => set('priority', e.target.value)} options={settings?.meta.priorities || ['Low', 'Medium', 'High', 'Hot']} /></Field>
          <Field label="Campaign / remark" className="sm:col-span-2"><Input value={form.campaignName} onChange={(e) => set('campaignName', e.target.value)} /></Field>
        </FormSection>

        <FormSection title="Disease">
          <Field label="Disease category">
            <Select value={form.diseaseCategory} onChange={(e) => pickCategory(e.target.value)} placeholder="Select category" options={withCurrent(categories, form.diseaseCategory)} />
          </Field>
          <Field label="Name of the disease" hint={!form.diseaseCategory ? 'Pick a category first' : undefined}>
            {form.diseaseCategory && diseaseOptions.length === 0 ? (
              <Input value={form.diseaseName} onChange={(e) => set('diseaseName', e.target.value)} placeholder="Type the disease / procedure" />
            ) : (
              <Select value={form.diseaseName} disabled={!form.diseaseCategory} onChange={(e) => set('diseaseName', e.target.value)}
                placeholder="Select disease" options={withCurrent(diseaseOptions, form.diseaseName)} />
            )}
          </Field>
        </FormSection>

        <FormSection title="Appointment & payment">
          <Field label="Type of appointment">
            <Select value={form.appointmentType} onChange={(e) => set('appointmentType', e.target.value)} placeholder="—" options={withCurrent(settings?.appointmentTypes, form.appointmentType)} />
          </Field>
          <Field label="Date of appointment"><Input type="datetime-local" value={form.appointmentAt} onChange={(e) => set('appointmentAt', e.target.value)} /></Field>
          <Field label="Mode of payment">
            <Select value={form.paymentMode} onChange={(e) => set('paymentMode', e.target.value)} placeholder="—" options={withCurrent(settings?.paymentModes, form.paymentMode)} />
          </Field>
          {isManager && (<>
          {needsInsurer ? (
            <Field label="Insurance company / TPA"><Input value={form.insuranceProvider} onChange={(e) => set('insuranceProvider', e.target.value)} placeholder="e.g. Star Health" /></Field>
          ) : (
            <Field label="Estimated value (₹)"><Input type="number" min={0} value={form.dealValue} onChange={(e) => set('dealValue', e.target.value)} placeholder="Treatment cost" /></Field>
          )}
          {needsInsurer && (
            <Field label="Estimated value (₹)"><Input type="number" min={0} value={form.dealValue} onChange={(e) => set('dealValue', e.target.value)} placeholder="Treatment cost" /></Field>
          )}
          </>)}
        </FormSection>

        <FormSection title="Doctor details">
          <Field label="Name of hospital" required={isNew}>
            <Input list="lead-hospitals" value={form.hospitalName} onChange={(e) => set('hospitalName', e.target.value)} placeholder="Partner hospital" />
            <datalist id="lead-hospitals">{(settings?.hospitals || []).map((h) => <option key={h} value={h} />)}</datalist>
          </Field>
          <Field label="Name of doctor">
            <Input list="lead-doctors" value={form.doctorName} onChange={(e) => set('doctorName', e.target.value)} placeholder="e.g. Dr. Sharma" />
            <datalist id="lead-doctors">{doctors.map((d) => <option key={`${d.name}-${d.hospital}`} value={d.name}>{d.speciality || d.hospital}</option>)}</datalist>
          </Field>
          <Field label="Date of surgery"><Input type="datetime-local" value={form.surgeryAt} onChange={(e) => set('surgeryAt', e.target.value)} /></Field>
          <Field label="Surgery cost (₹)"><Input type="number" min={0} value={form.surgeryCost} onChange={(e) => set('surgeryCost', e.target.value)} placeholder="Filled at IPD Done" /></Field>
        </FormSection>

        <FormSection title={lead ? 'Follow-up & tags' : 'Assignment & follow-up'}>
          {!lead && isManager && (
            <Field label="Assign to" hint="Leave empty to use auto-assignment rules">
              <Select value={form.assignedUser} onChange={(e) => set('assignedUser', e.target.value)} placeholder="Auto / unassigned"
                options={users.map((u) => ({ value: u._id, label: u.name || u.username }))} />
            </Field>
          )}
          <Field label={lead ? 'Next follow-up' : 'First follow-up'} className={!lead && isManager ? '' : 'sm:col-span-2'}
            hint={lead ? 'Changing this moves the pending follow-up; clearing it cancels it' : undefined}>
            <FollowUpPicker value={form.nextFollowUpAt} onChange={(v) => set('nextFollowUpAt', v)} />
          </Field>

          <Field label="Tags" className="sm:col-span-2">
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {form.tags.map((t) => <Tag key={t} onRemove={() => set('tags', form.tags.filter((x) => x !== t))}>{t}</Tag>)}
              </div>
              <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="Type a tag and press Enter"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(tagInput); } }} />
              {tagSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tagSuggestions.map((t) => (
                    <button key={t} type="button" onClick={() => addTag(t)} className="text-[10px] px-2 py-0.5 rounded-md border border-dashed border-border-subtle text-text-muted hover:text-gold hover:border-gold cursor-pointer">+ {t}</button>
                  ))}
                </div>
              )}
            </div>
          </Field>

          {(settings?.customFields || []).map((cf) => (
            <Field key={cf.key} label={cf.label}>
              {cf.type === 'select' ? (
                <Select value={form.customFields[cf.key] || ''} placeholder="—" options={cf.options}
                  onChange={(e) => set('customFields', { ...form.customFields, [cf.key]: e.target.value })} />
              ) : (
                <Input type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'} value={form.customFields[cf.key] || ''}
                  onChange={(e) => set('customFields', { ...form.customFields, [cf.key]: e.target.value })} />
              )}
            </Field>
          ))}
        </FormSection>
      </div>
    </Modal>
  );
}

/** Compact row of channel buttons used in tables and cards. */
export function QuickContact({ lead, onCall, onWhatsApp, className }: { lead: Lead; onCall: (l: Lead) => void; onWhatsApp: (l: Lead) => void; className?: string }) {
  return (
    <div className={`flex items-center gap-1 ${className || ''}`} onClick={(e) => e.stopPropagation()}>
      <button title="Call" onClick={() => onCall(lead)} className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"><Phone className="w-3.5 h-3.5" /></button>
      <button title={`Open WhatsApp chat with ${lead.phone}`} onClick={() => onWhatsApp(lead)} className="p-1.5 rounded-lg text-[#25D366] hover:bg-[#25D366]/10 cursor-pointer"><WhatsAppIcon className="w-4 h-4" /></button>
    </div>
  );
}

export function FollowUpLabel({ at }: { at?: string | null }) {
  if (!at) return <span className="text-text-faint text-xs">—</span>;
  const d = new Date(at);
  const overdue = d.getTime() < Date.now();
  const today = d.toDateString() === new Date().toDateString();
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${overdue ? 'text-rose-400 font-medium' : today ? 'text-amber-400' : 'text-text-secondary'}`}>
      <Clock className="w-3 h-3" />
      {d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
    </span>
  );
}
