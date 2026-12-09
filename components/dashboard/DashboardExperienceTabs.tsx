'use client';

import { CalendarDays, CloudSun, Compass } from 'lucide-react';

export type DashboardExperienceTab = 'weather' | 'forecast' | 'you';

interface DashboardExperienceTabsProps {
  activeTab: DashboardExperienceTab;
  onWeather: () => void;
  onForecast: () => void;
  onYou: () => void;
}

const TABS = [
  { id: 'weather', label: 'Weather', icon: CloudSun, action: 'onWeather' },
  { id: 'forecast', label: 'Forecast', icon: CalendarDays, action: 'onForecast' },
  { id: 'you', label: 'You', icon: Compass, action: 'onYou' },
] as const;

export function DashboardExperienceTabs({
  activeTab,
  onWeather,
  onForecast,
  onYou,
}: DashboardExperienceTabsProps) {
  const actions = { onWeather, onForecast, onYou };
  return (
    <nav
      aria-label="Weather, Forecast, and You"
      className="sticky top-2 z-50 mx-auto mb-6 max-w-4xl rounded-2xl border border-slate-700/70 bg-slate-950/90 p-1.5 shadow-lg shadow-slate-950/40 backdrop-blur-md"
    >
      <div className="grid grid-cols-3 gap-1">
        {TABS.map(({ id, label, icon: Icon, action }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={actions[action]}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                active
                  ? id === 'you'
                    ? 'border-amber-400/45 bg-gradient-to-r from-amber-500/25 to-violet-500/20 text-amber-50 shadow-lg shadow-amber-500/10'
                    : 'border-sky-400/45 bg-gradient-to-r from-sky-500/25 to-cyan-500/15 text-sky-50 shadow-lg shadow-sky-500/10'
                  : 'border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
