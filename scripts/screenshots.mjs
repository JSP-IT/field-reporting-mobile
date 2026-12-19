// Takes the README screenshots on an Android emulator, in English (docs/screenshots) and Finnish
// (docs/screenshots/fi), with the same views, themes and example data in both languages.
//
//   npm run android -- --mode release   (or install a release APK)
//   node scripts/screenshots.mjs [--serial emulator-5554] [en|fi]
//
// The script clears the app's data first, so use an emulator, not a phone with real reports.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adb, back, demoMode, find, key, launch, PACKAGE, screenshot, scrollBy, scrollToTop, tap } from './adb-driver.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** The single-line texts of a translation file, by key. */
function texts(lang) {
  const src = readFileSync(join(root, 'src', 'i18n', `${lang}.ts`), 'utf8');
  const out = {};
  for (const m of src.matchAll(/'([\w.]+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)) {
    out[m[1]] = (m[2] ?? m[3]).replace(/\\(.)/g, '$1');
  }
  return out;
}

const DEMO = {
  en: { completed: 'Fire safety, staircase B', draft: 'Autumn inspection, Birch Hill', template: 'Property inspection' },
  fi: { completed: 'Paloturvallisuus, B-porras', draft: 'Syyskatselmus, Koivurinne', template: 'Kiinteistökatselmus' },
};

const startsWith = text => new RegExp('^' + text.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'));

async function tab(name) {
  // The tab bar is at the bottom; the screen title with the same text is at the top.
  await tap(name, { last: true, wait: 1200 });
}

async function shoot(dir, name) {
  await sleep(1200);
  screenshot(join(dir, name));
  console.log(`  ${name}`);
}

async function run(lang) {
  const t = texts(lang);
  const demo = DEMO[lang];
  const dir = join(root, 'docs', 'screenshots', ...(lang === 'fi' ? ['fi'] : []));
  mkdirSync(dir, { recursive: true });
  console.log(`${lang}: ${dir}`);

  key(3); // home: closes any dialog or share sheet left open
  adb(['shell', 'pm', 'clear', PACKAGE]);
  // Start the app in the language (Android 13 or later), so that the starter templates of the first start are in it.
  adb(['shell', 'cmd', 'locale', 'set-app-locales', PACKAGE, '--locales', lang === 'fi' ? 'fi-FI' : 'en-US']);
  await launch();
  // Wait for the tab bar (in either language, on Android 12 and older the device language is used).
  const settingsTab = new RegExp(`^(${texts('en')['tabs.settings']}|${texts('fi')['tabs.settings']})$`);
  await find(settingsTab, { timeout: 30000 });

  // Settings: language, light theme, example data.
  await tab(settingsTab);
  await tap(lang === 'fi' ? 'Suomi' : 'English', { wait: 1200 });
  await tap(t['settings.theme.light']);
  await tap(t['settings.loadExamples'], { scroll: true, wait: 1500 });
  await find(t['settings.removeExamples'], { timeout: 30000, scroll: true });
  await scrollToTop();

  await tab(t['tabs.reports']);
  await shoot(dir, '01-reports.png');

  await tap(t['reports.new'], { wait: 1200 });
  await shoot(dir, '02-new-report.png');
  await back();

  await tap(startsWith(demo.completed), { scroll: true, wait: 1500 });
  await scrollBy(1000); // to the answers and the photo
  await shoot(dir, '03-report.png');
  await back();
  await scrollToTop();

  await tap(startsWith(demo.draft), { scroll: true, wait: 1500 });
  await shoot(dir, '04-draft.png');
  await back();

  await tab(t['tabs.sites']);
  await shoot(dir, '05-sites.png');

  await tab(t['tabs.templates']);
  await tap(startsWith(demo.template), { wait: 1500 });
  await shoot(dir, '06-template.png');
  await back();

  await tab(t['tabs.settings']);
  await tap(t['settings.theme.dark'], { wait: 1200 });
  await tab(t['tabs.reports']);
  await scrollToTop();
  await shoot(dir, '07-reports-dark.png');

  await tap(startsWith(demo.completed), { scroll: true, wait: 1500 });
  await scrollBy(1000);
  await shoot(dir, '08-report-dark.png');
  await back();
}

const langs = process.argv.slice(2).filter(a => a === 'en' || a === 'fi');
demoMode(true);
try {
  for (const lang of langs.length ? langs : ['en', 'fi']) {
    await run(lang);
  }
} finally {
  demoMode(false);
  adb(['shell', 'cmd', 'locale', 'set-app-locales', PACKAGE, '--locales', '']);
}
