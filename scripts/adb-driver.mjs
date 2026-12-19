// A small driver for the app on an Android emulator or device over adb: finds elements by their text or accessibility
// label in the UI Automator dump, taps, types and takes screenshots. Used by scripts/screenshots.mjs.
//
// As a command line tool, for trying things out:
//   node scripts/adb-driver.mjs dump              list the elements on screen
//   node scripts/adb-driver.mjs tap "New report"  tap an element by text or label
//   node scripts/adb-driver.mjs shot out.png      save a screenshot
// Add `--serial emulator-5554` when more than one device is connected. ADB (path to adb) is read from the environment.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sdk =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  (process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : '');
const ADB = process.env.ADB ?? (sdk ? join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb');
export const PACKAGE = 'fi.jspit.fieldreporting';

const sleep = ms => new Promise(r => setTimeout(r, ms));

// The device: `--serial <id>` on the command line, else ANDROID_SERIAL, else adb's only device.
const serialAt = process.argv.indexOf('--serial');
const SERIAL = serialAt > 1 ? process.argv[serialAt + 1] : process.env.ANDROID_SERIAL;
if (serialAt > 1) {
  process.argv.splice(serialAt, 2);
}

export function adb(args, opts = {}) {
  const serial = SERIAL ? ['-s', SERIAL] : [];
  return execFileSync(ADB, [...serial, ...args], { maxBuffer: 64 * 1024 * 1024, ...opts });
}

const shell = (...args) => adb(['shell', ...args]).toString();

function decode(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#10;/g, '\n')
    .replace(/&amp;/g, '&');
}

/** The elements on screen: text, accessibility label, class, flags and the centre of their bounds. */
export function dump() {
  let xml = '';
  for (let i = 0; i < 3 && !xml.includes('<hierarchy'); i++) {
    try {
      shell('uiautomator', 'dump', '/sdcard/frm-ui.xml');
      xml = shell('cat', '/sdcard/frm-ui.xml');
    } catch {
      xml = '';
    }
  }
  return [...xml.matchAll(/<node ([^>]*?)\/?>/g)].map(m => {
    const a = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(x => [x[1], decode(x[2])]));
    const [x1, y1, x2, y2] = (a.bounds.match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
    return {
      text: a.text ?? '',
      label: a['content-desc'] ?? '',
      cls: a.class ?? '',
      clickable: a.clickable === 'true',
      checked: a.checked === 'true',
      x: Math.round((x1 + x2) / 2),
      y: Math.round((y1 + y2) / 2),
      top: y1,
      bottom: y2,
    };
  });
}

function matches(n, what) {
  return what instanceof RegExp ? what.test(n.text) || what.test(n.label) : n.text === what || n.label === what;
}

/** Waits until an element with the text or label is on screen, scrolling down if asked. */
export async function find(what, { timeout = 15000, scroll = false, last = false } = {}) {
  const end = Date.now() + timeout;
  let scrolls = 0;
  while (Date.now() < end) {
    const all = dump().filter(n => matches(n, what) && n.y > 0);
    // A control and its visible caption often share the text: prefer the control.
    const hits = all.some(n => n.clickable) ? all.filter(n => n.clickable) : all;
    if (hits.length) {
      return last ? hits[hits.length - 1] : hits[0];
    }
    if (scroll && scrolls < 12) {
      swipeUp();
      scrolls++;
    } else {
      await sleep(500);
    }
  }
  throw new Error(`Not on screen: ${what}`);
}

export async function tap(what, opts) {
  const n = await find(what, opts);
  shell('input', 'tap', String(n.x), String(n.y));
  await sleep(opts?.wait ?? 700);
  return n;
}

export function tapAt(x, y) {
  shell('input', 'tap', String(x), String(y));
}

/** Types text into the focused field. adb input cannot type every character; the scripts stick to plain ones. */
export async function type(text) {
  for (const part of text.split(/(\s)/)) {
    if (part === ' ') {
      shell('input', 'keyevent', '62');
    } else if (part === '\n') {
      shell('input', 'keyevent', '66');
    } else if (part) {
      shell('input', 'text', part.replace(/(["'`\\$&|;<>()])/g, '\\$1'));
    }
  }
  await sleep(300);
}

export function key(code) {
  shell('input', 'keyevent', String(code));
}

/** Closes the on-screen keyboard if it is open (a swipe over it would type). */
export async function hideKeyboard() {
  if (/mInputShown=true/.test(shell('dumpsys', 'input_method'))) {
    key(4);
    await sleep(500);
  }
}

export async function back() {
  key(4);
  await sleep(700);
}

export function swipeUp(from = 1700, to = 700) {
  shell('input', 'swipe', '540', String(from), '540', String(to), '300');
}

/** Scrolls the content up by about `px` pixels, slowly enough not to fling. */
export async function scrollBy(px) {
  shell('input', 'swipe', '540', String(700 + px), '540', '700', '1500');
  await sleep(800);
}

export function swipeDown() {
  shell('input', 'swipe', '540', '700', '540', '1900', '300');
}

export async function scrollToTop() {
  for (let i = 0; i < 6; i++) {
    swipeDown();
  }
  await sleep(500);
}

export function screenshot(path) {
  writeFileSync(path, adb(['exec-out', 'screencap', '-p']));
}

export async function launch() {
  shell('am', 'force-stop', PACKAGE);
  shell('am', 'start', '-n', `${PACKAGE}/.MainActivity`);
  await sleep(2500);
}

export function setNight(on) {
  shell('cmd', 'uimode', 'night', on ? 'yes' : 'no');
}

/** Hides the status bar clock, battery and notifications for clean screenshots (Android's demo mode). */
export function demoMode(on) {
  shell('settings', 'put', 'global', 'sysui_demo_allowed', '1');
  if (on) {
    shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'enter');
    shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'clock', '-e', 'hhmm', '0941');
    shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'battery', '-e', 'level', '100', '-e', 'plugged', 'false');
    shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'notifications', '-e', 'visible', 'false');
    shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'network', '-e', 'wifi', 'show', '-e', 'level', '4');
  } else {
    shell('am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'exit');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'dump') {
    for (const n of dump()) {
      if (n.text || n.label) {
        console.log(`${n.clickable ? '*' : ' '} ${n.x},${n.y}\t${n.cls.split('.').pop()}\t${JSON.stringify(n.text)}\t${JSON.stringify(n.label)}`);
      }
    }
  } else if (cmd === 'tap') {
    await tap(arg);
  } else if (cmd === 'shot') {
    screenshot(arg);
  } else {
    console.error('Usage: adb-driver.mjs dump | tap <text> | shot <file>');
    process.exit(1);
  }
}
