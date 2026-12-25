/**
 * The app works offline: no code makes network requests, the release build has no network permission and no
 * background location, and the sync seam does nothing in this version.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { noSync } from '../src/sync/syncAdapter';
import type { Report } from '../src/domain/reports';

const root = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('offline', () => {
  it('has no network calls in the app code', () => {
    const files = [...sources(join(root, 'src')), join(root, 'App.tsx')];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect({ file, hit: /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|navigator\.sendBeacon/.exec(text)?.[0] }).toEqual({
        file,
        hit: undefined,
      });
    }
  });

  it('asks for no network, camera, storage or background location permission in the release build', () => {
    const manifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    const requested = [...manifest.matchAll(/<uses-permission\s+android:name="([^"]+)"\s*\/>/g)].map(m => m[1]);
    expect(requested.sort()).toEqual(['android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION']);
    for (const removed of [
      'android.permission.INTERNET',
      'android.permission.CAMERA',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ]) {
      expect(manifest).toMatch(new RegExp(`android:name="${removed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s+tools:node="remove"`));
    }
    expect(manifest).toMatch(/android:allowBackup="false"/);
  });

  it('asks iOS only for location while in use, never always', () => {
    const plist = readFileSync(join(root, 'ios/FieldReporting/Info.plist'), 'utf8');
    expect(plist).toContain('NSLocationWhenInUseUsageDescription');
    expect(plist).not.toContain('NSLocationAlwaysAndWhenInUseUsageDescription');
    expect(plist).not.toMatch(/<string>location<\/string>/);
  });

  it('has a sync seam that sends nothing', async () => {
    const report = { id: 'r1', version: 3 } as Report;
    expect(await noSync.isEnabled()).toBe(false);
    expect(await noSync.pushCompleted([report])).toEqual([{ reportId: 'r1', reportVersion: 3, status: 'skipped' }]);
  });
});
