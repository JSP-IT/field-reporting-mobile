import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { fi } from '../src/i18n/fi';
import { detectLanguage, interpolate, resolveLanguage, translator } from '../src/i18n';
import { contrast, dark, light, toneColour, TONE_SYMBOL } from '../src/ui/theme';
import { TONES } from '../src/domain/templates';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('languages', () => {
  it('has the same keys in Finnish and English', () => {
    expect(Object.keys(fi).sort()).toEqual(Object.keys(en).sort());
  });

  it('has the same placeholders in both languages and no empty texts', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect({ key, p: placeholders(fi[key]) }).toEqual({ key, p: placeholders(en[key]) });
      expect({ key, empty: !en[key].trim() || !fi[key].trim() }).toEqual({ key, empty: false });
    }
  });

  it('has both plural forms of every counted text', () => {
    const root = join(__dirname, '..');
    const bases = new Set<string>();
    for (const file of [...sources(join(root, 'src')), join(root, 'App.tsx')]) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\btn\(\s*'([a-zA-Z0-9.]+)'/g)) {
        bases.add(m[1]);
      }
    }
    for (const key of Object.keys(en)) {
      if (key.endsWith('.one')) {
        bases.add(key.slice(0, -4));
      }
    }
    expect(bases.size).toBeGreaterThan(2);
    for (const base of bases) {
      expect(Object.keys(en)).toEqual(expect.arrayContaining([`${base}.one`, `${base}.other`]));
    }
  });

  it('uses only keys that exist', () => {
    const root = join(__dirname, '..');
    const files = [...sources(join(root, 'src')), join(root, 'App.tsx')];
    const used = new Set<string>();
    for (const file of files) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([a-zA-Z0-9.]+)'/g)) {
        used.add(m[1]);
      }
    }
    expect(used.size).toBeGreaterThan(100);
    expect([...used].filter(k => !(k in en))).toEqual([]);
  });

  it('names the app in each language', () => {
    expect(en['app.name']).toBe('Field Reporting');
    expect(fi['app.name']).toBe('Kenttäraportointi');
  });

  it('follows the device language unless one is chosen', () => {
    expect(detectLanguage('fi-FI')).toBe('fi');
    expect(detectLanguage('sv-FI')).toBe('en');
    expect(resolveLanguage('system', 'fi')).toBe('fi');
    expect(resolveLanguage('en', 'fi')).toBe('en');
  });

  it('formats recorded times as they were at the site, in each language', () => {
    expect(translator('fi').dateTime('2026-12-18T14:05:00+02:00')).toBe('18.12.2026 klo 14.05');
    expect(translator('en').dateTime('2026-12-18T14:05:00-05:00')).toBe('18/12/2026 14:05');
    expect(translator('fi').date('2026-01-05T08:00:00+02:00')).toBe('5.1.2026');
    expect(translator('fi').number(1234.5, 1).replace(/\s/g, ' ')).toBe('1 234,5');
    expect(translator('en').tn('reports.count', 1)).toMatch(/1/);
    expect(interpolate('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });
});

describe('themes', () => {
  for (const [name, p] of Object.entries({ light, dark })) {
    it(`meets WCAG AA contrast in the ${name} theme`, () => {
      const text: [string, string, string][] = [];
      for (const bg of ['background', 'surface', 'surfaceAlt'] as const) {
        text.push([`text on ${bg}`, p.text, p[bg]], [`textMuted on ${bg}`, p.textMuted, p[bg]], [`primary on ${bg}`, p.primary, p[bg]]);
        text.push([`danger on ${bg}`, p.danger, p[bg]]);
      }
      text.push(['onPrimary on primary', p.onPrimary, p.primary]);
      text.push(['onPrimarySoft on primarySoft', p.onPrimarySoft, p.primarySoft]);
      text.push(['onDanger on danger', p.onDanger, p.danger]);
      text.push(['banner', p.background, p.text]);
      for (const tone of TONES) {
        const c = toneColour(p, tone);
        text.push([`${tone} badge`, c.fg, c.bg], [`${tone} on surface`, c.fg, p.surface]);
      }
      for (const [label, fg, bg] of text) {
        expect({ label, ok: contrast(fg, bg) >= 4.5 }).toEqual({ label, ok: true });
      }
      for (const bg of ['background', 'surface'] as const) {
        expect({ bg, ok: contrast(p.outline, p[bg]) >= 3 }).toEqual({ bg, ok: true });
        expect({ bg, ok: contrast(p.focus, p[bg]) >= 3 }).toEqual({ bg, ok: true });
      }
    });
  }

  it('never shows status by colour alone', () => {
    expect(new Set(TONES.map(t => TONE_SYMBOL[t])).size).toBe(TONES.length);
  });
});
