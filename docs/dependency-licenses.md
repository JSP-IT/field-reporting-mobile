# Dependency licence review

Field Reporting is MIT-licensed. Every library that ends up in the app was checked for a licence that allows
distributing the app under MIT: MIT, BSD, Apache 2.0, the Boost licence, or public domain. There are no copyleft
(GPL, LGPL, MPL) and no proprietary libraries; in particular the app does **not** use Google Play services. The
licences' notice requirements are met by the list in the app (**Settings → Open-source licences**) and by these
pages.

The checks run in CI, so a dependency update cannot bring in an unreviewed licence unnoticed:

| Check | What it looks at | Command |
| --- | --- | --- |
| npm packages | every package with a module in the release JavaScript bundle (from the bundle's source map) and every package with native code; compares the result with [third-party-licenses.md](third-party-licenses.md) and `src/legal/thirdPartyLicences.ts` | `npm run licenses` (`npm run licenses:write` updates both files) |
| Android libraries | the release build's runtime classpath (`:app:dependencies --configuration releaseRuntimeClasspath`), every group against a reviewed list | `node scripts/check-android-licenses.mjs` |
| iOS pods | the licence CocoaPods records for every pod of the app target, against an allow list | `node scripts/check-ios-licenses.mjs` (after `pod install`) |

## npm packages

25 packages, all MIT; the list with versions is in [third-party-licenses.md](third-party-licenses.md). The
development tools (Jest, ESLint, TypeScript, Babel, Metro, jpeg-js, fflate, Ajv) are not part of the app and are not
distributed with it.

## Android

The release build links 89 libraries (React Native 0.89.1, checked for v0.1.0):

| Group | Licence | Notes |
| --- | --- | --- |
| `com.facebook.react`, `com.facebook.hermes`, `com.facebook.yoga`, `com.facebook.fresco`, `com.facebook.infer.annotation` | MIT | React Native, the Hermes engine, Fresco image loading |
| `com.facebook.fbjni`, `com.facebook.soloader` | Apache-2.0 | |
| `androidx.*` | Apache-2.0 | Android Jetpack |
| `org.jetbrains.kotlin`, `org.jetbrains.kotlinx`, `org.jetbrains:annotations` | Apache-2.0 | Kotlin standard library and coroutines |
| `org.jspecify` | Apache-2.0 | |
| `com.squareup.okhttp3`, `com.squareup.okio` | Apache-2.0 | Part of React Native; the release app has no internet permission |
| `com.google.guava:listenablefuture`, `com.google.code.findbugs` | Apache-2.0 | Annotations and one interface, not Play services |
| `javax.inject` | Apache-2.0 | |
| `com.parse.bolts` | BSD-3-Clause | Used by Fresco |
| SQLite (compiled into op-sqlite) | Public domain | |

The app's own location module uses only the Android framework (`LocationManager`). The common React Native location
library was not used because it depends on Google's proprietary `play-services-location`.

## iOS

The pods of the app target, after `pod install`:

| Pods | Licence |
| --- | --- |
| React Native's pods (`React-*`, `RCT*`, `Yoga`, `hermes-engine`) and the native modules of the npm packages above | MIT |
| `RCT-Folly` | Apache-2.0 |
| `boost` | BSL-1.0 |
| `DoubleConversion`, `glog`, `SocketRocket` | BSD-3-Clause |
| `fmt` | MIT |
| `fast_float` | MIT OR Apache-2.0 OR BSL-1.0 |
| `ZIPFoundation` (used by react-native-file-access) | MIT |
| SQLite (compiled into op-sqlite) | Public domain |

## When a dependency changes

1. Run `npm run licenses`. If a new package appears, check its licence, then run `npm run licenses:write` and commit
   the updated files.
2. Build the Android release and run `node scripts/check-android-licenses.mjs`. A new group is reported; check its
   licence and add it to `GROUPS` in the script and to `ANDROID_LIBRARIES` in `src/legal/nativeLicences.ts`.
3. For iOS, CI runs `node scripts/check-ios-licenses.mjs`; a new licence text that is not on the allow list fails
   the build. Add it to `IOS_LIBRARIES` once reviewed.
4. Update this page.
