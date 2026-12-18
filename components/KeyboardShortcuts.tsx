'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Keyboard } from 'lucide-react';
import { Modal } from './ui';
import { LeadFormModal } from './LeadActions';
import { useCrm } from '../lib/store/store';

/** Search box on the Leads page that "/" focuses. */
export const LEAD_SEARCH_ID = 'lead-search';

const GO_TO: Record<string, { href: string; label: string; manager?: boolean }> = {
  d: { href: '/dashboard', label: 'Dashboard' },
  l: { href: '/leads', label: 'Leads' },
  p: { href: '/pipeline', label: 'Pipeline' },
  t: { href: '/tasks', label: 'Follow-ups & Tasks' },
  c: { href: '/calls', label: 'Call Logs' },
  r: { href: '/reports', label: 'Reports' },
  s: { href: '/settings', label: 'Settings', manager: true },
};

/** True while the user is typing, so letters never trigger a shortcut. */
const isTyping = (el: EventTarget | null) => {
  const t = el as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
};

/** Focuses the Leads search box once it is on the page (it appears after navigation). */
const focusLeadSearch = () => {
  let tries = 0;
  const tick = () => {
    const el = document.getElementById(LEAD_SEARCH_ID) as HTMLInputElement | null;
    if (el) { el.focus(); el.select(); return; }
    if (++tries < 100) setTimeout(tick, 50);
  };
  tick();
};

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex min-w-[1.6rem] justify-center rounded-md border border-border-subtle bg-bg-primary/60 px-1.5 py-0.5 font-mono text-[11px] text-text-primary shadow-sm">{children}</kbd>;
}

/**
 * App-wide keyboard shortcuts:
 *   /       search leads          N    add a lead
 *   G then D/L/P/T/C/R/S          go to a page
 *   ?       list of shortcuts     Esc  close a popup
 */
export default function KeyboardShortcuts() {
  const router = useRouter();
  const pathname = usePathname();
  const { isManager } = useCrm();
  const [help, setHelp] = useState(false);
  const [addLead, setAddLead] = useState(false);
  const gPressedAt = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      // Leave open popups alone (their own keys, e.g. Esc, still work)
      if (document.querySelector('[aria-modal="true"]')) return;
      const key = e.key.toLowerCase();

      // Second key of "G then …"
      if (Date.now() - gPressedAt.current < 1500) {
        gPressedAt.current = 0;
        const dest = GO_TO[key];
        if (dest && (!dest.manager || isManager)) { e.preventDefault(); router.push(dest.href); }
        return;
      }

      if (e.key === '?') { e.preventDefault(); setHelp(true); return; }
      if (e.key === '/') {
        e.preventDefault();
        if (pathname !== '/leads') router.push('/leads');
        focusLeadSearch();
        return;
      }
      if (key === 'n' && !e.shiftKey) { e.preventDefault(); setAddLead(true); return; }
      if (key === 'g' && !e.shiftKey) { gPressedAt.current = Date.now(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, pathname, isManager]);

  const rows: [React.ReactNode, string][] = [
    [<Kbd key="k">/</Kbd>, 'Search leads'],
    [<Kbd key="k">N</Kbd>, 'Add a new lead'],
    ...Object.entries(GO_TO)
      .filter(([, d]) => !d.manager || isManager)
      .map(([k, d]): [React.ReactNode, string] => [<span key="k" className="inline-flex items-center gap-1"><Kbd>G</Kbd><span className="text-[10px] text-text-muted">then</span><Kbd>{k.toUpperCase()}</Kbd></span>, `Go to ${d.label}`]),
    [<Kbd key="k">?</Kbd>, 'Show this list'],
    [<Kbd key="k">Esc</Kbd>, 'Close a popup'],
    [<span key="k" className="inline-flex items-center gap-1"><Kbd>Ctrl</Kbd><span className="text-[10px] text-text-muted">+</span><Kbd>Enter</Kbd></span>, 'Save a remark or note'],
  ];

  return (
    <>
      <Modal open={help} onClose={() => setHelp(false)} size="sm" title="Keyboard shortcuts" icon={<Keyboard className="w-4 h-4" />}>
        <ul className="divide-y divide-border-faint text-sm">
          {rows.map(([keys, label]) => (
            <li key={label} className="flex items-center justify-between gap-4 py-2">
              <span className="text-text-secondary">{label}</span>
              {keys}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-text-muted">Shortcuts do not work while you are typing in a box.</p>
      </Modal>
      <LeadFormModal open={addLead} onClose={() => setAddLead(false)} onSaved={(l) => router.push(`/leads/${l._id}`)} />
    </>
  );
}
