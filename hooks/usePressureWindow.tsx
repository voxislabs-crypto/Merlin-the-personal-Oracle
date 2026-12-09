import { useState, useCallback } from 'react';

import { BirthData } from '@/components/astrology/BirthChartCalculator';
import type { AtmospherePressureWindowSource } from '@/lib/atmosphere/types';

export type PressureWindowData = AtmospherePressureWindowSource;

interface PressureWindowOptions {
  mbtiType?: string;
  userId?: string;
  windowDays?: number;
}

async function requestPressureWindow(
  birthData: BirthData,
  options?: PressureWindowOptions,
  personaNeutral = false,
): Promise<PressureWindowData> {
  const timezoneOffsetHours = -new Date().getTimezoneOffset() / 60;
  const body: Record<string, string | number | boolean | undefined> = {
    birthDate: birthData.date,
    birthTime: birthData.time,
    lat: birthData.latitude,
    lon: birthData.longitude,
    timezoneOffset: timezoneOffsetHours,
    mbtiType: personaNeutral ? undefined : options?.mbtiType,
    userId: personaNeutral ? undefined : options?.userId,
    windowDays: options?.windowDays,
  };
  if (personaNeutral) body.personaNeutral = true;

  const response = await fetch('/api/pressure-window', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result?.error || `Error: ${response.statusText}`);
  }
  if (!result?.success) {
    throw new Error(result?.error || 'Failed to calculate pressure window');
  }

  return result.data;
}

export function usePressureWindow() {
  const [pressureWindow, setPressureWindow] = useState<PressureWindowData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [personaNeutralPressureWindow, setPersonaNeutralPressureWindow] =
    useState<PressureWindowData | null>(null);
  const [personaNeutralLoading, setPersonaNeutralLoading] = useState(false);
  const [personaNeutralError, setPersonaNeutralError] = useState<Error | null>(null);

  const calculatePressureWindow = useCallback(
    async (birthData: BirthData, options?: PressureWindowOptions): Promise<PressureWindowData | null> => {
      setLoading(true);
      setError(null);
      try {
        const data = await requestPressureWindow(birthData, options);
        setPressureWindow(data);
        return data;
      } catch (err) {
        const wrapped = err instanceof Error ? err : new Error('Unknown error');
        setError(wrapped);
        console.error('Pressure window error:', wrapped);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const calculatePersonaNeutralPressureWindow = useCallback(
    async (
      birthData: BirthData,
      options?: Pick<PressureWindowOptions, 'windowDays'>,
    ): Promise<PressureWindowData | null> => {
      setPersonaNeutralLoading(true);
      setPersonaNeutralPressureWindow(null);
      setPersonaNeutralError(null);
      try {
        const data = await requestPressureWindow(birthData, options, true);
        setPersonaNeutralPressureWindow(data);
        return data;
      } catch (err) {
        const wrapped = err instanceof Error ? err : new Error('Unknown error');
        setPersonaNeutralError(wrapped);
        console.error('Persona-neutral pressure window error:', wrapped);
        return null;
      } finally {
        setPersonaNeutralLoading(false);
      }
    },
    [],
  );

  const reset = useCallback(() => {
    setPressureWindow(null);
    setError(null);
    setPersonaNeutralPressureWindow(null);
    setPersonaNeutralError(null);
  }, []);

  return {
    pressureWindow,
    loading,
    error,
    calculatePressureWindow,
    personaNeutralPressureWindow,
    personaNeutralLoading,
    personaNeutralError,
    calculatePersonaNeutralPressureWindow,
    reset,
  };
}
