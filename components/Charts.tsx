'use client';

import { useState } from 'react';

/**
 * Single-series column chart for a daily trend. One hue (gold), 4px rounded tops anchored
 * to the baseline, 2px gaps, recessive axis, hover tooltip per column.
 */
export function ColumnTrend({ data, valueKey, label, height = 180 }: {
  data: { date: string; [k: string]: number | string }[]; valueKey: string; label: string; height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => Number(d[valueKey]) || 0);
  const max = Math.max(1, ...values);
  const ticks = [max, Math.round(max / 2), 0];
  const fmt = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <div>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-[10px] text-text-faint text-right w-6" style={{ height }}>
          {ticks.map((t, i) => <span key={i}>{t}</span>)}
        </div>
        <div className="relative flex-1" style={{ height }}>
          {ticks.map((_, i) => (
            <div key={i} className="absolute left-0 right-0 border-t border-border-faint" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d, i) => {
              const v = values[i];
              return (
                <div key={d.date} className="relative flex-1 h-full flex items-end cursor-default"
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <div className="w-full rounded-t-[4px] transition-opacity"
                    style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0, background: 'var(--color-gold)', opacity: hover === null || hover === i ? 1 : 0.45 }} />
                  {hover === i && (
                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-10 bg-bg-secondary border border-border-subtle rounded-lg px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-xl pointer-events-none">
                      <div className="text-text-muted">{fmt(d.date)}</div>
                      <div className="text-text-primary font-semibold">{v} {label}</div>
                    </div>
                  )}
                </div>
              ); 
            })}
          </div>
        </div>
      </div>
      <div className="flex justify-between text-[10px] text-text-faint mt-1.5 pl-8">
        <span>{data[0] && fmt(data[0].date)}</span>
        <span>{total} {label} total</span>
        <span>{data.length > 0 && fmt(data[data.length - 1].date)}</span>
      </div>
    </div>
  );
}

/** Horizontal bars for ranked categories. Colour comes from the entity (e.g. stage colour) or one neutral hue. */
export function BarList({ items, valueSuffix = '', emptyLabel = 'No data yet', onClick }: {
  items: { label: string; value: number; color?: string; sub?: string }[]; valueSuffix?: string; emptyLabel?: string; onClick?: (label: string) => void;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length || items.every((i) => !i.value)) return <p className="text-xs text-text-muted py-6 text-center">{emptyLabel}</p>;
  return (
    <div className="space-y-3">
      {items.map((it) => (
        <div key={it.label} className={onClick ? 'cursor-pointer group' : ''} onClick={() => onClick?.(it.label)}
          title={`${it.label}: ${it.value}${valueSuffix}${it.sub ? ` · ${it.sub}` : ''}`}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-text-secondary group-hover:text-text-primary truncate">{it.label}</span>
            <span className="text-text-primary font-medium tabular-nums ml-3 shrink-0">
              {it.value}{valueSuffix}{it.sub && <span className="text-text-muted font-normal"> · {it.sub}</span>}
            </span>
          </div>
          <div className="w-full bg-bg-primary/60 h-2 rounded-full overflow-hidden">
            <div className="h-2 rounded-full" style={{ width: `${(it.value / max) * 100}%`, background: it.color || 'var(--color-gold)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Progress toward a target, e.g. daily calls. */
export function TargetMeter({ value, target, label }: { value: number; target: number; label: string }) {
  const pct = target ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-text-secondary">{label}</span>
        <span className="text-text-primary font-medium">{value}{target ? ` / ${target}` : ''}</span>
      </div>
      <div className="w-full bg-bg-primary/60 h-2.5 rounded-full overflow-hidden">
        <div className="h-2.5 rounded-full bg-emerald-500" style={{ width: `${target ? pct : 0}%` }} />
      </div>
      {!target && <p className="text-[10px] text-text-faint mt-1">No daily target set</p>}
    </div>
  );
}
