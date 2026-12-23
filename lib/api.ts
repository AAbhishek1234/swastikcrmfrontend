import Cookies from 'js-cookie';
import { DEVICE_BLOCKED_KEY, LAPTOP_ONLY_CODE } from './device';

// ── Types ──────────────────────────────────────────────────────────────────

export interface LeadHistory {
  _id?: string;
  status: string;
  changedBy: string;
  changedAt: string;
  comment?: string;
}

export interface LeadNote {
  _id?: string;
  message: string;
  author: string;
  createdAt: string;
  updatedAt?: string | null;
}

export type Priority = 'Low' | 'Medium' | 'High' | 'Hot';

export interface Lead {
  _id: string;
  /** Readable patient/lead ID, e.g. SHT-2612-00042 */
  leadCode?: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email: string;
  company?: string;
  city: string;
  state?: string;
  address?: string;
  source: string;
  campaignName?: string;
  adName?: string;
  formName?: string;
  leadStatus: string;
  priority: Priority;
  tags: string[];
  dealValue: number;
  lostReason?: string;
  wonAt?: string | null;
  // Patient & eye-care details
  age?: number | null;
  gender?: string;
  service?: string;
  diseaseCategory?: string;
  diseaseName?: string;
  appointmentType?: string;
  appointmentAt?: string | null;
  surgeryAt?: string | null;
  surgeryCost?: number | null;
  paymentMode?: string;
  insuranceProvider?: string;
  hospitalName?: string;
  doctorName?: string;
  referralAgent?: string;
  assignedTo: string | null;
  assignedUser?: string | null;
  assignedAt?: string | null;
  assignedBy?: string;
  nextFollowUpAt?: string | null;
  lastContactedAt?: string | null;
  lastActivityAt?: string | null;
  callCount?: number;
  enquiryCount?: number;
  metaLeadgenId?: string;
  customFields?: Record<string, string>;
  history: LeadHistory[];
  notes: LeadNote[];
  createdAt: string;
  updatedAt: string;
}

export type Role = 'admin' | 'agent';

export interface UserState {
  _id: string;
  username: string;
  name?: string;
  email: string;
  phone?: string;
  role: Role;
  isActive?: boolean;
  dailyCallTarget?: number;
  lastLoginAt?: string | null;
  createdAt?: string;
  leadCount?: number;
  pendingTasks?: number;
}

export interface Stage { name: string; color: string; category: 'open' | 'won' | 'lost' }
export interface DiseaseGroup { category: string; diseases: string[] }
export interface Doctor { name: string; hospital?: string; speciality?: string }
export interface CustomField { key: string; label: string; type: 'text' | 'number' | 'date' | 'select'; options: string[] }

export interface OfficeNetwork { enabled: boolean; ips: { ip: string; label: string }[] }

export interface Settings {
  companyName: string;
  stages: Stage[];
  sources: string[];
  tags: string[];
  lostReasons: string[];
  customFields: CustomField[];
  autoAssign: { enabled: boolean; userIds: string[] };
  diseaseCatalog: DiseaseGroup[];
  services: string[];
  appointmentTypes: string[];
  paymentModes: string[];
  hospitals: string[];
  doctors: Doctor[];
  /** Admins only: sales executives can use the CRM only from these IPs while enabled. */
  officeNetwork?: OfficeNetwork;
  meta: {
    callOutcomes: string[];
    taskTypes: string[];
    priorities: Priority[];
    integrations: { telephony: { provider: string; enabled: boolean }; email: boolean; whatsappApi: boolean; metaAds: boolean };
  };
}

/** A lead file saved together with a call or remark (e.g. the call recording). */
export interface ActivityFile { fileId: string; name: string; mimeType?: string }

export interface Activity {
  _id: string;
  lead: string | {
    _id: string; name: string; phone: string; leadStatus: string;
    alternatePhone?: string; leadCode?: string; city?: string; nextFollowUpAt?: string | null;
    diseaseName?: string; diseaseCategory?: string; assignedTo?: string | null;
  };
  type: string;
  direction?: 'inbound' | 'outbound' | null;
  outcome?: string;
  duration?: number;
  subject?: string;
  message?: string;
  recordingUrl?: string;
  files?: ActivityFile[];
  provider?: string;
  phone?: string;
  user?: string | null;
  userName: string;
  occurredAt: string;
  createdAt: string;
}

export interface Task {
  _id: string;
  title: string;
  type: string;
  description?: string;
  dueAt: string;
  lead?: { _id: string; name: string; phone: string; leadStatus: string; city?: string } | null;
  assignedUser?: { _id: string; name?: string; username: string } | null;
  status: 'Pending' | 'Completed' | 'Cancelled';
  priority: 'Low' | 'Medium' | 'High';
  completedAt?: string | null;
  outcome?: string;
}

export interface Template { _id: string; name: string; channel: 'whatsapp' | 'email' | 'sms'; subject?: string; body: string }
export interface LeadFile { _id: string; originalName: string; mimeType: string; size: number; category: string; uploadedByName: string; createdAt: string }
export interface Pagination { totalLeads: number; currentPage: number; totalPages: number; limit: number }

export interface LeadFilters {
  status?: string; source?: string; search?: string; assignee?: string; priority?: string; tag?: string;
  followUp?: string; dateFrom?: string; dateTo?: string; untouched?: string; sort?: string; page?: number; limit?: number;
  // Eye-care filters
  diseaseCategory?: string; diseaseName?: string; appointmentType?: string; paymentMode?: string; lostReason?: string;
  city?: string; hospital?: string; doctor?: string; referralAgent?: string; ageMin?: string; ageMax?: string;
  appointmentFrom?: string; appointmentTo?: string; surgeryFrom?: string; surgeryTo?: string; wonFrom?: string; wonTo?: string;
}

export interface Overview {
  kpis: {
    totalLeads: number; allTimeLeads: number; newToday: number; won: number; lost: number; untouched: number; followUpsMissed: number;
    conversionRate: number; pipelineValue: number; wonValue: number;
    callsToday: number; connectedToday: number; talkTimeToday: number;
    callsInRange: number; connectedInRange: number; talkTimeInRange: number;
    tasksToday: number; tasksOverdue: number; tasksPending?: number; dailyCallTarget: number;
  };
  stages: (Stage & { count: number; value: number })[];
  sources: { source: string; count: number; won: number }[];
  trend: { date: string; leads: number; won: number }[];
  callOutcomes: { outcome: string; count: number }[];
  lostReasons: { reason: string; count: number }[];
}

export interface TeamRow {
  userId: string; name: string; role: Role; dailyCallTarget: number; leadsAssigned: number; openLeads: number;
  won: number; wonValue: number; conversionRate: number; calls: number; connectedCalls: number; talkTime: number;
  callsToday: number; overdueTasks: number; dnpLeads: number; followUpLeads: number;
}

// ── Transport ──────────────────────────────────────────────────────────────

export const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';

const authHeader = (): Record<string, string> => {
  const token = Cookies.get('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/** Set when the backend refused a sales executive outside the office network; the login page shows why. */
export const NETWORK_BLOCKED_KEY = 'crm-network-blocked';

async function request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(`${BACKEND_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: { ...(isForm || body === undefined ? {} : { 'Content-Type': 'application/json' }), ...authHeader() },
    ...(body !== undefined && { body: isForm ? (body as FormData) : JSON.stringify(body) }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const details = err?.error?.details;
    // A sales executive who left the office network: end the session; the login page explains why.
    // An agent on a phone or tablet: same, the CRM is for laptops only for agents.
    if (res.status === 403 && (details?.code === 'OFFICE_NETWORK_ONLY' || details?.code === LAPTOP_ONLY_CODE) && typeof window !== 'undefined') {
      sessionStorage.setItem(details.code === LAPTOP_ONLY_CODE ? DEVICE_BLOCKED_KEY : NETWORK_BLOCKED_KEY, '1');
      Cookies.remove('token');
      window.location.replace('/login?expired=1');
    }
    const detailMsg = Array.isArray(details) && details[0]?.message ? `: ${details[0].path ? details[0].path + ' — ' : ''}${details[0].message}` : '';
    throw new Error((err?.error?.message || `Request failed: ${res.status}`) + detailMsg);
  }
  const json = await res.json();
  return json.data as T;
}

/** Live event pushed by the backend (Server-Sent Events). */
/** A repeat enquiry from a patient already in the CRM, for the notification bell. */
export type EnquiryNotif = {
  _id: string; message: string; createdAt: string;
  lead: { _id: string; name: string; leadCode?: string; assignedUser?: string | null; assignedTo?: string; enquiryCount?: number };
};

export type LiveEvent = {
  event: string;
  data: { _id?: string | null; name?: string; leadCode?: string; source?: string; diseaseName?: string; service?: string; assignedBy?: string; assignedAt?: string; count?: number; names?: string[]; assignedTo?: string; createdBy?: string; enquiryCount?: number; message?: string };
};

/**
 * Opens the signed-in user's live notification stream and calls onEvent for each event.
 * Uses fetch (not EventSource) so the auth header can be sent. Resolves when the stream ends.
 */
export async function openLiveStream(onEvent: (e: LiveEvent) => void, signal: AbortSignal): Promise<void> {
  const res = await fetch(`${BACKEND_BASE_URL}/api/reports/notifications/stream`, {
    credentials: 'include', headers: { Accept: 'text/event-stream', ...authHeader() }, signal, cache: 'no-store',
  });
  if (!res.ok || !res.body) throw new Error(`Live stream failed: ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += value;
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut); buf = buf.slice(cut + 2);
      let event = 'message'; let data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data) continue; // comment / keep-alive ping
      try { onEvent({ event, data: JSON.parse(data) }); } catch { /* ignore a bad event */ }
    }
  }
}

const qs = (params: Record<string, unknown>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.append(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Downloads an authenticated endpoint as a file (export, attachments). */
async function download(path: string, fallbackName: string, inline = false) {
  const res = await fetch(`${BACKEND_BASE_URL}${path}`, { credentials: 'include', headers: authHeader() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Download failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  if (inline) {
    window.open(url, '_blank');
  } else {
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename="?([^";]+)"?/);
    const a = document.createElement('a');
    a.href = url;
    a.download = match ? decodeURIComponent(match[1]) : fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ── File uploads ───────────────────────────────────────────────────────────

type CloudSign = { enabled: true; cloudName: string; apiKey: string; timestamp: number; folder: string; type: string; signature: string; maxMb: number };

/** Cloudinary keeps recordings and videos as "video", pictures as "image", everything else (PDF, Word…) as "raw". */
const cloudResourceType = (f: File) => (/^(audio|video)\//.test(f.type) ? 'video' : /^image\/(png|jpe?g|gif|webp|heic|heif|bmp)$/.test(f.type) ? 'image' : 'raw');

/**
 * Uploads files to a lead: they go from the browser straight to Cloudinary (private files) with a
 * signature from the backend, which then records them on the lead.
 */
async function uploadLeadFiles(leadId: string, files: File[], category: string): Promise<LeadFile[]> {
  const sign = await request<CloudSign>('POST', `/api/leads/${leadId}/files/sign`, { files: files.map((f) => ({ name: f.name, size: f.size })) });
  const results = await Promise.allSettled(files.map(async (f) => {
    const fd = new FormData();
    fd.append('file', f);
    fd.append('api_key', sign.apiKey);
    fd.append('timestamp', String(sign.timestamp));
    fd.append('signature', sign.signature);
    fd.append('folder', sign.folder);
    fd.append('type', sign.type);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloudName}/${cloudResourceType(f)}/upload`, { method: 'POST', body: fd });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${f.name}: ${j?.error?.message || 'upload failed'}`);
    return { public_id: j.public_id, version: j.version, signature: j.signature, resource_type: j.resource_type, format: j.format || '', bytes: j.bytes, name: f.name, mimeType: f.type || 'application/octet-stream' };
  }));
  const done = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const failed = results.flatMap((r) => (r.status === 'rejected' ? [r.reason instanceof Error ? r.reason.message : String(r.reason)] : []));
  // Record whatever reached Cloudinary, so nothing uploaded is left orphaned there; then report the rest.
  const saved = done.length ? await request<LeadFile[]>('POST', `/api/leads/${leadId}/files/cloud`, { files: done, category }) : [];
  if (failed.length) throw new Error(`Upload failed: ${failed.join('; ')}${saved.length ? ` (${saved.length} other file(s) uploaded)` : ''}`);
  return saved;
}

// ── API ────────────────────────────────────────────────────────────────────

export const CRM_API = {
  // Auth
  login: (username: string, password: string) => request<{ user: UserState; token: string }>('POST', '/api/auth/login', { username, password }),
  logout: () => fetch(`${BACKEND_BASE_URL}/api/auth/logout`, { method: 'POST', credentials: 'include', keepalive: true }).then(() => undefined),
  verifySession: () => request<{ user: UserState }>('GET', '/api/auth/me').then((d) => d.user),
  updateProfile: (body: Partial<UserState> & { currentPassword?: string; newPassword?: string }) => request<UserState>('PATCH', '/api/users/me', body),

  // Leads
  getLeads: (filters: LeadFilters = {}) => request<{ leads: Lead[]; pagination: Pagination }>('GET', `/api/leads${qs({ ...filters, page: filters.page || 1, limit: filters.limit || 20 })}`),
  getLeadById: (id: string) => request<Lead>('GET', `/api/leads/${id}`),
  createLead: (body: Partial<Lead> & { assignedUser?: string | null }) => request<Lead>('POST', '/api/leads', body),
  updateLead: (id: string, body: Partial<Lead>) => request<Lead>('PATCH', `/api/leads/${id}`, body),
  deleteLead: (id: string) => request('DELETE', `/api/leads/${id}`),
  updateLeadStatus: (id: string, status: string, comment = '', lostReason?: string, paymentMode?: string, surgeryAt?: string, surgeryCost?: number) => request<Lead>('PATCH', `/api/leads/${id}/status`, { status, comment, lostReason, paymentMode, surgeryAt, surgeryCost }),
  assignLead: (id: string, userId: string | null) => request<Lead>('PATCH', `/api/leads/${id}/assign`, { userId }),
  addLeadNote: (id: string, message: string, fileIds?: string[]) => request<Lead>('POST', `/api/leads/${id}/notes`, { message, ...(fileIds?.length && { fileIds }) }),
  updateLeadNote: (leadId: string, noteId: string, message: string) => request<Lead>('PATCH', `/api/leads/${leadId}/notes/${noteId}`, { message }),
  deleteLeadNote: (leadId: string, noteId: string) => request<Lead>('DELETE', `/api/leads/${leadId}/notes/${noteId}`),
  importLeadsFromCSV: (csvContent: string) => request<{ total: number; inserted: number; skipped: number; failed: number; errors: string[] }>('POST', '/api/leads/import/csv', { csvContent }),
  bulk: (ids: string[], action: string, value?: string | null) => request<{ modified: number }>('POST', '/api/leads/bulk', { ids, action, value }),
  exportLeads: (filters: LeadFilters = {}) => download(`/api/leads/export${qs({ ...filters, page: undefined, limit: undefined })}`, 'leads.csv'),
  getPipeline: (filters: LeadFilters = {}) => request<{ stage: Stage; count: number; value: number; leads: Lead[] }[]>('GET', `/api/leads/pipeline${qs(filters as Record<string, unknown>)}`),
  getTimeline: (id: string) => request<Activity[]>('GET', `/api/leads/${id}/timeline`),

  // Communication
  initiateCall: (id: string) => request<{ provider: string; telLink?: string; activityId?: string }>('POST', `/api/leads/${id}/call`),
  logCall: (id: string, body: { outcome: string; duration?: number; notes?: string; nextFollowUpAt?: string | null; newStatus?: string; paymentMode?: string; surgeryAt?: string; surgeryCost?: number; activityId?: string; direction?: string; fileIds?: string[] }) =>
    request<{ lead: Lead }>('POST', `/api/leads/${id}/calls`, body),
  sendWhatsApp: (id: string, body: { templateId?: string; message?: string; nextFollowUpAt?: string | null }) => request<{ sent: boolean; link: string | null }>('POST', `/api/leads/${id}/whatsapp`, body),
  sendEmail: (id: string, body: { templateId?: string; subject?: string; message?: string }) => request<{ sent: boolean; link: string | null }>('POST', `/api/leads/${id}/email`, body),
  logActivity: (id: string, body: { type: string; message?: string; outcome?: string; occurredAt?: string; nextFollowUpAt?: string | null }) => request<Activity>('POST', `/api/leads/${id}/activities`, body),
  listCalls: (params: Record<string, unknown>) => request<{ items: Activity[]; stats: { total: number; connected: number; totalDuration: number }; pagination: { total: number; currentPage: number; totalPages: number } }>('GET', `/api/activities/calls${qs(params)}`),

  // Files
  listFiles: (id: string) => request<LeadFile[]>('GET', `/api/leads/${id}/files`),
  uploadFiles: (id: string, files: File[], category = 'General') => uploadLeadFiles(id, files, category),
  downloadFile: (leadId: string, file: LeadFile, inline = false) => download(`/api/leads/${leadId}/files/${file._id}${inline ? '?inline=true' : ''}`, file.originalName, inline),
  deleteFile: (leadId: string, fileId: string) => request('DELETE', `/api/leads/${leadId}/files/${fileId}`),
  /** Loads a file into the browser and returns a local URL (for playing a recording in the page). */
  fileObjectUrl: async (leadId: string, fileId: string) => {
    const res = await fetch(`${BACKEND_BASE_URL}/api/leads/${leadId}/files/${fileId}?inline=true`, { credentials: 'include', headers: authHeader() });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err?.error?.message || 'Could not load the file'); }
    return URL.createObjectURL(await res.blob());
  },

  // Tasks
  listTasks: (params: Record<string, unknown>) => request<{ tasks: Task[]; counts: { today: number; overdue: number; upcoming: number } }>('GET', `/api/tasks${qs(params)}`),
  createTask: (body: { title?: string; type?: string; description?: string; dueAt: string; lead?: string | null; assignedUser?: string | null; priority?: string }) => request<Task>('POST', '/api/tasks', body),
  updateTask: (id: string, body: Record<string, unknown>) => request<Task>('PATCH', `/api/tasks/${id}`, body),
  completeTask: (id: string, outcome?: string, nextFollowUpAt?: string | null) => request<Task>('POST', `/api/tasks/${id}/complete`, { outcome, nextFollowUpAt }),
  deleteTask: (id: string) => request('DELETE', `/api/tasks/${id}`),

  // Team
  listUsers: (activeOnly = false) => request<UserState[]>('GET', `/api/users${activeOnly ? '?active=true' : ''}`),
  createUser: (body: Partial<UserState> & { password: string }) => request<UserState>('POST', '/api/users', body),
  updateUser: (id: string, body: Partial<UserState> & { password?: string }) => request<UserState>('PATCH', `/api/users/${id}`, body),

  // Settings & templates
  getSettings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (body: Partial<Settings> & { renames?: { from: string; to: string }[] }) => request<Settings>('PUT', '/api/settings', body),
  getMyIp: () => request<{ ip: string }>('GET', '/api/settings/my-ip'),
  saveOfficeNetwork: (body: OfficeNetwork) => request<OfficeNetwork & { yourIp: string; yourIpAllowed: boolean }>('PUT', '/api/settings/office-network', body),
  listTemplates: (channel?: string) => request<Template[]>('GET', `/api/settings/templates${qs({ channel })}`),
  createTemplate: (body: Omit<Template, '_id'>) => request<Template>('POST', '/api/settings/templates', body),
  updateTemplate: (id: string, body: Omit<Template, '_id'>) => request<Template>('PUT', `/api/settings/templates/${id}`, body),
  deleteTemplate: (id: string) => request('DELETE', `/api/settings/templates/${id}`),

  // Reports
  getOverview: (params: { from?: string; to?: string; user?: string } = {}) => request<Overview>('GET', `/api/reports/overview${qs(params)}`),
  getTeamPerformance: (params: { from?: string; to?: string } = {}) => request<{ rows: TeamRow[]; unassigned: { leads: number; open: number } }>('GET', `/api/reports/team${qs(params)}`),
  getNotifications: () => request<{ overdue: Task[]; dueSoon: Task[]; newLeads: Lead[]; enquiries?: EnquiryNotif[]; counts: { overdue: number; dueSoon: number; dueToday: number; newLeads: number; enquiries?: number } }>('GET', '/api/reports/notifications'),
};

// ── Formatting helpers ─────────────────────────────────────────────────────

export const formatINR = (n: number) =>
  n >= 10000000 ? `₹${(n / 10000000).toFixed(2)} Cr` : n >= 100000 ? `₹${(n / 100000).toFixed(2)} L` : `₹${(n || 0).toLocaleString('en-IN')}`;

export const formatDuration = (sec = 0) => {
  if (!sec) return '0s';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
};

/** e.g. "10 Dec, 12:33 pm"; adds the year when it is not the current year. */
export const formatDateTime = (d?: string | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  return dt.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    ...(dt.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  });
};

export const formatDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const timeAgo = (d?: string | null) => {
  if (!d) return 'never';
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'just now';
  const v = abs < 3600 ? `${Math.round(abs / 60)}m` : abs < 86400 ? `${Math.round(abs / 3600)}h` : `${Math.round(abs / 86400)}d`;
  return diff >= 0 ? `${v} ago` : `in ${v}`;
};

/** Value for <input type="datetime-local"> from an ISO date. */
export const toLocalInput = (d?: string | Date | null) => {
  if (!d) return '';
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

/** wa.me link for a phone number: 10-digit Indian numbers get the 91 country code. */
export const whatsAppUrl = (phone: string) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = '91' + d;
  return `https://wa.me/${d}`;
};

/** Whole-number percentage, "0%" when there is nothing to divide by. */
export const pct = (n: number, total: number) => `${total ? Math.round((n / total) * 100) : 0}%`;

/** Phone dialer link with the country code, so the keypad opens with the full number: "9876543210" -> "tel:+919876543210". */
export const telUrl = (phone: string) => {
  const raw = String(phone || '').trim();
  let d = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return `tel:+${d}`;
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  return d.length === 10 ? `tel:+91${d}` : `tel:${d}`;
};

/** Moving a lead into this stage asks for the date of surgery (the server checks it too). */
export const SURGERY_DATE_STAGE = 'OPD Schedule';

/** Moving a lead into this stage asks for the surgery cost (the server checks it too). */
export const SURGERY_COST_STAGE = 'IPD Done';

/** Surgery cost typed in a form: the number to send, or undefined when it is empty, invalid or unchanged. */
export const newSurgeryCost = (typed: string, current?: number | null) => {
  if (typed.trim() === '') return undefined;
  const n = Number(typed);
  return Number.isFinite(n) && n >= 0 && n !== current ? n : undefined;
};
/** Value for the surgery cost input. */
export const costInput = (v?: number | null) => (v === null || v === undefined ? '' : String(v));

/** Value for <input type="date"> (YYYY-MM-DD, local day) from an ISO date. */
export const toDateInput = (d?: string | Date | null) => toLocalInput(d).slice(0, 10);

/** Local midnight of a YYYY-MM-DD value, as ISO. */
export const fromDateInput = (v: string) => {
  if (!v) return '';
  const [y, m, day] = v.split('-').map(Number);
  return new Date(y, m - 1, day).toISOString();
};

/** Surgery date: "22 Dec 2026", with the time only when one was set. */
export const formatSurgeryDate = (d?: string | null) => {
  if (!d) return '';
  const dt = new Date(d);
  return dt.getHours() || dt.getMinutes() ? formatDateTime(d) : formatDate(d);
};

export const displayName = (u?: { name?: string; username: string } | null) => (u ? u.name || u.username : '');

export const errMsg = (e: unknown, fallback = 'Something went wrong') => (e instanceof Error ? e.message : fallback);
