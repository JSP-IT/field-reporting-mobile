// Checks the licences of the npm packages whose code is distributed in the app against an MIT-compatible allow list,
// and keeps the in-app licence list (src/legal/thirdPartyLicences.ts) and docs/third-party-licenses.md up to date.
//
// "Distributed" means: every package that has a module in the release JavaScript bundle (read from the bundle's
// source map), and every package with native code that is linked into the app (React Native's autolinking). Build
// tools that React Native depends on (Metro, Babel, the CLI) never reach the app and are not listed.
//
//   node scripts/check-licenses.mjs           check, and check that the generated files are current
//   node scripts/check-licenses.mjs --write   also rewrite the generated files
//   node scripts/check-licenses.mjs --list    print every package and licence
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = new Set(['MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Zlib', 'Apache-2.0', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense']);

// The app imports the generated list, so a fresh checkout needs a file to bundle; --write replaces it below.
const generatedTs = join(root, 'src', 'legal', 'thirdPartyLicences.ts');
if (!existsSync(generatedTs) && process.argv.includes('--write')) {
  writeFileSync(generatedTs, 'export const NPM_PACKAGES: { name: string; version: string; license: string; url: string }[] = [];\n');
}

// 1. Packages in the release JavaScript bundle.
const work = mkdtempSync(join(tmpdir(), 'frm-licences-'));
const bundled = new Set();
try {
  execSync(
    `npx react-native bundle --platform android --dev false --minify false --entry-file index.js --bundle-output "${join(
      work,
      'index.bundle',
    )}" --sourcemap-output "${join(work, 'index.map')}" --assets-dest "${join(work, 'assets')}"`,
    { cwd: root, stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 },
  );
  const map = JSON.parse(readFileSync(join(work, 'index.map'), 'utf8'));
  // Metro may write an indexed source map (one section per module group).
  const sources = map.sources ?? (map.sections ?? []).flatMap(s => s.map?.sources ?? []);
  if (!sources.length) throw new Error('The bundle source map lists no sources');
  for (const source of sources) {
    const path = source.replace(/\\/g, '/');
    const m = /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(path);
    if (m) bundled.add(m[1]);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

// 2. Packages with native code linked into the app.
const config = JSON.parse(execSync('npx react-native config', { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const native = new Set(['react-native', ...Object.keys(config.dependencies ?? {})]);

function packageInfo(name) {
  const dir = dirname(execSync(`node -p "require.resolve('${name}/package.json')"`, { cwd: root, encoding: 'utf8' }).trim());
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const license =
    typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? pkg.licenses?.map(l => l.type).join(' OR ') ?? 'UNKNOWN');
  const repo = typeof pkg.repository === 'string' ? pkg.repository : (pkg.repository?.url ?? '');
  return { name: pkg.name, version: pkg.version, license, private: pkg.private === true, url: cleanRepo(repo, pkg.homepage) };
}

function cleanRepo(url, homepage) {
  const u = (url || homepage || '')
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^github:/, 'https://github.com/')
    .replace(/^ssh:\/\/git@github\.com\//, 'https://github.com/')
    .replace(/\.git$/, '');
  return /^https:\/\//.test(u) ? u : '';
}

function ok(expr) {
  const e = expr.replace(/[()]/g, ' ').trim();
  if (/\sOR\s/.test(e)) return e.split(/\s+OR\s+/).some(x => ok(x));
  if (/\sAND\s/.test(e)) return e.split(/\s+AND\s+/).every(x => ok(x));
  return ALLOWED.has(e);
}

const rows = [...new Set([...bundled, ...native])]
  .map(name => ({ ...packageInfo(name), native: native.has(name) }))
  .filter(p => !p.private)
  .sort((a, b) => a.name.localeCompare(b.name));
if (process.argv.includes('--list')) {
  for (const p of rows) console.log(`${p.name}@${p.version}\t${p.license}${p.native ? '\tnative' : ''}`);
}
const bad = rows.filter(p => !ok(p.license));
const counts = {};
for (const p of rows) counts[p.license] = (counts[p.license] ?? 0) + 1;
console.log(`Checked ${rows.length} distributed npm packages (${native.size} with native code):`, counts);
if (bad.length) {
  console.error('Licences not on the allow list:');
  for (const p of bad) console.error(`  ${p.name}@${p.version}: ${p.license}`);
  process.exit(1);
}

const list = rows.map(({ name, version, license, url }) => ({ name, version, license, url }));
const ts =
  '// Generated by scripts/check-licenses.mjs --write. Do not edit by hand.\n' +
  `export const NPM_PACKAGES: { name: string; version: string; license: string; url: string }[] = ${JSON.stringify(
    list,
    null,
    2,
  ).replace(/"([a-z]+)":/g, '$1:').replace(/"/g, "'")};\n`;
const md = [
  '# Third-party licences',
  '',
  'Generated by `node scripts/check-licenses.mjs --write`: the npm packages whose code is in the app, that is every',
  'package with a module in the release JavaScript bundle and every package with native code linked into the app.',
  'The Android and iOS libraries that these bring in are reviewed in [dependency-licenses.md](dependency-licenses.md).',
  'The app shows this list under **Settings → Open-source licences**.',
  '',
  '| Package | Version | Licence |',
  '| --- | --- | --- |',
  ...list.map(p => `| ${p.url ? `[${p.name}](${p.url})` : p.name} | ${p.version} | ${p.license} |`),
  '',
].join('\n');

const targets = [
  [join(root, 'src', 'legal', 'thirdPartyLicences.ts'), ts],
  [join(root, 'docs', 'third-party-licenses.md'), md],
];
if (process.argv.includes('--write')) {
  for (const [path, content] of targets) writeFileSync(path, content);
  console.log('Wrote the licence list.');
} else {
  const stale = targets.filter(([path, content]) => !existsSync(path) || readFileSync(path, 'utf8').replace(/\r\n/g, '\n') !== content);
  if (stale.length) {
    console.error('The licence list is out of date; run: node scripts/check-licenses.mjs --write');
    for (const [path] of stale) console.error(`  ${path}`);
    process.exit(1);
  }
}
