import { computeAnnualProfection } from '@/lib/astrology/profections';
import { shouldShowAnnualBriefing } from '@/lib/astrology/returns-display';
import {
  addDays,
  angleSeparation,
  buildSolarReturnSearchWindow,
  daysBetween,
  findReturnMomentInWindow,
  formatDateYmd,
} from '@/lib/astrology/returns-utils';

describe('return chart utilities', () => {
  it('finds the closest return moment in a scanning window', () => {
    const natalLongitude = 120;
    const result = findReturnMomentInWindow({
      natalLongitude,
      startDate: new Date('2026-08-10T12:00:00Z'),
      endDate: new Date('2026-08-16T12:00:00Z'),
      time: '12:00',
      resolveLongitude: (date) => {
        const day = Number(date.slice(-2));
        return (110 + day) % 360;
      },
    });

    expect(result).not.toBeNull();
    expect(result?.orb).toBeLessThanOrEqual(5);
  });

  it('advances the date when sub-daily sampling crosses midnight', () => {
    const samples: string[] = [];
    const result = findReturnMomentInWindow({
      natalLongitude: 0,
      startDate: new Date('2026-03-08T12:00:00Z'),
      endDate: new Date('2026-03-09T12:00:00Z'),
      time: '21:00',
      stepHours: 6,
      resolveLongitude: (date, time) => {
        samples.push(`${date}T${time}Z`);
        return date === '2026-03-09' && time === '03:00' ? 0 : 30;
      },
    });

    expect(samples).toEqual([
      '2026-03-08T21:00Z',
      '2026-03-09T03:00Z',
      '2026-03-09T09:00Z',
      '2026-03-09T15:00Z',
      '2026-03-09T21:00Z',
    ]);
    expect(result).toEqual({ date: '2026-03-09', time: '03:00', orb: 0 });
  });

  it('centers leap-day solar returns on March 1 in non-leap target years', () => {
    const window = buildSolarReturnSearchWindow('2000-02-29', 2027);
    expect(window && formatDateYmd(window.startDate)).toBe('2027-02-27');
    expect(window && formatDateYmd(window.endDate)).toBe('2027-03-03');
    expect(buildSolarReturnSearchWindow('2001-02-29', 2027)).toBeNull();
  });

  it('does not sample a lunar return after the current UTC instant', () => {
    const samples: string[] = [];
    findReturnMomentInWindow({
      natalLongitude: 0,
      startDate: new Date('2026-03-08T12:00:00Z'),
      endDate: new Date('2026-03-09T12:00:00Z'),
      time: '21:00',
      endTime: '02:00',
      stepHours: 3,
      resolveLongitude: (date, time) => {
        samples.push(`${date}T${time}Z`);
        return 1;
      },
    });
    expect(samples).toEqual(['2026-03-08T21:00Z', '2026-03-09T00:00Z']);
  });

  it('uses UTC calendar arithmetic across daylight-saving boundaries', () => {
    const beforeSpringForward = new Date('2026-03-07T18:00:00Z');
    const afterSpringForward = addDays(beforeSpringForward, 2);

    expect(formatDateYmd(afterSpringForward)).toBe('2026-03-09');
    expect(daysBetween(beforeSpringForward, new Date('2026-03-09T17:00:00Z'))).toBe(2);
    expect(daysBetween(new Date('2026-11-01T05:00:00Z'), new Date('2026-11-02T06:00:00Z'))).toBe(1);
  });

  it('rejects invalid scan windows and time labels', () => {
    const resolver = jest.fn(() => 0);
    expect(findReturnMomentInWindow({
      natalLongitude: 0,
      startDate: new Date('2026-01-02T00:00:00Z'),
      endDate: new Date('2026-01-01T00:00:00Z'),
      time: '12:00',
      resolveLongitude: resolver,
    })).toBeNull();
    expect(findReturnMomentInWindow({
      natalLongitude: 0,
      startDate: new Date('2026-01-01T00:00:00Z'),
      endDate: new Date('2026-01-02T00:00:00Z'),
      time: '25:00',
      resolveLongitude: resolver,
    })).toBeNull();
    expect(resolver).not.toHaveBeenCalled();
  });

  it('measures angular separation correctly', () => {
    expect(angleSeparation(10, 350)).toBe(20);
    expect(angleSeparation(0, 180)).toBe(180);
  });

  it('shows annual briefing inside birthday window', () => {
    const visible = shouldShowAnnualBriefing({
      returnDate: '2026-08-14',
      returnTime: '12:21',
      returnYear: 2026,
      daysToReturn: 12,
      daysSinceReturn: 0,
      isBirthdayWindow: true,
      ascendantSign: 'Scorpio',
      sunSign: 'Leo',
      moonSign: 'Cancer',
      highlights: ['Solar return Sun in Leo'],
      annualTheme: 'Test theme',
      profectionTheme: computeAnnualProfection('Scorpio', 42).themeOfYear,
      chart: { positions: [], ascendant: { longitude: 0, sign: 'Scorpio', degree: 0, minute: 0 }, mc: { longitude: 0, sign: 'Leo', degree: 0, minute: 0 }, houses: [] },
    });

    expect(visible).toBe(true);
  });

  it('formats stable UTC YMD strings', () => {
    expect(formatDateYmd(new Date('2026-06-25T15:00:00Z'))).toBe('2026-06-25');
  });
});
