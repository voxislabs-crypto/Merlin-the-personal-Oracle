export function normalizeAngle(longitude: number): number {
  return ((longitude % 360) + 360) % 360;
}

export function angleSeparation(left: number, right: number): number {
  const diff = Math.abs(normalizeAngle(left) - normalizeAngle(right));
  return diff > 180 ? 360 - diff : diff;
}

export type BodyLongitudeResolver = (date: string, time: string) => number | null;

export function formatDateYmd(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Calendar-day arithmetic is deliberately UTC-based so server timezone and DST cannot shift dates. */
export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Returns the difference between UTC calendar dates, not elapsed 24-hour periods. */
export function daysBetween(start: Date, end: Date): number {
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.round((endDay - startDay) / (24 * 60 * 60 * 1000));
}

export function findReturnMomentInWindow(options: {
  natalLongitude: number;
  startDate: Date;
  endDate: Date;
  time: string;
  resolveLongitude: BodyLongitudeResolver;
  stepHours?: number;
  endTime?: string;
}): { date: string; time: string; orb: number } | null {
  const { natalLongitude, startDate, endDate, time, resolveLongitude, stepHours = 24, endTime = time } = options;
  if (
    !Number.isFinite(natalLongitude) ||
    !Number.isFinite(startDate.getTime()) ||
    !Number.isFinite(endDate.getTime()) ||
    endDate < startDate ||
    !Number.isFinite(stepHours) ||
    stepHours <= 0 ||
    stepHours > 24
  ) return null;

  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!timeMatch) return null;
  const startHour = Number(timeMatch[1]);
  const startMinute = Number(timeMatch[2]);
  const endTimeMatch = /^(\d{1,2}):(\d{2})$/.exec(endTime);
  if (!endTimeMatch) return null;
  const endHour = Number(endTimeMatch[1]);
  const endMinute = Number(endTimeMatch[2]);
  if (startHour > 23 || startMinute > 59 || endHour > 23 || endMinute > 59) return null;

  let best: { date: string; time: string; orb: number } | null = null;
  const start = new Date(startDate);
  start.setUTCHours(startHour, startMinute, 0, 0);
  const end = new Date(endDate);
  end.setUTCHours(endHour, endMinute, 0, 0);
  const stepMilliseconds = stepHours * 60 * 60 * 1000;

  // Advance on a single UTC timeline: midnight rollover advances the date automatically.
  for (let timestamp = start.getTime(); timestamp <= end.getTime(); timestamp += stepMilliseconds) {
    const cursor = new Date(timestamp);
    const date = formatDateYmd(cursor);
    const timeLabel = `${String(cursor.getUTCHours()).padStart(2, '0')}:${String(cursor.getUTCMinutes()).padStart(2, '0')}`;
    const longitude = resolveLongitude(date, timeLabel);
    if (longitude === null || !Number.isFinite(longitude)) continue;
    const orb = angleSeparation(longitude, natalLongitude);
    if (!best || orb < best.orb) best = { date, time: timeLabel, orb: Math.round(orb * 1000) / 1000 };
  }
  return best;
}


/** Builds an anniversary-centered UTC search window; Feb 29 normalizes to Mar 1 in non-leap years. */
export function buildSolarReturnSearchWindow(
  birthDate: string,
  targetYear: number,
  windowDays = 2,
): { startDate: Date; endDate: Date } | null {
  const parts = birthDate.split('-').map(Number);
  if (birthDate.length !== 10 || parts.length !== 3 || !Number.isInteger(targetYear) || !Number.isInteger(windowDays) || windowDays < 0) return null;
  const [year, monthValue, day] = parts;
  const month = monthValue - 1;
  const birth = new Date(Date.UTC(year, month, day, 12));
  if (birth.getUTCFullYear() !== year || birth.getUTCMonth() !== month || birth.getUTCDate() !== day) return null;
  const anniversary = new Date(Date.UTC(targetYear, month, day, 12));
  return {
    startDate: new Date(Date.UTC(anniversary.getUTCFullYear(), anniversary.getUTCMonth(), anniversary.getUTCDate() - windowDays, 12)),
    endDate: new Date(Date.UTC(anniversary.getUTCFullYear(), anniversary.getUTCMonth(), anniversary.getUTCDate() + windowDays, 12)),
  };
}

/** Converts a local wall-clock birth timestamp to the UTC date/time consumed by Swiss Ephemeris. */
export function normalizeUtcBirth(
  birthDate: string,
  birthTime: string,
  timezoneOffset?: number,
): { utcBirthDate: string; utcBirthTime: string } {
  if (typeof timezoneOffset !== 'number' || !Number.isFinite(timezoneOffset)) {
    return { utcBirthDate: birthDate, utcBirthTime: birthTime };
  }

  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  const timeParts = /^(\d{1,2}):(\d{2})$/.exec(birthTime);
  if (!dateParts || !timeParts) throw new RangeError('Birth date or time is invalid.');

  const [year, month, day] = dateParts.slice(1).map(Number);
  const [hours, minutes] = timeParts.slice(1).map(Number);
  const validatedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    validatedDate.getUTCFullYear() !== year ||
    validatedDate.getUTCMonth() !== month - 1 ||
    validatedDate.getUTCDate() !== day ||
    hours > 23 ||
    minutes > 59
  ) {
    throw new RangeError('Birth date or time is invalid.');
  }

  const offsetHours = Math.abs(timezoneOffset) > 16 ? timezoneOffset / 60 : timezoneOffset;
  if (Math.abs(offsetHours) > 14) throw new RangeError('Timezone offset is outside the supported range.');

  const localMs = Date.UTC(year, month - 1, day, hours, minutes, 0);
  const utcDate = new Date(localMs - offsetHours * 60 * 60 * 1000);
  return {
    utcBirthDate: utcDate.toISOString().slice(0, 10),
    utcBirthTime: `${String(utcDate.getUTCHours()).padStart(2, '0')}:${String(utcDate.getUTCMinutes()).padStart(2, '0')}`,
  };
}
