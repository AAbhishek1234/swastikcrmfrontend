import type { LeadFilters } from './api';

/** Every filter the Leads list understands (also the URL query keys). */
export const FILTER_KEYS: (keyof LeadFilters)[] = [
  'status', 'source', 'assignee', 'priority', 'tag', 'followUp', 'dateFrom', 'dateTo', 'untouched', 'sort', 'search',
  'diseaseCategory', 'diseaseName', 'appointmentType', 'paymentMode', 'lostReason', 'city', 'hospital', 'doctor', 'referralAgent',
  'ageMin', 'ageMax', 'appointmentFrom', 'appointmentTo', 'surgeryFrom', 'surgeryTo', 'wonFrom', 'wonTo',
];

/** Filters shown directly (Leads toolbar, lead page side list); the rest sit under "More filters". */
export const QUICK_KEYS: (keyof LeadFilters)[] = ['status', 'assignee', 'source', 'sort', 'search'];

/**
 * Filters are remembered per user in this browser, so a reload or a trip to another page keeps them.
 * The Leads page and the list beside a lead share them.
 */
const storeKey = (userId: string) => `crm.leadFilters.${userId}`;

export type SavedLeadView = { filters: LeadFilters; limit?: number };

export function loadLeadView(userId: string): SavedLeadView {
  try {
    const raw = JSON.parse(localStorage.getItem(storeKey(userId)) || '{}') as { filters?: Record<string, unknown>; limit?: number };
    const filters: LeadFilters = { sort: 'newest' };
    FILTER_KEYS.forEach((k) => { const v = raw.filters?.[k]; if (v) (filters as Record<string, string>)[k] = String(v); });
    return { filters, limit: raw.limit };
  } catch { return { filters: { sort: 'newest' } }; }
}

export function saveLeadView(userId: string, view: SavedLeadView) {
  try {
    localStorage.setItem(storeKey(userId), JSON.stringify(view));
    window.dispatchEvent(new CustomEvent('crm:lead-view', { detail: userId }));
  } catch { /* storage full or blocked */ }
}

/** Gold background on a filter that is in use, so it is clear which ones are set. */
export const activeCls = (on: unknown) => (on ? '!border-gold !bg-gold/10 !text-gold font-medium' : '');

export const sortOptions = (isManager: boolean) => [
  { value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'updated', label: 'Recently updated' },
  { value: 'followup', label: 'Follow-up date' }, { value: 'appointment', label: 'Appointment date' }, { value: 'surgery', label: 'Surgery date' },
  ...(isManager ? [{ value: 'value', label: 'Estimated value' }] : []), { value: 'name', label: 'Name A–Z' },
];
