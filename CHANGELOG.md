# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- Build tooling: the Ruby gems that install CocoaPods for the iOS build now need Active Support 7.2.3.1 or later and
  concurrent-ruby 1.3.7 or later, and a committed `Gemfile.lock` pins the exact versions for CI and Dependabot. The
  gems are not part of the app.
- Build tooling: the test and lint tools use fixed versions of glob and minimatch. They are not part of the app.

## [0.1.0] - 2026-12-18

The first release: an offline-first field reporting app for Android and iOS, in Finnish and English.

### Added

- Customers and work sites with contact details and notes.
- Report templates with text, long text, status or choice, checkbox, number and photo set fields, required fields
  and hints. Changing a template creates a new version; reports keep theirs. Two starter templates.
- Reports from a template, saved as you type: field values, observations with a status and photos, and an optional
  location taken on request.
- Photos from the camera or the gallery, re-encoded without metadata (no EXIF or GPS) into the app's private
  storage, at most 2048 pixels on the long edge, with captions. Leftovers of an interrupted capture are removed at
  the next start.
- Local timestamps with the UTC offset and the IANA time zone on every record.
- Completing a report checks the required fields and values and locks it; a completed report can be duplicated into
  a new draft.
- History search by text, site, template, status and date.
- Sharing a report as a PDF (always light, with the notice that times and locations are not proof on every page),
  a report's data or all data as a ZIP with `export.json` (`field-reporting-mobile-export`, `formatVersion` 1, with a
  JSON Schema), `reports.csv` and the photos.
- Deleting photos, observations, reports, sites with their reports, example data and all data, each after a
  confirmation.
- Example data in the app's language with generated photos.
- Finnish and English, light and dark themes following the phone or chosen in the app, screen reader labels.
- Android: no internet, camera or storage permission; location only in the foreground; cloud backup turned off.
- An interface for a future synchronisation adapter, without an implementation.
- CI: lint, type check, tests, licence checks of the npm, Android and iOS dependencies, `npm audit`, an Android
  release build and an iOS simulator build. Tagged releases publish a signed APK with `SHA256SUMS`.

[Unreleased]: https://github.com/JSP-IT/field-reporting-mobile/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/JSP-IT/field-reporting-mobile/releases/tag/v0.1.0
