import type { BirthChartData } from '@/types/astrology';
import type { ReturnChartSynthesis } from '@/types/return-synthesis';

export interface SolarReturnBriefing {
  returnDate: string;
  returnTime: string;
  timeZone: 'UTC';
  returnYear: number;
  daysToReturn: number;
  daysSinceReturn: number;
  isBirthdayWindow: boolean;
  ascendantSign: string;
  sunSign: string;
  moonSign: string;
  highlights: string[];
  annualTheme: string;
  profectionTheme: string;
  chart: BirthChartData;
  calculationSource?: 'swiss-real' | 'mock-fallback';
}

export type LunarEmotionalTone = 'supportive' | 'volatile' | 'reflective' | 'open';

export interface LunarReturnWeather {
  returnDate: string;
  returnTime: string;
  timeZone: 'UTC';
  nextReturnDate: string;
  daysIntoCycle: number;
  daysUntilNextReturn: number;
  moonSign: string;
  ascendantSign: string;
  emotionalTone: LunarEmotionalTone;
  headline: string;
  guidance: string;
  chart: BirthChartData;
  highlights: string[];
  calculationSource?: 'swiss-real' | 'mock-fallback';
}

export interface ReturnsPacket {
  birthTimeZone?: string;
  solarReturn: SolarReturnBriefing | null;
  lunarReturn: LunarReturnWeather | null;
  solarSynthesis: ReturnChartSynthesis | null;
  lunarSynthesis: ReturnChartSynthesis | null;
}