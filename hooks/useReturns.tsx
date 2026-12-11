import { useCallback, useState } from 'react';

import type { ReturnsPacket } from '@/lib/astrology/returns-types';
import type { BirthData } from '@/components/astrology/BirthChartCalculator';

export type { ReturnsPacket } from '@/lib/astrology/returns-types';

export function useReturns() {
  const [returnsPacket, setReturnsPacket] = useState<ReturnsPacket | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const calculateReturns = useCallback(async (birthData: BirthData): Promise<ReturnsPacket | null> => {
    setLoading(true);
    setError(null);

    const now = new Date();
    // Use the browser timezone's historical offset at the birth datetime, not today's DST offset.
    // A birthplace timezone distinct from the browser timezone still requires an explicit zone selector.
    const birthLocalDate = new Date(`${birthData.date}T${birthData.time}:00`);
    const timezoneOffsetHours = -birthLocalDate.getTimezoneOffset() / 60;
    const clientDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const cacheKey = `merlin_returns_v3_${clientDate}_${birthData.date}_${birthData.time}_${timezoneOffsetHours}_${birthData.latitude.toFixed(3)}_${birthData.longitude.toFixed(3)}`;

    try {
      if (typeof window !== 'undefined') {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          try {
            const cached = JSON.parse(cachedRaw) as { data: ReturnsPacket; timestamp: number };
            if (Date.now() - cached.timestamp < 12 * 60 * 60 * 1000) {
              setReturnsPacket(cached.data);
              return cached.data;
            }
          } catch {
            // ignore malformed cache
          }
        }
      }

      const response = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthDate: birthData.date,
          birthTime: birthData.time,
          lat: birthData.latitude,
          lon: birthData.longitude,
          timezoneOffset: timezoneOffsetHours,
          clientDate,
          clientNow: now.toISOString(),
        }),
      });

      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'Failed to load return charts');
      }

      const packet = result.data as ReturnsPacket;
      setReturnsPacket(packet);

      if (typeof window !== 'undefined') {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({
            data: packet,
            timestamp: Date.now(),
          })
        );
      }

      return packet;
    } catch (err) {
      const nextError = err instanceof Error ? err : new Error('Failed to load return charts');
      setError(nextError);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setReturnsPacket(null);
    setError(null);
    setLoading(false);
  }, []);

  return {
    returnsPacket,
    loading,
    error,
    calculateReturns,
    reset,
  };
}