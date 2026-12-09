'use client';

import React from 'react';
import type { TodayOracleBrief } from '@/lib/atmosphere/today-oracle/types';

interface TodayOracleCardProps {
  brief: TodayOracleBrief | null;
  loading?: boolean;
  error?: string | null;
}

const POLARITY_STYLES = {
  supportive: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100',
  challenging: 'border-rose-300/30 bg-rose-300/10 text-rose-100',
  mixed: 'border-amber-300/30 bg-amber-300/10 text-amber-100',
  neutral: 'border-slate-300/20 bg-slate-300/5 text-slate-200',
} as const;

const SLOT_STYLES = [
  'border-violet-300/15 bg-violet-300/[0.04]',
  'border-cyan-300/15 bg-cyan-300/[0.04]',
  'border-amber-300/15 bg-amber-300/[0.04]',
  'border-emerald-300/15 bg-emerald-300/[0.04]',
];

export function TodayOracleCard({ brief, loading = false, error }: TodayOracleCardProps) {
  if (!brief && !loading && !error) return null;

  if (loading) {
    return (
      <section
        aria-label="Deterministic Today Oracle"
        className="rounded-2xl border border-violet-300/20 bg-slate-950/50 p-5 animate-pulse"
      >
        <div className="h-3 w-1/4 rounded bg-violet-300/20" />
        <div className="mt-4 h-4 w-2/3 rounded bg-white/10" />
        <div className="mt-3 h-3 w-full rounded bg-white/10" />
      </section>
    );
  }

  if (error || !brief) {
    return (
      <section
        aria-label="Deterministic Today Oracle"
        className="rounded-2xl border border-rose-300/20 bg-rose-950/20 p-5"
      >
        <h3 className="text-sm font-semibold text-rose-100">Today Oracle unavailable</h3>
        <p className="mt-2 text-sm leading-6 text-rose-100/75">
          {error || 'The deterministic reading could not be assembled.'}
        </p>
      </section>
    );
  }

  const slots = [
    { label: 'What', text: brief.whatHappening },
    { label: 'Why me', text: brief.whyItMatters },
    { label: 'How to ride it', text: brief.howToRide },
    { label: "Today's move", text: brief.move },
  ];

  return (
    <section
      aria-label="Deterministic Today Oracle"
      className="rounded-2xl border border-violet-300/20 bg-slate-950/50 p-4 md:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-violet-200/75">
            Deterministic Today Oracle
          </p>
          <h3 className="mt-1 text-lg font-semibold text-white">{brief.themeLabel}</h3>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs capitalize ${POLARITY_STYLES[brief.polarity]}`}>
          {brief.polarity === 'neutral' ? 'Unscored' : brief.polarity}
        </span>
      </div>

      <ol className="grid gap-3">
        {slots.map((slot, index) => (
          <li
            key={slot.label}
            className={`rounded-xl border p-3.5 ${SLOT_STYLES[index]}`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300/75">
              {index + 1}. {slot.label}
            </p>
            <p className="mt-1.5 text-sm leading-6 text-slate-100">{slot.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-slate-400">
        Evidence-led copy; Core and Mask shape framing, not weather scores.
      </p>
    </section>
  );
}
