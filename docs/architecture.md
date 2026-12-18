# Architecture

Field Reporting is a bare React Native app (no Expo) written in TypeScript, with native Android and iOS projects in
`android/` and `ios/`. Everything runs on the phone: a SQLite database, photo files in the app's private storage,
and the export writers in JavaScript.

## Layers

```text
UI (src/ui, App.tsx)
  │  screens read and change data only through the repository and the service
  ▼
ReportService (src/services)          operations that touch the database and files together
  │
  ├── Repository (src/db)             every query; validation; locking; search text; export snapshot
  │     └── SqlDatabase               op-sqlite in the app, Node.js's built-in SQLite in the tests
  ├── MediaStore (src/media)          photo pipeline and clean-up
  │     ├── FileSystemPort            react-native-file-access in the app, Node.js fs in the tests
  │     └── ImageProcessor            the native image resizer in the app, jpeg-js in the tests
  └── Exporter (src/export)           PDF, ZIP (JSON, CSV, photos) into the cache folder
Location (src/location)               captureLocation over a LocationPlatform (the native module)
SyncAdapter (src/sync)                the seam for a future synchronisation; v0.1.0 has only noSync
Domain (src/domain)                   plain functions and types: ids, times, numbers, templates, reports, sites
```

The domain, repository, media store and export code do not import React Native. They talk to the platform only
through small interfaces (`SqlDatabase`, `FileSystemPort`, `ImageProcessor`, `LocationPlatform`), so the tests run
the real code, with the real SQL and migrations, in Node.js.

## Data

- **Database:** SQLite, one file in the app's private storage. Tables `settings`, `sites`, `templates`,
  `template_versions`, `reports` and `photos`. Report values and observations are JSON columns of the report, as
  they are always read and written with it; photos are rows of their own, because files are attached to them.
- **Migrations:** `src/db/migrations.ts` holds numbered migrations; `PRAGMA user_version` records the schema
  version. Each migration runs in one transaction, so an interrupted upgrade leaves the previous schema. A database
  from a newer app version is refused instead of being damaged.
- **Template versions:** saving a changed template inserts a new row in `template_versions`; a report keeps
  `template_id` and `template_version`, so its fields never change under it.
- **Locking:** completing a report checks the template's rules in a transaction and sets `status = 'completed'`;
  every write path checks the status first.
- **Ids:** UUID version 7 (random, time-ordered) for records; short random ids for template fields and choices.
- **Times:** `localTimestamp()` records the phone's local time with the offset; the IANA time zone is stored with
  each report. Sorting uses a separate millisecond column (`updated_ms`) so that reports from different offsets sort
  correctly.
- **Search:** each report has a lower-case `search_text` (title, site name, template name, answers with choice
  labels, observations) kept up to date on every change, searched with `LIKE` with escaped wildcards, together with
  filters on site, template, status and dates. That is fast enough for the thousands of reports a phone holds; a
  full-text index can come later without changing the interface.

## Photos

1. The picker (react-native-image-picker) returns a temporary copy in the cache folder.
2. The image resizer writes a new JPEG into `cache/staging`: at most 2048 pixels, quality 80, upright, **without
   metadata**.
3. The file is moved to `files/photos/<id>.jpg`, its SHA-256 is computed, and only then is the database row written.
4. If the row cannot be written the file is deleted; if the app is killed between the steps, the start-up clean-up
   removes the staging folder, the picker's temporary files, old exports and photo files that no row refers to.

Deleting runs the other way: the rows go first in a transaction, then the files. A failure therefore leaves at most
an unused file, which the next start removes, and never a record without its file.

## Export

- `buildExportDocument` turns a snapshot of the repository into the versioned document (see
  [export-format.md](export-format.md)); `parseExportDocument` is the matching reader with every check a reader
  should make.
- The ZIP writer (`src/export/zip.ts`) streams stored entries with CRC-32 to a sink; the exporter appends the bytes
  to the file in chunks of 512 KB, so an export with hundreds of photos never holds more than one photo and one
  chunk in memory.
- The PDF writer (`src/export/pdf.ts`) writes PDF 1.4 with the standard Helvetica fonts (WinAnsi encoding, which
  covers Finnish and the euro sign) and embeds the stored JPEGs as they are. The report layout
  (`src/export/reportPdf.ts`) is always light and prints the notice that times and locations are not proof on
  every page.
- Files go into the cache folder and to the share sheet (react-native-share); nothing is written anywhere else.

## User interface

- A small stack navigator (`src/ui/navigation.ts`) with four tabs (Reports, Sites, Templates, Settings), screens
  pushed on top, and Android's back button. The app has few screens; a navigation library would add more code and
  native dependencies than it saves.
- Light and dark palettes in `src/ui/theme.ts`, chosen from the system setting or in Settings. A test checks the
  contrast of every text and control colour pair against WCAG AA.
- Drafts are saved 500 ms after the last change, and at once when the app goes to the background or the screen is
  left.
- Texts are in `src/i18n/en.ts` and `src/i18n/fi.ts`; `fi.ts` is typed against the English keys, so a missing
  translation does not compile.

## Location

`modules/field-location` is a TurboModule of the app itself:

- **Android:** `LocationManager.getCurrentLocation` (Android 11 and later) or a single update, from the fused,
  GPS or network provider, with a timeout and a recent last-known position as the fallback. On Android 12 and later
  the request asks for high accuracy when the precise permission is granted, so that the fused provider uses
  satellites and not only Wi-Fi and cell towers, which a site often lacks. The permission request is React Native's
  `PermissionsAndroid`.
- **iOS:** `CLLocationManager` with `requestWhenInUseAuthorization` and `requestLocation`.

It reads one position when the user asks for one, and nothing else.

## Library choices

| Library | Version | Why | Alternatives considered |
| --- | --- | --- | --- |
| React Native (bare, CLI) | 0.89.1 | One TypeScript code base with native Android and iOS projects, the new architecture and Hermes. Bare, so every native dependency and permission is visible in the repository. | Expo: excluded by design; it adds its own modules, services and build tooling. Native Kotlin and Swift apps: two code bases. |
| @op-engineering/op-sqlite | 19.0.8 | Fast JSI SQLite with transactions, bundling its own SQLite (the same version on both platforms), MIT. | react-native-sqlite-storage (old bridge, unmaintained), react-native-quick-sqlite (superseded by op-sqlite), WatermelonDB (an ORM and sync layer the app does not need). |
| react-native-image-picker | 8.3.0 | System camera intent and the Android photo picker, so no camera or storage permission; PHPicker on iOS. MIT. | react-native-vision-camera (an in-app camera needs the camera permission and much more code), react-native-image-crop-picker (asks for more permissions). |
| @bam.tech/react-native-image-resizer | 3.0.11 | Native re-encoding with `keepMeta: false`, which drops EXIF and GPS, and upright rotation. MIT. | Re-encoding in JavaScript (slow and memory-hungry for 12-megapixel photos). |
| react-native-file-access | 4.0.4 | Private app folders, move, append in base64, SHA-256, without extra permissions. MIT. | react-native-fs (larger, less maintained), expo-file-system (Expo). |
| react-native-share | 12.3.1 | The system share sheet for files through its own FileProvider. MIT. | React Native's `Share` (text and URLs only on Android). |
| react-native-get-random-values | 2.1.0 | `crypto.getRandomValues` from the platform's secure random source, for UUIDs. MIT. | |
| react-native-safe-area-context | 5.11.1 | Insets of the system bars and notches for the edge-to-edge layout. MIT. | |
| Own location module | | Foreground, one-shot location from the platform's own services, without Google Play services. | @react-native-community/geolocation (depends on the proprietary `play-services-location` on Android and has not been maintained since 2024), react-native-geolocation-service (Play services). |
| Own ZIP and PDF writers | | Small (a few hundred lines), streaming, no native code, fully tested. | react-native-zip-archive and react-native-html-to-pdf (native code and, for HTML to PDF, a WebView). |

Development only: Jest with the React Native preset, ESLint, TypeScript, jpeg-js (test images and the generated
example photos), fflate (reads the ZIP files in the tests) and Ajv (validates exports against the schemas).

## Synchronisation (not implemented)

`src/sync/syncAdapter.ts` defines the interface a future adapter would implement: it is enabled only by the user,
sends the same documents as the export, uses the report id with its `version` as the idempotency key, and never
blocks writing, completing or exporting. v0.1.0 ships only `noSync`, and the app has no network access. See
[suite-integration.md](suite-integration.md) for what such an adapter could feed.

## Tests

`npm test` runs Jest in Node.js:

| File | Covers |
| --- | --- |
| `tests/domain.test.ts` | ids, timestamps with offsets, decimal numbers, sites and collation |
| `tests/templates.test.ts` | template validation, normalisation and versioning |
| `tests/reports.test.ts` | value checks, completion, duplication, search text, locations |
| `tests/migrations.test.ts` | fresh, repeated, partial and failing migrations, a newer schema, foreign keys |
| `tests/repository.test.ts` | sites, templates and versions, drafts, locking, duplication, search, photos, deletion, example data |
| `tests/media.test.ts` | metadata removal, scaling, size limits, unreadable images, picker results, limits per field and report, clean-up after an interrupted capture |
| `tests/location.test.ts` | permission granted, denied and blocked, services off, timeout, failures |
| `tests/export.test.ts` | base64, UTF-8, CRC-32, ZIP read back with fflate, PDF structure and text, the export against the interoperability schema and the app's schema, round trip, refused documents, CSV in both languages |
| `tests/i18n.test.ts` | key and placeholder parity, used keys exist, plurals, formatting, theme contrast |
| `tests/demo.test.ts` | example data in both languages, removal, and an app restart with a draft in a database file |
| `tests/offline.test.ts` | no network code, the release manifest's permissions, iOS usage descriptions, the sync seam |

The native layer (op-sqlite, the image resizer, the location module, sharing) is exercised on an Android emulator
with a release build; iOS is built in CI but not run.
