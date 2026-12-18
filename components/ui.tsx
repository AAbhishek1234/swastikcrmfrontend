'use client';

import React, { useEffect } from 'react';
import { SyncLoader } from 'react-spinners';
import { X } from 'lucide-react';
import { useCrm } from '../lib/store/store';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ── Buttons ──
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-gold hover:bg-gold-light text-bg-primary font-semibold',
  secondary: 'bg-card-bg hover:bg-card-bg-hover border border-border-subtle text-text-primary',
  ghost: 'hover:bg-card-bg-hover text-text-secondary hover:text-text-primary',
  danger: 'bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400',
  success: 'bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400',
};

export function Button({
  variant = 'secondary', size = 'md', loading, className, children, ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm',
        BTN[variant], className,
      )}
    >
      {loading && <Spinner size={4} color="currentColor" />}
      {children}
    </button>
  );
}

// ── Form controls ──
export const inputCls = 'w-full min-w-0 px-3 py-2 rounded-xl bg-bg-primary/50 border border-border-subtle text-sm text-text-primary placeholder:text-text-faint focus:outline-none focus:border-gold';

export function Field({ label, required, hint, error, children, className }: { label: string; required?: boolean; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx('block space-y-1.5 min-w-0', className)}>
      <span className="text-[10px] text-text-muted uppercase font-medium tracking-wide">
        {label} {required && <span className="text-rose-400">*</span>}
      </span>
      {children}
      {error ? <span className="block text-[10px] text-rose-500">{error}</span> : hint && <span className="block text-[10px] text-text-faint">{hint}</span>}
    </label>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} {...rest} className={cx(inputCls, className)} />;
  }
);

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(inputCls, 'min-h-[80px] resize-y', className)} />;
}

export function Select({
  options, className, placeholder, ...rest
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> & { options: (string | { value: string; label: string })[]; placeholder?: string }) {
  return (
    <select {...rest} className={cx(inputCls, 'cursor-pointer [&>option]:bg-bg-secondary [&>option]:text-text-primary', className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        const l = typeof o === 'string' ? o : o.label;
        return <option key={v} value={v}>{l}</option>;
      })}
    </select>
  );
}

// ── Modal ──
export function Modal({
  open, onClose, title, subtitle, icon, children, footer, size = 'md',
}: {
  open: boolean; onClose: () => void; title: string; subtitle?: string; icon?: React.ReactNode;
  children: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cx('w-full bg-bg-secondary border border-border-subtle rounded-2xl shadow-2xl flex flex-col max-h-[92vh]', w)}>
        <div className="px-4 sm:px-6 py-4 border-b border-border-subtle flex items-center justify-between gap-3">
          <div>
            {subtitle && <span className="text-[10px] text-text-muted uppercase tracking-wider">{subtitle}</span>}
            <h3 className="text-lg font-heading text-gold font-semibold flex items-center gap-2">{icon}{title}</h3>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-card-bg-hover text-text-secondary hover:text-text-primary cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>
        {footer && <div className="px-4 sm:px-6 py-4 border-t border-border-subtle flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}

// ── Badges ──
export function StageBadge({ status, className }: { status: string; className?: string }) {
  const { stageColor } = useCrm();
  const c = stageColor(status);
  return (
    <span className={cx('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs border font-medium text-text-primary whitespace-nowrap', className)}
      style={{ backgroundColor: `${c}1A`, borderColor: `${c}55` }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} />
      {status}
    </span>
  );
}

const PRIORITY_CLS: Record<string, string> = {
  Hot: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
  High: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  Medium: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
  Low: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30',
};
export function PriorityBadge({ priority }: { priority?: string }) {
  if (!priority) return null;
  return <span className={cx('px-2 py-0.5 rounded text-[10px] border font-semibold uppercase tracking-wide', PRIORITY_CLS[priority])}>{priority}</span>;
}

export function Tag({ children, onRemove }: { children: React.ReactNode; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] bg-gold/10 text-gold border border-gold/20">
      {children}
      {onRemove && <button type="button" onClick={onRemove} className="hover:text-rose-400 cursor-pointer"><X className="w-3 h-3" /></button>}
    </span>
  );
}

// ── Misc ──
/** WhatsApp logo (lucide has no brand icons). Uses currentColor; WHATSAPP_GREEN gives the brand colour. */
export const WHATSAPP_GREEN = 'text-[#25D366]';
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cx('w-4 h-4 shrink-0', className)}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

/**
 * The app's one loader: three bouncing dots in the Swastik brand colour.
 * Uses the theme variable, so it follows light / dark mode. Pass color="currentColor" inside buttons.
 */
export function Spinner({ size = 9, color = 'var(--color-gold)', className }: { size?: number; color?: string; className?: string }) {
  return (
    <span role="status" aria-label="Loading" className={cx('inline-flex items-center leading-none', className)}>
      <SyncLoader size={size} margin={Math.max(1, Math.round(size / 3))} color={color} speedMultiplier={0.9} />
    </span>
  );
}

export function Loading({ label = 'Loading...' }: { label?: string }) {
  return <div className="py-16 flex flex-col items-center justify-center gap-3 text-text-muted text-sm"><Spinner />{label}</div>;
}

export function Empty({ icon, title, hint, action }: { icon?: React.ReactNode; title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="py-14 text-center space-y-2">
      {icon && <div className="mx-auto w-12 h-12 rounded-2xl bg-card-bg border border-border-subtle flex items-center justify-center text-text-muted">{icon}</div>}
      <p className="text-sm text-text-secondary">{title}</p>
      {hint && <p className="text-xs text-text-muted">{hint}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function Card({ title, action, children, className, bodyClassName }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <div className={cx('bg-card-bg border border-border-subtle rounded-2xl', className)}>
      {title && (
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-3">
          <h4 className="text-sm font-heading text-gold">{title}</h4>
          {action}
        </div>
      )}
      {/* bodyClassName replaces the default padding: both set padding, so adding them together never let p-0 win */}
      <div className={bodyClassName ?? 'p-4 sm:p-5'}>{children}</div>
    </div>
  );
}

export function StatTile({ label, value, sub, icon, tone = 'gold', onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode; tone?: 'gold' | 'blue' | 'green' | 'rose' | 'purple'; onClick?: () => void }) {
  const toneCls = {
    gold: 'bg-gold/10 border-gold/20 text-gold',
    blue: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
    green: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    rose: 'bg-rose-500/10 border-rose-500/20 text-rose-400',
    purple: 'bg-purple-500/10 border-purple-500/20 text-purple-400',
  }[tone];
  return (
    <div onClick={onClick} className={cx('bg-card-bg border border-border-subtle p-4 sm:p-5 rounded-2xl flex items-start justify-between gap-3', onClick && 'cursor-pointer hover:bg-card-bg-hover transition-colors')}>
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] text-text-muted uppercase tracking-wider line-clamp-2 break-words" title={label}>{label}</span>
        <div className="text-xl sm:text-2xl font-heading text-text-primary mt-1 font-semibold truncate">{value}</div>
        {sub && <div className="text-[11px] text-text-muted mt-1">{sub}</div>}
      </div>
      {/* Small phones: no icon, so the label and number get the full tile width */}
      {icon && <div className={cx('w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-xl border max-[400px]:hidden flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4 sm:[&>svg]:w-5 sm:[&>svg]:h-5', toneCls)}>{icon}</div>}
    </div>
  );
}

/**
 * `wrap`: long tab lists flow onto a second line instead of scrolling sideways.
 * `phoneGrid`: on phones the tabs sit in a 2-column grid (all visible, no sideways scroll); a row from `sm` up.
 */
export function Tabs<T extends string>({ tabs, value, onChange, wrap, phoneGrid }: { tabs: { value: T; label: React.ReactNode }[]; value: T; onChange: (v: T) => void; wrap?: boolean; phoneGrid?: boolean }) {
  return (
    <div className={cx('gap-1 p-1 bg-card-bg border border-border-subtle rounded-xl max-w-full',
      phoneGrid ? 'grid grid-cols-2 sm:flex sm:overflow-x-auto no-scrollbar' : wrap ? 'flex flex-wrap w-fit' : 'flex overflow-x-auto no-scrollbar')}>
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={cx('px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
            value === t.value ? 'bg-gold text-bg-primary' : 'text-text-secondary hover:text-text-primary hover:bg-card-bg-hover')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'w-7 h-7 text-[11px]', md: 'w-9 h-9 text-sm', lg: 'w-14 h-14 text-xl' }[size];
  return (
    <div className={cx('rounded-full bg-gold/10 border border-gold/20 flex items-center justify-center font-semibold text-gold shrink-0', s)}>
      {(name || '?').trim()[0]?.toUpperCase()}
    </div>
  );
}
