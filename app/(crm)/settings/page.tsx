'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus, Trash2, ArrowUp, ArrowDown, Save, Pencil, CheckCircle2, XCircle, Copy, Upload, Download,
  Workflow, Eye, Tags, ListPlus, Shuffle, MessageSquareText, Plug, ShieldCheck, ArrowDownUp,
} from 'lucide-react';
import { CRM_API, Settings, LeadFilters, OfficeNetwork, Stage, CustomField, Template, DiseaseGroup, Doctor, errMsg, BACKEND_BASE_URL } from '../../../lib/api';
import { useCrm, useAppDispatch } from '../../../lib/store/store';
import { setSettings } from '../../../lib/store/slices/crmSlice';
import { Button, Card, Field, Input, Select, Textarea, Modal, Tag, Empty, cx } from '../../../components/ui';

type TabKey = 'pipeline' | 'eyecare' | 'lists' | 'fields' | 'assign' | 'templates' | 'integrations' | 'network' | 'data';

type SettingsTab = { value: TabKey; label: string; short: string; hint: string; icon: React.ElementType };
const SETTINGS_TABS: SettingsTab[] = [
  { value: 'pipeline', label: 'Pipeline stages', short: 'Pipeline', hint: 'Order, colour and type of each stage', icon: Workflow },
  { value: 'eyecare', label: 'Eye care', short: 'Eye care', hint: 'Diseases, doctors, hospitals and appointment types', icon: Eye },
  { value: 'lists', label: 'Sources & tags', short: 'Sources & tags', hint: 'Lead sources, tags and lost reasons', icon: Tags },
  { value: 'fields', label: 'Custom fields', short: 'Custom fields', hint: 'Extra details to keep on every lead', icon: ListPlus },
  { value: 'assign', label: 'Lead distribution', short: 'Distribution', hint: 'Share new leads between agents in turn', icon: Shuffle },
  { value: 'templates', label: 'Templates', short: 'Templates', hint: 'Ready-made WhatsApp, SMS and email messages', icon: MessageSquareText },
  { value: 'integrations', label: 'Integrations', short: 'Integrations', hint: 'Meta Lead Ads and website forms', icon: Plug },
  { value: 'network', label: 'Office network', short: 'Office network', hint: 'Let agents use the CRM only from the office', icon: ShieldCheck },
  { value: 'data', label: 'Import / Export', short: 'Import / Export', hint: 'Bring leads in from CSV or download them', icon: ArrowDownUp },
];

// Tabs that save on their own, so the shared "Save settings" bar is hidden on them
const SELF_SAVING: TabKey[] = ['templates', 'integrations', 'network', 'data'];

function ListEditor({ label, items, onChange, placeholder }: { label: string; items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [val, setVal] = useState('');
  const add = () => { const v = val.trim(); if (v && !items.includes(v)) onChange([...items, v]); setVal(''); };
  return (
    <Card title={label}>
      <div className="flex gap-2 mb-3">
        <Input value={val} onChange={(e) => setVal(e.target.value)} placeholder={placeholder} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button onClick={add}><Plus className="w-4 h-4" /></Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((i) => <Tag key={i} onRemove={() => onChange(items.filter((x) => x !== i))}>{i}</Tag>)}
        {!items.length && <span className="text-xs text-text-faint">None yet</span>}
      </div>
    </Card>
  );
}

/** One disease category with its list of diseases / procedures. */
function DiseaseGroupEditor({ group, onChange, onRemove }: { group: DiseaseGroup; onChange: (g: DiseaseGroup) => void; onRemove: () => void }) {
  const [val, setVal] = useState('');
  const add = () => {
    const v = val.trim().toUpperCase();
    if (v && !group.diseases.includes(v)) onChange({ ...group, diseases: [...group.diseases, v] });
    setVal('');
  };
  return (
    <div className="bg-bg-primary/30 border border-border-faint rounded-xl p-3 space-y-3">
      <div className="flex items-center gap-2">
        <Input className="flex-1 font-semibold" value={group.category} onChange={(e) => onChange({ ...group, category: e.target.value.toUpperCase() })} aria-label="Category name" />
        <span className="text-[11px] text-text-muted whitespace-nowrap">{group.diseases.length} items</span>
        <Button size="sm" variant="ghost" aria-label="Remove category" className="hover:!text-rose-400" onClick={onRemove}><Trash2 className="w-3.5 h-3.5" /></Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {group.diseases.map((d) => <Tag key={d} onRemove={() => onChange({ ...group, diseases: group.diseases.filter((x) => x !== d) })}>{d}</Tag>)}
        {!group.diseases.length && <span className="text-xs text-text-faint">No diseases yet</span>}
      </div>
      <div className="flex gap-2">
        <Input value={val} onChange={(e) => setVal(e.target.value)} placeholder="Add disease / procedure, e.g. SMILE BOTH"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button onClick={add}><Plus className="w-4 h-4" /></Button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const dispatch = useAppDispatch();
  const { settings: stored, users, isAdmin, isManager } = useCrm();
  const [tab, setTab] = useState<TabKey>('pipeline');
  const [s, setS] = useState<Settings | null>(stored);
  const [originalNames, setOriginalNames] = useState<string[]>(stored?.stages.map((x) => x.name) || []);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    CRM_API.getSettings().then((x) => { setS(x); setOriginalNames(x.stages.map((st) => st.name)); dispatch(setSettings(x)); }).catch(() => {});
  }, [dispatch]);

  if (!isManager) return <Empty title="Only managers and admins can open settings." />;
  if (!s) return null;

  const save = async () => {
    setSaving(true);
    try {
      // Detect renamed stages by position so existing leads move with them
      const renames = s.stages.map((st, i) => ({ from: originalNames[i], to: st.name })).filter((r) => r.from && r.from !== r.to && !s.stages.some((x) => x.name === r.from));
      const saved = await CRM_API.saveSettings({
        companyName: s.companyName, stages: s.stages, sources: s.sources, tags: s.tags, lostReasons: s.lostReasons,
        customFields: s.customFields, autoAssign: { enabled: s.autoAssign.enabled, userIds: s.autoAssign.userIds.map(String) }, renames,
        diseaseCatalog: (s.diseaseCatalog || []).filter((g) => g.category.trim()),
        services: s.services || [], appointmentTypes: s.appointmentTypes || [], paymentModes: s.paymentModes || [],
        hospitals: s.hospitals || [], doctors: (s.doctors || []).filter((d) => d.name.trim()),
      });
      const fresh = await CRM_API.getSettings();
      setS(fresh); setOriginalNames(fresh.stages.map((x) => x.name)); dispatch(setSettings(fresh));
      toast.success('Settings saved');
      void saved;
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  const setStage = (i: number, patch: Partial<Stage>) => setS({ ...s, stages: s.stages.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const moveStage = (i: number, d: number) => {
    const arr = [...s.stages]; const j = i + d; if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    const names = [...originalNames]; [names[i], names[j]] = [names[j], names[i]];
    setOriginalNames(names); setS({ ...s, stages: arr });
  };
  const catalog = s.diseaseCatalog || [];
  const setGroup = (i: number, g: DiseaseGroup) => setS({ ...s, diseaseCatalog: catalog.map((x, j) => (j === i ? g : x)) });
  const doctors = s.doctors || [];
  const setDoctor = (i: number, patch: Partial<Doctor>) => setS({ ...s, doctors: doctors.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const setField = (i: number, patch: Partial<CustomField>) => setS({ ...s, customFields: s.customFields.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  const saveBar = isAdmin && !SELF_SAVING.includes(tab) && (
    <div className="sticky bottom-0 z-10 -mx-4 px-4 py-3 bg-bg-primary/90 backdrop-blur-md border-t border-border-subtle sm:static sm:mx-0 sm:p-0 sm:bg-transparent sm:backdrop-blur-none sm:border-0 flex justify-end">
      <Button variant="primary" className="w-full sm:w-auto" loading={saving} onClick={save}><Save className="w-4 h-4" />Save settings</Button>
    </div>
  );

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Every section is always visible: icon over name, 9 in a row on laptops, 5 per row on tablets, 3 on phones */}
      <div role="tablist" aria-label="Settings sections"
        className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1 p-1 rounded-2xl bg-card-bg border border-border-subtle shadow-sm">
        {SETTINGS_TABS.map((t) => {
          const Icon = t.icon; const on = t.value === tab;
          return (
            <button key={t.value} type="button" role="tab" aria-selected={on} title={`${t.label}: ${t.hint}`} onClick={() => setTab(t.value)}
              className={cx('group flex min-w-0 flex-col items-center justify-center gap-1 px-1.5 py-1.5 rounded-xl text-[12px] leading-tight text-center cursor-pointer transition-all duration-150',
                on ? 'bg-gold text-bg-primary shadow-md shadow-gold/25 font-semibold' : 'text-text-secondary hover:text-text-primary hover:bg-card-bg-hover')}>
              <span className={cx('flex h-6 w-6 items-center justify-center rounded-md transition-colors',
                on ? 'bg-white/20' : 'bg-bg-primary/60 border border-border-faint text-text-muted group-hover:text-gold group-hover:border-gold/30')}>
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="w-full truncate">{t.short}</span>
            </button>
          );
        })}
      </div>
      <p className="-mt-2 px-1 text-xs text-text-muted">{SETTINGS_TABS.find((t) => t.value === tab)?.hint}</p>
      {!isAdmin && !SELF_SAVING.includes(tab) && <p className="text-xs text-amber-400">Only admins can change these settings.</p>}

      {tab === 'pipeline' && (
        <Card title="Stages" action={<Button size="sm" onClick={() => { setS({ ...s, stages: [...s.stages, { name: 'New stage', color: '#64748B', category: 'open' }] }); setOriginalNames([...originalNames, '']); }}><Plus className="w-3.5 h-3.5" />Add stage</Button>}>
          <p className="text-xs mb-4">Order matters: open stages show left-to-right on the pipeline board. <b>Won</b> stages count as conversions (and are reported to Meta). <b>Lost</b> stages ask for a reason. Renaming a stage moves its leads too.</p>
          <div className="space-y-2">
            {s.stages.map((st, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 bg-bg-primary/30 border border-border-faint rounded-xl p-2">
                <input type="color" value={st.color} onChange={(e) => setStage(i, { color: e.target.value })} className="w-9 h-9 rounded-lg bg-transparent cursor-pointer" aria-label="Stage colour" />
                <Input className="flex-1 min-w-0 basis-[calc(100%-3rem)] sm:basis-auto sm:min-w-40" value={st.name} onChange={(e) => setStage(i, { name: e.target.value })} />
                <Select className="flex-1 sm:flex-none sm:w-32" value={st.category} onChange={(e) => setStage(i, { category: e.target.value as Stage['category'] })} options={[{ value: 'open', label: 'Open' }, { value: 'won', label: 'Won' }, { value: 'lost', label: 'Lost' }]} />
                <Button size="sm" variant="ghost" aria-label="Move up" onClick={() => moveStage(i, -1)}><ArrowUp className="w-3.5 h-3.5" /></Button>
                <Button size="sm" variant="ghost" aria-label="Move down" onClick={() => moveStage(i, 1)}><ArrowDown className="w-3.5 h-3.5" /></Button>
                <Button size="sm" variant="ghost" aria-label="Remove stage" className="hover:!text-rose-400" onClick={() => { setS({ ...s, stages: s.stages.filter((_, j) => j !== i) }); setOriginalNames(originalNames.filter((_, j) => j !== i)); }}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'eyecare' && (
        <div className="space-y-5">
          <Card title="Disease categories" action={<Button size="sm" onClick={() => setS({ ...s, diseaseCatalog: [...catalog, { category: 'NEW CATEGORY', diseases: [] }] })}><Plus className="w-3.5 h-3.5" />Add category</Button>}>
            <p className="text-xs mb-4">The lead form shows these as <b>Disease category</b> → <b>Name of the disease</b>. Removing an item does not change leads that already use it.</p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {catalog.map((g, i) => (
                <DiseaseGroupEditor key={i} group={g} onChange={(ng) => setGroup(i, ng)}
                  onRemove={() => { if (confirm(`Remove category ${g.category}?`)) setS({ ...s, diseaseCatalog: catalog.filter((_, j) => j !== i) }); }} />
              ))}
              {!catalog.length && <span className="text-xs text-text-faint">No categories yet</span>}
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ListEditor label="Services (website enquiry)" items={s.services || []} onChange={(v) => setS({ ...s, services: v })} placeholder="e.g. LASIK Treatment" />
            <ListEditor label="Types of appointment" items={s.appointmentTypes || []} onChange={(v) => setS({ ...s, appointmentTypes: v })} placeholder="e.g. OPD Consultation" />
            <ListEditor label="Modes of payment" items={s.paymentModes || []} onChange={(v) => setS({ ...s, paymentModes: v })} placeholder="e.g. Insurance" />
            <ListEditor label="Partner hospitals" items={s.hospitals || []} onChange={(v) => setS({ ...s, hospitals: v })} placeholder="e.g. City Eye Hospital, Delhi" />
          </div>

          <Card title="Doctors" action={<Button size="sm" onClick={() => setS({ ...s, doctors: [...doctors, { name: '', hospital: '', speciality: '' }] })}><Plus className="w-3.5 h-3.5" />Add doctor</Button>}>
            <p className="text-xs mb-4">Suggested in the lead form&apos;s <b>Name of doctor</b> field, filtered by the hospital picked.</p>
            <div className="space-y-2">
              {doctors.map((d, i) => (
                <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 bg-bg-primary/30 border border-border-faint rounded-xl p-2">
                  <Input value={d.name} onChange={(e) => setDoctor(i, { name: e.target.value })} placeholder="Dr. name" />
                  <Select value={d.hospital || ''} onChange={(e) => setDoctor(i, { hospital: e.target.value })} placeholder="Any hospital"
                    options={Array.from(new Set([...(s.hospitals || []), ...(d.hospital ? [d.hospital] : [])]))} />
                  <Input value={d.speciality || ''} onChange={(e) => setDoctor(i, { speciality: e.target.value })} placeholder="Speciality, e.g. Refractive" />
                  <Button size="sm" variant="ghost" aria-label="Remove doctor" className="hover:!text-rose-400 justify-self-end" onClick={() => setS({ ...s, doctors: doctors.filter((_, j) => j !== i) })}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              ))}
              {!doctors.length && <span className="text-xs text-text-faint">No doctors yet</span>}
            </div>
          </Card>
        </div>
      )}

      {tab === 'lists' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <ListEditor label="Lead sources" items={s.sources} onChange={(v) => setS({ ...s, sources: v })} placeholder="e.g. Google Ads" />
          <ListEditor label="Tags" items={s.tags} onChange={(v) => setS({ ...s, tags: v })} placeholder="e.g. LASIK" />
          <ListEditor label="Lost reasons" items={s.lostReasons} onChange={(v) => setS({ ...s, lostReasons: v })} placeholder="e.g. Treatment cost too high" />
          <Card title="Company">
            <Field label="Company name"><Input value={s.companyName} onChange={(e) => setS({ ...s, companyName: e.target.value })} /></Field>
          </Card>
        </div>
      )}

      {tab === 'fields' && (
        <Card title="Custom lead fields" action={<Button size="sm" onClick={() => setS({ ...s, customFields: [...s.customFields, { key: '', label: '', type: 'text', options: [] }] })}><Plus className="w-3.5 h-3.5" />Add field</Button>}>
          <p className="text-xs mb-4">Extra fields shown on every lead — e.g. Service, Eye concern, Preferred date, Insurance / EMI. Meta/website form answers with the same key fill these automatically.</p>
          {s.customFields.length === 0 && <p className="text-xs text-text-faint">No custom fields yet.</p>}
          <div className="space-y-2">
            {s.customFields.map((f, i) => (
              <div key={i} className="grid grid-cols-2 md:grid-cols-[1fr_1fr_140px_2fr_auto] gap-2 items-center bg-bg-primary/30 border border-border-faint rounded-xl p-2">
                <Input value={f.label} placeholder="Label (e.g. Service)" onChange={(e) => setField(i, { label: e.target.value, ...(f.key ? {} : { key: '' }) })}
                  onBlur={() => !f.key && setField(i, { key: f.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') })} />
                <Input value={f.key} placeholder="key (e.g. service)" onChange={(e) => setField(i, { key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} />
                <Select value={f.type} onChange={(e) => setField(i, { type: e.target.value as CustomField['type'] })} options={['text', 'number', 'date', 'select']} />
                <Input className="col-span-2 md:col-span-1" disabled={f.type !== 'select'} value={f.options.join(', ')} placeholder="Options, comma separated" onChange={(e) => setField(i, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
                <Button size="sm" variant="ghost" aria-label="Remove field" className="col-span-2 md:col-span-1 justify-self-end hover:!text-rose-400" onClick={() => setS({ ...s, customFields: s.customFields.filter((_, j) => j !== i) })}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'assign' && (
        <Card title="Automatic lead distribution (round-robin)">
          <label className="flex items-center gap-3 cursor-pointer mb-4">
            <input type="checkbox" className="accent-gold w-4 h-4" checked={s.autoAssign.enabled} onChange={(e) => setS({ ...s, autoAssign: { ...s.autoAssign, enabled: e.target.checked } })} />
            <span className="text-sm text-text-primary">Assign new leads automatically</span>
          </label>
          <p className="text-xs mb-4">New leads from Meta, website forms, CSV import and the Add Lead form (when no owner is picked) are handed to these people in turn.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {users.map((u) => {
              const on = s.autoAssign.userIds.map(String).includes(u._id);
              return (
                <label key={u._id} className={cx('flex items-center gap-3 p-3 rounded-xl border cursor-pointer', on ? 'border-gold bg-gold/5' : 'border-border-subtle')}>
                  <input type="checkbox" className="accent-gold" checked={on}
                    onChange={() => setS({ ...s, autoAssign: { ...s.autoAssign, userIds: on ? s.autoAssign.userIds.filter((x) => String(x) !== u._id) : [...s.autoAssign.userIds, u._id] } })} />
                  <div><div className="text-sm text-text-primary">{u.name || u.username}</div><div className="text-[10px] text-text-muted capitalize">{u.role}</div></div>
                </label>
              );
            })}
          </div>
        </Card>
      )}

      {saveBar}

      {tab === 'templates' && <TemplatesTab />}
      {tab === 'integrations' && <IntegrationsTab settings={s} />}
      {tab === 'network' && (isAdmin ? <OfficeNetworkTab initial={s.officeNetwork} /> : <p className="text-xs text-amber-400">Only admins can manage the office network.</p>)}
      {tab === 'data' && <ImportExportTab settings={s} users={users} />}
    </div>
  );
}

const readDelimited = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Failed to read file'));
  reader.onload = (ev) => {
    const buf = ev.target?.result as ArrayBuffer;
    const b = new Uint8Array(buf);
    // Meta Ads Manager exports are UTF-16 LE with a BOM
    const enc = b[0] === 0xFF && b[1] === 0xFE ? 'UTF-16LE' : b[0] === 0xFE && b[1] === 0xFF ? 'UTF-16BE' : 'UTF-8';
    resolve(new TextDecoder(enc).decode(buf));
  };
  reader.readAsArrayBuffer(file);
});

/** CSV import and export of leads (moved here from the Leads page). */
function ImportExportTab({ settings, users }: { settings: Settings; users: { _id: string; name?: string; username: string }[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ total: number; inserted: number; skipped: number; failed: number; errors: string[] } | null>(null);
  const [exp, setExp] = useState<LeadFilters>({});
  const [exporting, setExporting] = useState(false);

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true); setResult(null);
    const id = toast.loading(`Importing "${file.name}"...`);
    try {
      const r = await CRM_API.importLeadsFromCSV(await readDelimited(file));
      setResult(r);
      toast.success(`Import complete: ${r.inserted} new, ${r.skipped} duplicate${r.failed ? `, ${r.failed} failed` : ''}`, { id, duration: 7000 });
    } catch (err) { toast.error(errMsg(err), { id }); } finally { setImporting(false); }
  };

  const onExport = async () => {
    setExporting(true);
    const id = toast.loading('Preparing export...');
    try { await CRM_API.exportLeads(exp); toast.success('Export downloaded', { id }); } catch (e) { toast.error(errMsg(e), { id }); } finally { setExporting(false); }
  };
  const setE = (k: keyof LeadFilters, v: string) => setExp((f) => ({ ...f, [k]: v || undefined }));

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Import leads">
        <p className="text-xs text-text-muted mb-3">
          Upload a CSV with columns such as Name, Phone, Email, City, Source, or a lead export from Meta Ads Manager.
          Numbers already in the CRM are skipped. New leads are shared out by the lead distribution rules.
        </p>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={onImport} />
        <Button variant="primary" loading={importing} onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4" />Choose CSV file</Button>
        {result && (
          <div className="mt-4 text-xs space-y-1">
            <div><span className="text-text-primary font-semibold">{result.inserted}</span> new · {result.skipped} duplicate · {result.failed} failed · {result.total} rows</div>
            {result.errors.length > 0 && (
              <ul className="list-disc pl-5 text-rose-400 max-h-40 overflow-auto">{result.errors.slice(0, 50).map((x, i) => <li key={i}>{x}</li>)}</ul>
            )}
          </div>
        )}
      </Card>
      <Card title="Export leads">
        <p className="text-xs text-text-muted mb-3">Downloads a CSV. Leave everything as it is to export all leads.</p>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <Field label="Owner">
            <Select value={exp.assignee || ''} onChange={(e) => setE('assignee', e.target.value)} placeholder="Everyone"
              options={[{ value: 'unassigned', label: 'Unassigned' }, ...users.map((u) => ({ value: u._id, label: u.name || u.username }))]} />
          </Field>
          <Field label="Stage"><Select value={exp.status || ''} onChange={(e) => setE('status', e.target.value)} placeholder="All" options={settings.stages.map((x) => x.name)} /></Field>
          <Field label="Lead source"><Select value={exp.source || ''} onChange={(e) => setE('source', e.target.value)} placeholder="All" options={settings.sources || []} /></Field>
          <Field label="Tag"><Select value={exp.tag || ''} onChange={(e) => setE('tag', e.target.value)} placeholder="Any" options={settings.tags || []} /></Field>
          <Field label="Lead date from"><Input type="date" value={exp.dateFrom || ''} onChange={(e) => setE('dateFrom', e.target.value)} /></Field>
          <Field label="Lead date to"><Input type="date" value={exp.dateTo || ''} onChange={(e) => setE('dateTo', e.target.value)} /></Field>
        </div>
        <Button variant="primary" loading={exporting} onClick={onExport}><Download className="w-4 h-4" />Export CSV</Button>
      </Card>
    </div>
  );
}

function TemplatesTab() {
  const [list, setList] = useState<Template[]>([]);
  const [edit, setEdit] = useState<Partial<Template> | null>(null);
  const load = () => CRM_API.listTemplates().then(setList).catch(() => {});
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!edit?.name || !edit.body || !edit.channel) return toast.error('Name, channel and message are required');
    try {
      const body = { name: edit.name, channel: edit.channel, subject: edit.subject || '', body: edit.body };
      if (edit._id) await CRM_API.updateTemplate(edit._id, body); else await CRM_API.createTemplate(body);
      toast.success('Template saved'); setEdit(null); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <Card title="Message templates" action={<Button size="sm" variant="primary" onClick={() => setEdit({ channel: 'whatsapp', name: '', body: '' })}><Plus className="w-3.5 h-3.5" />New template</Button>}>
      <p className="text-xs mb-4 break-words">Reusable WhatsApp, email and SMS messages. Placeholders: <code className="text-gold">{'{{name}} {{first_name}} {{city}} {{company}} {{agent}} {{agent_phone}}'}</code></p>
      {list.length === 0 ? <Empty title="No templates yet" /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {list.map((t) => (
            <div key={t._id} className="bg-bg-primary/30 border border-border-faint rounded-xl p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0 break-words"><span className="text-sm text-text-primary font-medium">{t.name}</span> <span className="text-[10px] uppercase text-text-muted ml-1">{t.channel}</span></div>
                <div className="flex gap-1 shrink-0">
                  <Button size="sm" variant="ghost" aria-label="Edit template" onClick={() => setEdit(t)}><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" aria-label="Delete template" className="hover:!text-rose-400" onClick={async () => { if (confirm('Delete template?')) { await CRM_API.deleteTemplate(t._id); load(); } }}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
              {t.subject && <div className="text-xs text-text-secondary mb-1">Subject: {t.subject}</div>}
              <p className="text-xs text-text-muted whitespace-pre-wrap break-words line-clamp-4">{t.body}</p>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?._id ? 'Edit template' : 'New template'}
        footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
        {edit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Name" required><Input value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. First contact" /></Field>
            <Field label="Channel"><Select value={edit.channel} onChange={(e) => setEdit({ ...edit, channel: e.target.value as Template['channel'] })} options={[{ value: 'whatsapp', label: 'WhatsApp' }, { value: 'email', label: 'Email' }, { value: 'sms', label: 'SMS' }]} /></Field>
            {edit.channel === 'email' && <Field label="Subject" className="sm:col-span-2"><Input value={edit.subject || ''} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></Field>}
            <Field label="Message" required className="sm:col-span-2"><Textarea rows={8} value={edit.body || ''} onChange={(e) => setEdit({ ...edit, body: e.target.value })} placeholder={'Namaste {{first_name}} ji,\nThis is {{agent}} from Swastik Health Tech ...'} /></Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function IntegrationRow({ ok, name, on, off }: { ok: boolean; name: string; on: string; off: string }) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-border-faint last:border-0">
      {ok ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" /> : <XCircle className="w-5 h-5 text-text-faint shrink-0" />}
      <div className="min-w-0"><div className="text-sm text-text-primary">{name} <span className={cx('text-[10px] ml-1', ok ? 'text-emerald-400' : 'text-text-muted')}>{ok ? 'Connected' : 'Not configured'}</span></div><p className="text-xs">{ok ? on : off}</p></div>
    </div>
  );
}

/** Office WiFi lock: sales executives can sign in only from the listed IPs. Saved on its own. */
function OfficeNetworkTab({ initial }: { initial?: OfficeNetwork }) {
  const [enabled, setEnabled] = useState(initial?.enabled || false);
  const [ips, setIps] = useState(initial?.ips || []);
  const [myIp, setMyIp] = useState('');
  const [ip, setIp] = useState('');
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { CRM_API.getMyIp().then((r) => setMyIp(r.ip)).catch(() => {}); }, []);

  const add = (newIp: string, newLabel: string) => {
    const v = newIp.trim().toLowerCase();
    if (!v) return;
    if (ips.some((x) => x.ip === v)) { toast.error('This IP is already in the list'); return; }
    setIps([...ips, { ip: v, label: newLabel.trim() }]);
    setIp(''); setLabel('');
  };
  const save = async () => {
    setSaving(true);
    try {
      const r = await CRM_API.saveOfficeNetwork({ enabled, ips });
      setIps(r.ips); setEnabled(r.enabled);
      toast.success(r.enabled ? 'Office network lock is on' : 'Office network saved (lock is off)');
      if (r.enabled && !r.yourIpAllowed) toast.warning(`Your current IP (${r.yourIp}) is not in the list. Sales executives on this network will be blocked.`);
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };
  const myIpListed = !!myIp && ips.some((x) => x.ip === myIp);

  return (
    <div className="space-y-4">
      <Card title="Use the CRM only from the office">
        <label className="flex items-center gap-3 cursor-pointer mb-3">
          <input type="checkbox" className="accent-gold w-4 h-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span className="text-sm text-text-primary">Sales executives can sign in only from the IPs below</span>
        </label>
        <p className="text-xs">Admins can always sign in from anywhere. A sales executive who opens the CRM from another network (mobile data, home WiFi) is signed out and sees a message to connect to the office WiFi.</p>
        <p className="text-xs mt-2">Your office internet should have a <b>static IP</b>. If your provider changes the IP, add the new one here.</p>
      </Card>

      <Card title="Allowed IP addresses">
        <div className="rounded-xl bg-bg-primary/30 border border-border-faint p-3 mb-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[180px]">
            <div className="text-[10px] text-text-muted uppercase tracking-wide">Your current IP</div>
            <div className="text-sm font-mono text-text-primary">{myIp || '…'}</div>
          </div>
          <Button size="sm" disabled={!myIp || myIpListed} onClick={() => add(myIp, 'Office WiFi')}>
            <Plus className="w-3.5 h-3.5" />{myIpListed ? 'Already added' : 'Add this IP'}
          </Button>
        </div>
        <p className="text-xs mb-3">Open this page while connected to the office WiFi and press <b>Add this IP</b>. You can also type an IP, or a range like 203.0.113.0/24.</p>

        <div className="flex flex-col sm:flex-row gap-2 mb-4">
          <Input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="IP address, e.g. 203.0.113.25" className="font-mono" />
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name, e.g. Main office" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(ip, label); } }} />
          <Button onClick={() => add(ip, label)}><Plus className="w-4 h-4" />Add</Button>
        </div>

        {ips.length ? (
          <ul className="divide-y divide-border-faint border border-border-faint rounded-xl">
            {ips.map((x) => (
              <li key={x.ip} className="flex items-center gap-3 px-3 py-2.5">
                <span className="font-mono text-sm text-text-primary">{x.ip}</span>
                <span className="text-xs text-text-muted flex-1 truncate">{x.label}</span>
                {x.ip === myIp && <span className="text-[10px] text-emerald-400">this network</span>}
                <Button size="sm" variant="ghost" aria-label={`Remove ${x.ip}`} className="hover:!text-rose-400" onClick={() => setIps(ips.filter((y) => y.ip !== x.ip))}><Trash2 className="w-3.5 h-3.5" /></Button>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-text-faint">No IPs yet. Add at least one before switching the lock on.</p>}
      </Card>

      <div className="flex justify-end">
        <Button variant="primary" className="w-full sm:w-auto" loading={saving} onClick={save}><Save className="w-4 h-4" />Save office network</Button>
      </div>
    </div>
  );
}

function IntegrationsTab({ settings }: { settings: Settings }) {
  const i = settings.meta.integrations;
  const snippet = `fetch('${BACKEND_BASE_URL}/webhook/website', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': 'YOUR_WEBSITE_WEBHOOK_KEY' },
  body: JSON.stringify({ name, phone, email, city, source: 'Website', campaign: 'Landing page', message })
});`;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Card title="Channels" className="min-w-0">
        <IntegrationRow ok={i.metaAds} name="Meta Lead Ads" on="New Facebook/Instagram leads arrive instantly via webhook." off="Set META_ACCESS_TOKEN and subscribe the page webhook (see META_CONFIG_GUIDE.md)." />
        <IntegrationRow ok={i.telephony.enabled} name={`Cloud calling${i.telephony.enabled ? ` (${i.telephony.provider})` : ''}`} on="Click-to-call rings the agent first, then the customer. Duration and recording are saved automatically." off="Calls open the phone dialer and agents log the outcome. Add Exotel keys in the server .env to enable click-to-call with recordings." />
        <IntegrationRow ok={i.whatsappApi} name="WhatsApp Cloud API" on="Messages send directly from the CRM." off="Messages open in WhatsApp (web or app) with the text pre-filled, and are logged on the lead." />
        <IntegrationRow ok={i.email} name="Email (SMTP)" on="Emails send directly from the CRM." off="Emails open in the user's mail app with the text pre-filled, and are logged on the lead." />
      </Card>
      <Card title="Capture leads from your website / landing pages" className="min-w-0">
        <p className="text-xs mb-3">POST any form to this endpoint. Extra fields are saved as custom fields; duplicate phone numbers are logged as repeat enquiries.</p>
        <pre className="text-[11px] bg-bg-primary/60 border border-border-faint rounded-xl p-3 overflow-x-auto text-text-secondary">{snippet}</pre>
        <Button size="sm" className="mt-3" onClick={() => { navigator.clipboard.writeText(snippet); toast.success('Copied'); }}><Copy className="w-3.5 h-3.5" />Copy snippet</Button>
        <p className="text-[11px] text-text-faint mt-3 break-words">The key is the server&apos;s WEBSITE_WEBHOOK_KEY. Call logs from an Android companion app can be pushed to <code>/api/activities/calls/sync</code>.</p>
      </Card>
    </div>
  );
}
