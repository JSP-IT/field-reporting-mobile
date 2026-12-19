// Checks the Maven libraries in the Android release build against a reviewed list of groups and their licences. A
// library from a group that is not on the list fails the check, so a new dependency gets reviewed before it ships.
// The npm packages that bring these in are checked by check-licenses.mjs; their own Android code is MIT.
//
//   node scripts/check-android-licenses.mjs [--list]
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android');

// Group (or group prefix ending in a dot) -> licence. Reviewed for 0.1.0; see docs/dependency-licenses.md.
const GROUPS = [
  ['androidx.', 'Apache-2.0'],
  ['com.facebook.react', 'MIT'],
  ['com.facebook.hermes', 'MIT'],
  ['com.facebook.yoga', 'MIT'],
  ['com.facebook.fresco', 'MIT'],
  ['com.facebook.infer.annotation', 'MIT'],
  ['com.facebook.fbjni', 'Apache-2.0'],
  ['com.facebook.soloader', 'Apache-2.0'],
  ['com.google.code.findbugs', 'Apache-2.0'],
  ['com.google.guava', 'Apache-2.0'],
  ['com.parse.bolts', 'BSD-3-Clause'],
  ['com.squareup.okhttp3', 'Apache-2.0'],
  ['com.squareup.okio', 'Apache-2.0'],
  ['javax.inject', 'Apache-2.0'],
  ['org.jetbrains', 'Apache-2.0'],
  ['org.jetbrains.kotlin', 'Apache-2.0'],
  ['org.jetbrains.kotlinx', 'Apache-2.0'],
  ['org.jspecify', 'Apache-2.0'],
];

const windows = process.platform === 'win32';
const output = execFileSync(
  join(android, windows ? 'gradlew.bat' : 'gradlew'),
  ['-q', '-p', android, ':app:dependencies', '--configuration', 'releaseRuntimeClasspath'],
  { cwd: android, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: windows },
);

const libraries = new Map();
for (const m of output.matchAll(/([A-Za-z0-9_.-]+):([A-Za-z0-9_.-]+):([0-9][^\s)]*)(?: -> ([^\s)]+))?/g)) {
  const [, group, artifact, requested, resolved] = m;
  libraries.set(`${group}:${artifact}`, { group, artifact, version: resolved ?? requested });
}
if (libraries.size < 20) {
  console.error(`Only ${libraries.size} libraries found; is the Gradle output as expected?`);
  process.exit(1);
}

const licenceOf = group =>
  GROUPS.find(([g]) => (g.endsWith('.') ? group.startsWith(g) : group === g))?.[1] ?? null;
const unknown = [];
const counts = {};
for (const lib of [...libraries.values()].sort((a, b) => `${a.group}:${a.artifact}`.localeCompare(`${b.group}:${b.artifact}`))) {
  const licence = licenceOf(lib.group);
  if (!licence) {
    unknown.push(lib);
    continue;
  }
  counts[licence] = (counts[licence] ?? 0) + 1;
  if (process.argv.includes('--list')) {
    console.log(`${lib.group}:${lib.artifact}:${lib.version}\t${licence}`);
  }
}
console.log(`Checked ${libraries.size} Android libraries:`, counts);
if (unknown.length) {
  console.error('Libraries from groups that have not been reviewed (add them to GROUPS after checking the licence):');
  for (const lib of unknown) {
    console.error(`  ${lib.group}:${lib.artifact}:${lib.version}`);
  }
  process.exit(1);
}
