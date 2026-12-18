/**
 * Attaching a location to a report, only when the user asks for it. The permission is asked at that moment, for
 * foreground use only; a refusal is respected and explained, and nothing else in the app depends on it.
 */
import { localTimestamp } from '../domain/time';
import type { ReportLocation } from '../domain/reports';

export interface Fix {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export type PermissionAnswer = 'granted' | 'denied' | 'blocked';

export interface LocationPlatform {
  /** Asks for foreground location access if needed and returns the answer. */
  requestPermission(): Promise<PermissionAnswer>;
  isEnabled(): Promise<boolean>;
  getCurrentPosition(timeoutMs: number): Promise<Fix>;
}

export type LocationResult =
  | { status: 'ok'; location: ReportLocation }
  | { status: 'denied' }
  | { status: 'blocked' }
  | { status: 'disabled' }
  | { status: 'timeout' }
  | { status: 'unavailable' };

export const LOCATION_TIMEOUT_MS = 30_000;

export async function captureLocation(platform: LocationPlatform, now: () => Date = () => new Date()): Promise<LocationResult> {
  let answer: PermissionAnswer;
  try {
    answer = await platform.requestPermission();
  } catch {
    return { status: 'unavailable' };
  }
  if (answer !== 'granted') {
    return { status: answer };
  }
  try {
    if (!(await platform.isEnabled())) {
      return { status: 'disabled' };
    }
    const fix = await platform.getCurrentPosition(LOCATION_TIMEOUT_MS);
    if (!Number.isFinite(fix.latitude) || !Number.isFinite(fix.longitude)) {
      return { status: 'unavailable' };
    }
    return {
      status: 'ok',
      location: {
        latitude: Math.round(fix.latitude * 1e6) / 1e6,
        longitude: Math.round(fix.longitude * 1e6) / 1e6,
        accuracyM: fix.accuracy >= 0 ? Math.round(fix.accuracy) : null,
        capturedAt: localTimestamp(now()),
      },
    };
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'permission_denied') {
      return { status: 'denied' };
    }
    if (code === 'timeout') {
      return { status: 'timeout' };
    }
    return { status: 'unavailable' };
  }
}

/** Coordinates as decimal degrees with a dot, for exports and PDFs: "60.169857, 24.938379". */
export function formatCoordinates(l: Pick<ReportLocation, 'latitude' | 'longitude'>): string {
  return `${l.latitude.toFixed(6)}, ${l.longitude.toFixed(6)}`;
}
