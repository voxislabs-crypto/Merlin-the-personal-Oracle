import 'server-only';

import tzLookup from 'tz-lookup';

export interface UtcBirthTimestamp {
  utcBirthDate: string;
  utcBirthTime: string;
  timeZone: string;
  appliedOffsetHours: number;
}

/**
 * Resolve the birthplace's IANA zone from coordinates and convert its local
 * wall-clock birth time to the UTC instant required by Swiss Ephemeris.
 * Ambiguous fall-back times choose the earlier occurrence; nonexistent
 * spring-forward wall times are rejected rather than silently shifted.
 */
export function normalizeBirthTimeFromCoordinates(
  birthDate: string,
  birthTime: string,
  latitude: number,
  longitude: number,
): UtcBirthTimestamp {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(birthTime);
  if (!dateMatch || !timeMatch || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new RangeError('Birth date, time, or coordinates are invalid.');
  }

  const [year, month, day] = dateMatch.slice(1).map(Number);
  const [hour, minute] = timeMatch.slice(1).map(Number);
  const wallClockMs = Date.UTC(year, month - 1, day, hour, minute);
  const validDate = new Date(wallClockMs);
  if (validDate.getUTCFullYear() !== year || validDate.getUTCMonth() !== month - 1 ||
      validDate.getUTCDate() !== day || hour > 23 || minute > 59) {
    throw new RangeError('Birth date or time is invalid.');
  }

  const timeZone = tzLookup(latitude, longitude);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const matchingInstants: number[] = [];
  const offsets = new Set<number>();
  for (let delta = -36; delta <= 36; delta += 6) {
    const sample = wallClockMs + delta * 60 * 60 * 1000;
    const parts = Object.fromEntries(formatter.formatToParts(new Date(sample))
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]));
    const representedWallMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    offsets.add(representedWallMs - sample);
  }

  offsets.forEach((offset) => {
    const candidate = wallClockMs - offset;
    const parts = Object.fromEntries(formatter.formatToParts(new Date(candidate))
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]));
    if (parts.year === year && parts.month === month && parts.day === day &&
        parts.hour === hour && parts.minute === minute) {
      matchingInstants.push(candidate);
    }
  });

  if (!matchingInstants.length) {
    throw new RangeError('Birth time does not exist in the birthplace timezone because of a daylight-saving transition.');
  }

  const utc = new Date(Math.min(...matchingInstants));
  return {
    appliedOffsetHours: (wallClockMs - utc.getTime()) / (60 * 60 * 1000),
    utcBirthDate: utc.toISOString().slice(0, 10),
    utcBirthTime: `${String(utc.getUTCHours()).padStart(2, '0')}:${String(utc.getUTCMinutes()).padStart(2, '0')}`,
    timeZone,
  };
}
