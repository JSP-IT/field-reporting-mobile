# Field Reporting

[![CI](https://github.com/JSP-IT/field-reporting-mobile/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JSP-IT/field-reporting-mobile/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/JSP-IT/field-reporting-mobile)](https://github.com/JSP-IT/field-reporting-mobile/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Android 7.0+](https://img.shields.io/badge/Android-7.0%2B-3DDC84?logo=android&logoColor=white)
![iOS](https://img.shields.io/badge/iOS-build%20from%20source-000000?logo=apple&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.89-61DAFB?logo=react&logoColor=black)

A mobile app for **field reports**: site inspections, service visits, maintenance rounds and audits on customer
sites. Pick a **customer or work site**, start a report from a **template**, fill in text, statuses, checkboxes and
numbers, write **observations**, add **photos** from the camera or the gallery and, if you want, the **current
location**. Mark the report **completed** to lock it, then share it as a **PDF** or as **data (JSON, CSV and the
photos in a ZIP file)**. The app is in **Finnish and English** (in Finnish: *Kenttäraportointi*), with light and
dark themes.

The app works **offline** and keeps everything on the phone. It has no account, no server and no network
permission: nothing leaves the device unless you share a file yourself.

![A completed site inspection with statuses, observations and photos](docs/screenshots/03-report.png)

> **Status: v0.1.0**, the first release. See the [changelog](CHANGELOG.md).
>
> Times and locations in a report come from the phone's clock and positioning. **They are not proof** of when or
> where anything happened, and nothing in a report is signed or certified. Every PDF page and every export says so.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Installation](#installation)
- [Usage](#usage)
- [Templates](#templates)
- [Exports](#exports)
- [Privacy and data](#privacy-and-data)
- [Interoperability](#interoperability)
- [Building from source](#building-from-source)
- [Architecture](#architecture)
- [License](#license)

## Features

- **Sites**: customers and work sites with address, contact person, phone and notes. Each site lists its reports.
- **Templates with versions**: build your own report forms from text, long text, status or choice (with OK,
  attention, fault or neutral colouring), checkbox, number (unit, limits, decimals) and photo set fields, with
  required fields and hints. Changing a template creates a new version; reports keep the version they were written
  with. Two starter templates come with the app; archive templates you no longer use.
- **Reports**: drafts are saved as you type, also when the phone rings or the app is closed. Observations with a
  status (OK, attention, fault, info) and their own photos.
- **Photos** from the camera or the gallery, re-encoded into the app's own storage **without metadata** (no EXIF,
  so no GPS position or camera details), scaled to at most 2048 pixels, with captions.
- **Location on request**: tap *Add current location* to attach one position with its accuracy. The permission is
  asked only then, only while the app is open, never in the background. A report works fine without it.
- **Local time with offset**: every time is stored as the phone's local time with its UTC offset and the time zone
  (`2026-12-18T14:05:00+02:00`, `Europe/Helsinki`), so a report shows the time as it was on site.
- **Complete and lock**: completing checks the required fields and values, then locks the report. A completed report
  can be shared, duplicated into a new draft (values and observations, not photos or the location) or deleted.
- **History search** by text (title, site, template, answers, observations), site, template, status and date.
- **Exports** through the system share sheet: a PDF of a report, a ZIP with JSON, CSV and photos of a report, or a
  ZIP of all data. See [Exports](#exports).
- **Explicit deletion**: delete a photo, an observation, a report, a site with its reports, the example data or all
  data. Deleting asks first and says what will be lost.
- **Example data** in the app's language, with generated photos, to try the app right away.
- **Finnish and English**, following the phone or chosen in the app; **light and dark** themes following the phone
  or chosen in the app. The PDF is always light. Screen reader labels throughout; status is never shown by colour
  alone.

## Screenshots

| Reports | New report | Report | Photos |
| --- | --- | --- | --- |
| ![The report list with search and statuses](docs/screenshots/01-reports.png) | ![Starting a report from a template](docs/screenshots/02-new-report.png) | ![A completed report](docs/screenshots/03-report.png) | ![Photo and observation fields of a draft](docs/screenshots/04-draft.png) |

| Sites | Template editor | Dark theme | Dark theme, report |
| --- | --- | --- | --- |
| ![Sites with their report counts](docs/screenshots/05-sites.png) | ![Editing a template's fields](docs/screenshots/06-template.png) | ![The report list in the dark theme](docs/screenshots/07-reports-dark.png) | ![A report in the dark theme](docs/screenshots/08-report-dark.png) |

The same views in Finnish are in [docs/screenshots/fi](docs/screenshots/fi), with the same file names.

## Installation

### Android

Requirements: an Android phone or tablet with **Android 7.0 or later**. A camera is optional.

1. Download the APK from the [latest release](https://github.com/JSP-IT/field-reporting-mobile/releases/latest)
   on the phone, and optionally check it against `SHA256SUMS`.
2. Open the file. Android asks you to allow installing apps from your browser or file manager; allow it for this
   install.
3. Open **Field Reporting** (*Kenttäraportointi* on a phone in Finnish).

The app is not in Google Play. The release notes say how the APK is signed:

- An APK named `field-reporting-<version>.apk` is signed with Field Reporting's project key, and later versions
  install over it.
- An APK named `field-reporting-<version>-test-signed.apk` is signed with a test key made for that build only. It
  installs normally, but a later version cannot be installed over it: export your data first (Settings → Export
  all data), uninstall, then install the new version.

Releases signed with the project key carry Field Reporting's project certificate, whose SHA-256 fingerprint is:

```
5e0760733f15cb61ac0d3907d56dfda5580f7ca73b67ab162c96064c6b9c4c55
```

Check an APK with `apksigner verify --print-certs field-reporting-<version>.apk`. Each release's notes give the
fingerprint of the certificate that actually signed it, under **Signing**; trust those over this page if they
differ.

### iOS

There is no App Store or TestFlight build. The iOS app builds from source with Xcode (see
[Building from source](#building-from-source)) and is checked in CI with a simulator build.

## Usage

1. **Try it**: Settings → **Load example data** adds three sites, three templates and five reports with photos, in
   the app's language. **Remove example data** takes them away again and keeps your own records.
2. **Add a site** under **Sites** (optional: a report may have no site).
3. **New report**: choose a template and a site; the title defaults to the template and site name.
4. **Fill in** the fields. Required fields are marked with `*`; invalid values are explained under the field.
   Add observations with a status, photos with **Take photo** or **Choose from gallery**, and the location with
   **Add current location** if you want it.
5. **Complete report** when done. Missing or invalid values are listed instead; fix them and try again. A
   completed report is locked.
6. **Share** as a PDF, or the data as a ZIP. **Duplicate as new draft** starts the next visit from this one.
7. **Find** earlier reports under **Reports**: search, and filter by status, site, template and date.

## Templates

A template is a list of fields. Each field has a label, an optional hint and a *required* switch.

| Field type | Value in a report | Completion check |
| --- | --- | --- |
| Text | One line, up to 500 characters | Required: not empty |
| Long text | Several lines, up to 5,000 characters | Required: not empty |
| Status or choice | One of 2–20 choices, each shown as OK, attention, fault or neutral (with a symbol, not only a colour) | Required: chosen |
| Checkbox | Yes or no | Required: ticked |
| Number | A decimal number, typed with a comma or a point; unit, minimum, maximum and 0–6 decimals | Within the limits and decimals |
| Photos | 1–30 photos per field | Required: at least one |

Saving a changed template creates a new **version**. Reports keep the version they were started with, so their
fields never change under them. A template that reports use cannot be deleted; archive it instead.

## Exports

Every export is written into the app's temporary folder and handed to the **system share sheet**, so you choose
where it goes (email, a file manager, a cloud drive, another app). The app keeps no copy, and the folder is emptied
at the next start.

- **PDF of a report** (`<title>-<date>.pdf`): for reading and printing. Always light, A4, with the answers,
  observations, photos, the location and the times with their UTC offset. Every page ends with the notice that
  times and the location come from the device and are not proof.
- **Data of a report** (`<title>-<date>.zip`) and **all data** (Settings → **Export all data**, without example
  data): a ZIP file with
  - `export.json`: the structured export, described in [docs/export-format.md](docs/export-format.md) with a JSON
    Schema in [docs/export-format.schema.json](docs/export-format.schema.json);
  - `reports.csv`: one row per field and per observation, for spreadsheets (UTF-8 with a byte order mark; in
    Finnish semicolons and decimal commas, in English commas and decimal points; text that a spreadsheet would run
    as a formula is prefixed with an apostrophe);
  - `photos/<photo id>.jpg`: the photos, with their size and SHA-256 in `export.json`.

There is no import in v0.1.0. The export is the way to keep a copy of your data or move it to another system.

## Privacy and data

The short version: everything stays on the phone, and only what you share leaves it. The details, including what
the operating system does and does not protect, are in [docs/privacy.md](docs/privacy.md).

- **No network**: the Android release build has no internet permission at all; there is no account, analytics,
  advertising or crash reporting.
- **Permissions**: only the location, asked when you tap *Add current location*, for that moment, while the app is
  open. On Android, photos are taken with the system camera app and chosen with the system photo picker, so the app
  has **no camera or storage permission**. On iOS the system asks for camera access the first time you take a
  photo.
- **Photos lose their metadata**: the stored copy is re-encoded without EXIF, so it has no GPS position, camera
  serial number or original time. The location of a report is only what you attach with *Add current location*.
- **Storage**: the database and photos are in the app's private storage, which other apps cannot read. The app does
  **not encrypt** them itself; it relies on the operating system's app sandbox and device encryption, so use a
  screen lock. **Cloud backup is turned off** for the app on Android.
- **Deletion**: deleting a report, site or all data removes the records and photo files at once. Uninstalling
  removes everything.
- **Not evidence**: times come from the phone's clock and the location from its positioning, both of which the
  phone's user can change. Nothing is signed or timestamped by a third party.

See [SECURITY.md](SECURITY.md) for reporting security problems.

## Interoperability

Field Reporting adopts areas 1, 3, 7, 8, 9 and 10 of the
[JSP-IT application interoperability standard](https://github.com/JSP-IT-Solutions-Group/.github/blob/main/docs/interoperability/README.md),
version **1.0.0**. It is a standalone mobile app: it offers **no API, no events or webhooks and no
`Idempotency-Key`**, and has **no sign-in**, so areas 2, 4, 5 and 6 are not adopted. It is not part of JSP-IT
Business Suite; [docs/suite-integration.md](docs/suite-integration.md) describes how it could feed other JSP-IT
apps in the future, which does not exist yet.

| Area | In Field Reporting | Tests |
|---|---|---|
| 1. Independent deployment | Installs and runs on its own with its own SQLite database and files, with no server, account or other app. No setting is needed. | `tests/offline.test.ts`: *has no network calls in the app code*, *asks for no network, camera, storage or background location permission in the release build* |
| 3. Identifiers | App id `field-reporting-mobile`. Sites, templates, reports and photos have random UUID version 7 ids that never change; template fields and choices have short ids in the resource id format. An installation id (a UUID) is created at the first start and written into every export. | `tests/domain.test.ts`: *ids*; `tests/repository.test.ts`: *keeps one installation id until everything is deleted* |
| 7. Data import and export | The whole data set (without example data) or one report as a versioned JSON document, `format` `field-reporting-mobile-export`, `formatVersion` 1, with `exportId`, `exportedAt` in UTC and stable ids, in a ZIP with CSV and photos ([docs/export-format.md](docs/export-format.md)). The same data gives the same document apart from `exportedAt` and `exportId`. A reader refuses a newer `formatVersion`. Times inside the data are local times with their offset, as the point of a field report is the time on site. No import yet. | `tests/export.test.ts`: *follows the interoperability envelope and this app's schema* (validated against the standard's `export-document.schema.json` and the app's schema), *gives the same document for the same data apart from exportedAt and exportId*, *refuses a newer format version and other formats*, *refuses broken references, ids and timestamps*, *CSV* |
| 8. Finnish and English | Every screen, message, PDF and CSV heading in both languages; the language follows the phone or is chosen in the app. Dates and numbers are formatted with the platform's locale data (`18.12.2026 klo 14.05`, `1 234,5`); sites sort with the language's collation. Codes, ids and the JSON export are never translated. | `tests/i18n.test.ts` (*has the same keys in Finnish and English*, *has the same placeholders*, *uses only keys that exist*, *formats recorded times*); `tests/domain.test.ts`: *sorts Å, Ä and Ö after Z in Finnish* |
| 9. Accessibility and user interface | Target WCAG 2.2 AA in light and dark: text contrast at least 4.5:1, control outlines 3:1; every control has a screen reader label and role; status has a text and a symbol besides its colour; destructive actions ask first and say what will be lost. | `tests/i18n.test.ts`: *meets WCAG AA contrast in the light theme*, *… dark theme*, *never shows status by colour alone* |
| 10. Security, privacy and tenant isolation | One person's data on one device; no network, no third parties; minimal permissions; photo metadata removed; exports are untrusted input for their readers: the app's own reader checks every id, reference and timestamp, and CSV cells that a spreadsheet would run as a formula are neutralised. `SECURITY.md`, pinned dependencies, licence checks and CI. | `tests/media.test.ts`: *re-encodes without metadata*; `tests/export.test.ts`: *protects CSV cells from spreadsheet formulas*; `tests/offline.test.ts` |

The automated contrast check is not an accessibility audit, and the screen reader labels have not yet been checked
by people who use a screen reader.

## Building from source

Requirements: Node.js 24 (22.16 or later), JDK 21 and the Android SDK (platform 37, build tools 37.0.0, NDK
28.2.13676358) for Android; macOS with Xcode, Ruby and CocoaPods for iOS.

```bash
npm ci
npm run lint          # ESLint
npm run typecheck     # TypeScript, app and tests
npm test              # Jest: model, database (Node.js's built-in SQLite), files, export, languages
npm run licenses      # licences of the npm packages in the app, and the list shown in the app

# Android
./android/gradlew -p android assembleRelease        # android/app/build/outputs/apk/release/app-release.apk
node scripts/check-android-licenses.mjs             # licences of the Android libraries

# iOS
bundle install
(cd ios && bundle exec pod install)
node scripts/check-ios-licenses.mjs                 # licences of the pods
xcodebuild -workspace ios/FieldReporting.xcworkspace -scheme FieldReporting -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

For development, `npm start` runs the Metro bundler on port 3314 and `npm run android` installs a debug build.

To sign an Android release build, set `FIELD_REPORTING_KEYSTORE` (path to the keystore),
`FIELD_REPORTING_KEYSTORE_PASSWORD`, `FIELD_REPORTING_KEY_ALIAS` and `FIELD_REPORTING_KEY_PASSWORD`. Without them the
release build is signed with the Android SDK's debug key, for testing only. The release workflow takes the key from
the repository secrets `FIELD_REPORTING_KEYSTORE_BASE64`, `FIELD_REPORTING_KEYSTORE_PASSWORD`,
`FIELD_REPORTING_KEY_ALIAS` and `FIELD_REPORTING_KEY_PASSWORD` (Field Reporting's own project key), or signs with a
throwaway test key when there are none.

The screenshots in this README and their Finnish versions are taken from a release build on an Android emulator
with `node scripts/screenshots.mjs` (see the script for the steps).

## Architecture

```text
App.tsx              app shell: opens the database, start-up clean-up, language, theme, navigation, tab bar
src/
├── domain/          ids (UUID v7), local timestamps with offset, decimal numbers, sites, templates, reports, photos
├── db/              SQL interface, numbered migrations, the repository (all reads and writes), op-sqlite adapter
├── media/           photo pipeline: picker, metadata-free re-encoding, private storage, clean-up of leftovers
├── location/        location on request; the native module is in modules/field-location
├── services/        operations across the database and files (photos, deletion, start-up)
├── export/          export document, CSV, ZIP writer, PDF writer, exporter
├── sync/            the interface of a future synchronisation adapter; v0.1.0 has none
├── i18n/            Finnish and English texts, formatting
├── demo/            starter templates, example data and its generated photos
├── legal/           licence lists shown in the app
└── ui/              screens, components, light and dark palettes, a small stack navigator
```

The choices, including why each library was picked, are explained in [docs/architecture.md](docs/architecture.md).
The libraries and their licences are listed in [docs/third-party-licenses.md](docs/third-party-licenses.md) and
[docs/dependency-licenses.md](docs/dependency-licenses.md), and in the app under **Settings → Open-source
licences**.

## License

[MIT](LICENSE) © JSP-IT
