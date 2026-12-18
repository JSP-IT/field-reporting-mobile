# Contributing

Thank you for helping to improve Field Reporting. Bug reports, translations, documentation and code are all
welcome.

## Reporting issues

- Search the existing issues first.
- For bugs, describe what you did, what you expected and what happened, and include the app version, the Android or
  iOS version and the device. For export problems, attach the exported file if you can (remove anything
  confidential: exports contain names, addresses, photos and locations).
- Report security problems privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## Development setup

Requirements: Node.js 24, JDK 21 and the Android SDK (platform 37, build tools 37.0.0, NDK 28.2.13676358) for
Android; macOS with Xcode, Ruby and CocoaPods for iOS. This is a bare React Native app; it does not use Expo.

```bash
npm ci
npm start                      # Metro on port 3314
npm run android                # debug build on a connected phone or emulator
npm test                       # all Jest tests, no device needed
```

For iOS: `bundle install`, `(cd ios && bundle exec pod install)`, then open `ios/FieldReporting.xcworkspace` in
Xcode, or `npm run ios`.

## Before you open a pull request

```bash
npm run lint && npm run typecheck && npm test && npm run licenses
./android/gradlew -p android assembleRelease
node scripts/check-android-licenses.mjs
```

CI runs the same, and an iOS simulator build. If you change the user interface, take the screenshots again with
`node scripts/screenshots.mjs` on an emulator (it takes the English ones into `docs/screenshots` and the Finnish ones,
with the same example data in Finnish, into `docs/screenshots/fi` under the same file names), and include them.

## Guidelines

- **Small, focused pull requests** with a clear description of the change and why it is needed.
- **Tests:** add or update tests in `tests/` with every behaviour change. The database tests run the real
  migrations and queries on Node.js's built-in SQLite; the photo tests run the real pipeline on a temporary folder.
- **Database changes:** add a new numbered migration in `src/db/migrations.ts`. Never change a released migration.
- **Export format:** changes must stay backwards compatible within `formatVersion` 1 (new optional fields only).
  Update [docs/export-format.md](docs/export-format.md) and [docs/export-format.schema.json](docs/export-format.schema.json).
  An incompatible change needs `formatVersion` 2.
- **Numbers and times:** number field values are decimal strings, never floating point; record times with
  `localTimestamp` (local time with offset), export envelope times with `utcTimestamp`.
- **Translations:** every user-visible text is in both `src/i18n/en.ts` and `src/i18n/fi.ts`; the type checker and
  `tests/i18n.test.ts` compare them.
- **Accessibility:** every control needs an accessible label and role, touch targets of at least 44 points, and
  never colour alone to show a status. New colours must pass the contrast test in both themes.
- **Privacy:** the app must keep working offline without any network access. Do not add analytics, crash reporting,
  or libraries that need Google Play services or other proprietary SDKs. Do not add permissions without a reason
  that the README and [docs/privacy.md](docs/privacy.md) explain.
- **Dependencies:** avoid new dependencies where possible. New runtime dependencies must have an MIT-compatible
  licence; run `npm run licenses:write`, the Android and iOS licence checks, and update
  [docs/dependency-licenses.md](docs/dependency-licenses.md).
- **Changelog:** add a line under *Unreleased* in [CHANGELOG.md](CHANGELOG.md).

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
