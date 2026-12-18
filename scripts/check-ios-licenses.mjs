// Checks the licences of the CocoaPods linked into the iOS app, after `pod install`, against an MIT-compatible allow
// list. CocoaPods writes every pod's licence into the acknowledgements file it generates for the app target.
//
//   node scripts/check-ios-licenses.mjs [path to Pods-FieldReporting-acknowledgements.plist]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file =
  process.argv[2] ??
  join(root, 'ios', 'Pods', 'Target Support Files', 'Pods-FieldReporting', 'Pods-FieldReporting-acknowledgements.plist');
if (!existsSync(file)) {
  console.error(`No acknowledgements file at ${file}; run pod install first.`);
  process.exit(1);
}

// Licence names as pod specs write them, matched without regard to case.
const ALLOWED = [
  /^mit$/,
  /^mit license$/,
  /^bsd$/,
  /^bsd[- ](2|3)[- ]clause/,
  /^(the )?bsd license$/,
  /^apache([- ]2(\.0)?| license,? version 2\.0)$/,
  /^apache license 2\.0$/,
  /^boost software license/,
  /^bsl-1\.0$/,
  /^zlib$/,
  /^isc$/,
  /^public domain$/,
];

const xml = readFileSync(file, 'utf8');
const dicts = [...xml.matchAll(/<dict>([\s\S]*?)<\/dict>/g)].map(m => m[1]);
const value = (dict, key) =>
  new RegExp(`<key>${key}</key>\\s*<string>([\\s\\S]*?)</string>`).exec(dict)?.[1]?.trim() ?? null;

const pods = dicts
  .map(d => ({ title: value(d, 'Title'), license: value(d, 'License') }))
  .filter(p => p.title && p.license !== null);
if (pods.length < 10) {
  console.error(`Only ${pods.length} pods found in ${file}; the file format may have changed.`);
  process.exit(1);
}

const bad = pods.filter(p => !ALLOWED.some(re => re.test(p.license.toLowerCase())));
const counts = {};
for (const p of pods) {
  counts[p.license] = (counts[p.license] ?? 0) + 1;
}
console.log(`Checked ${pods.length} pods:`, counts);
if (process.argv.includes('--list')) {
  for (const p of pods) {
    console.log(`${p.title}\t${p.license}`);
  }
}
if (bad.length) {
  console.error('Licences not on the allow list:');
  for (const p of bad) {
    console.error(`  ${p.title}: ${p.license}`);
  }
  process.exit(1);
}
