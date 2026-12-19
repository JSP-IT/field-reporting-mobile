import { captureLocation, formatCoordinates, LOCATION_TIMEOUT_MS, type LocationPlatform } from '../src/location/location';

function platform(overrides: Partial<LocationPlatform> = {}): LocationPlatform & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    requestPermission: async () => {
      calls.push('permission');
      return 'granted';
    },
    isEnabled: async () => {
      calls.push('enabled');
      return true;
    },
    getCurrentPosition: async timeout => {
      calls.push(`position:${timeout}`);
      return { latitude: 60.16985712, longitude: 24.93837949, accuracy: 7.6, timestamp: 0 };
    },
    ...overrides,
  };
}

const now = () => new Date('2026-12-18T12:05:00Z');

describe('attaching a location', () => {
  it('asks for permission only when the user attaches a location, then takes one position', async () => {
    const p = platform();
    expect(await captureLocation(p, now)).toEqual({
      status: 'ok',
      location: { latitude: 60.169857, longitude: 24.938379, accuracyM: 8, capturedAt: '2026-12-18T14:05:00+02:00' },
    });
    expect(p.calls).toEqual(['permission', 'enabled', `position:${LOCATION_TIMEOUT_MS}`]);
  });

  it('respects a refusal and does not ask for a position', async () => {
    const p = platform({ requestPermission: async () => 'denied' });
    expect(await captureLocation(p, now)).toEqual({ status: 'denied' });
    expect(p.calls).toEqual([]);
  });

  it('tells when the permission is blocked for good, so the app can point to the system settings', async () => {
    expect(await captureLocation(platform({ requestPermission: async () => 'blocked' }), now)).toEqual({
      status: 'blocked',
    });
  });

  it('tells when location services are off', async () => {
    expect(await captureLocation(platform({ isEnabled: async () => false }), now)).toEqual({ status: 'disabled' });
  });

  it('reports a timeout and other failures without throwing', async () => {
    const fail = (code?: string) => async () => {
      throw Object.assign(new Error('no fix'), { code });
    };
    expect(await captureLocation(platform({ getCurrentPosition: fail('timeout') }), now)).toEqual({ status: 'timeout' });
    expect(await captureLocation(platform({ getCurrentPosition: fail('permission_denied') }), now)).toEqual({
      status: 'denied',
    });
    expect(await captureLocation(platform({ getCurrentPosition: fail() }), now)).toEqual({ status: 'unavailable' });
    expect(await captureLocation(platform({ requestPermission: fail() }), now)).toEqual({ status: 'unavailable' });
  });

  it('refuses a position without coordinates and keeps an unknown accuracy unknown', async () => {
    const bad = platform({ getCurrentPosition: async () => ({ latitude: NaN, longitude: 1, accuracy: 1, timestamp: 0 }) });
    expect(await captureLocation(bad, now)).toEqual({ status: 'unavailable' });
    const noAccuracy = platform({ getCurrentPosition: async () => ({ latitude: 1, longitude: 2, accuracy: -1, timestamp: 0 }) });
    expect(await captureLocation(noAccuracy, now)).toMatchObject({ location: { accuracyM: null } });
  });

  it('writes coordinates with a dot and six decimals', () => {
    expect(formatCoordinates({ latitude: 60.1, longitude: -3.25 })).toBe('60.100000, -3.250000');
  });
});
