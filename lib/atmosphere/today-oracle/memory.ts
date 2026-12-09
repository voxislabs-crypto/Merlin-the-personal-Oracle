import { isValidCalendarDate } from '@/lib/datetime/local-calendar';
import type { TodayMoveMemory, TodayOracleThemeId } from '@/lib/atmosphere/today-oracle/types';

const STORAGE_PREFIX = 'merlin:today-oracle:move:v1:';
const THEME_IDS = new Set<TodayOracleThemeId>([
  'emotional-restraint',
  'emotional-heat',
  'communication-friction',
  'communication-opening',
  'identity-pressure',
  'relationship-value',
  'action-block',
  'action-surge',
  'structure-duty',
  'expansion-opening',
  'sudden-shift',
  'fog-clarity',
  'power-dynamics',
  'home-mood',
  'general-signal',
  'neutral',
]);

function storageKey(userId?: string | null): string {
  return `${STORAGE_PREFIX}${userId || 'anonymous'}`;
}

function isTodayMoveMemory(value: unknown): value is TodayMoveMemory {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.date === 'string' &&
    isValidCalendarDate(record.date) &&
    typeof record.themeId === 'string' &&
    THEME_IDS.has(record.themeId as TodayOracleThemeId) &&
    typeof record.factKey === 'string' &&
    typeof record.move === 'string'
  );
}

export function readTodayMoveMemory(userId?: string | null): TodayMoveMemory | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isTodayMoveMemory(parsed)) return parsed;
    console.warn('[TodayOracle] Stored move memory has an invalid shape.');
    return null;
  } catch (error) {
    console.warn('[TodayOracle] Could not read move memory from local storage.', error);
    return null;
  }
}

export function writeTodayMoveMemory(
  memory: TodayMoveMemory,
  userId?: string | null,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(memory));
  } catch (error) {
    console.warn('[TodayOracle] Could not save move memory to local storage.', error);
  }
}
