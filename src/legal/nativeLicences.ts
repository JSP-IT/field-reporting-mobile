/**
 * The Android and iOS libraries that React Native and the native packages bring into the app, grouped as in
 * docs/dependency-licenses.md. CI checks the Android list against the release build's dependencies
 * (scripts/check-android-licenses.mjs) and the iOS pods' declared licences (scripts/check-ios-licenses.mjs).
 */
export const ANDROID_LIBRARIES: { name: string; license: string }[] = [
  { name: 'React Native for Android (com.facebook.react)', license: 'MIT' },
  { name: 'Hermes (com.facebook.hermes)', license: 'MIT' },
  { name: 'Fresco (com.facebook.fresco)', license: 'MIT' },
  { name: 'Yoga annotations (com.facebook.yoga)', license: 'MIT' },
  { name: 'Infer annotations (com.facebook.infer.annotation)', license: 'MIT' },
  { name: 'fbjni (com.facebook.fbjni)', license: 'Apache-2.0' },
  { name: 'SoLoader (com.facebook.soloader)', license: 'Apache-2.0' },
  { name: 'AndroidX libraries (androidx.*)', license: 'Apache-2.0' },
  { name: 'Kotlin standard library and coroutines (org.jetbrains.kotlin, org.jetbrains.kotlinx)', license: 'Apache-2.0' },
  { name: 'JetBrains annotations (org.jetbrains:annotations)', license: 'Apache-2.0' },
  { name: 'JSpecify (org.jspecify)', license: 'Apache-2.0' },
  { name: 'OkHttp and Okio (com.squareup)', license: 'Apache-2.0' },
  { name: 'Guava ListenableFuture (com.google.guava:listenablefuture)', license: 'Apache-2.0' },
  { name: 'JSR 305 annotations (com.google.code.findbugs)', license: 'Apache-2.0' },
  { name: 'javax.inject', license: 'Apache-2.0' },
  { name: 'Bolts Tasks (com.parse.bolts)', license: 'BSD-3-Clause' },
  { name: 'SQLite, built into op-sqlite', license: 'Public domain' },
];

export const IOS_LIBRARIES: { name: string; license: string }[] = [
  { name: 'React Native for iOS and its pods (React-*, RCT*, Yoga, hermes-engine)', license: 'MIT' },
  { name: 'Folly (RCT-Folly)', license: 'Apache-2.0' },
  { name: 'Boost', license: 'BSL-1.0' },
  { name: 'double-conversion', license: 'BSD-3-Clause' },
  { name: 'fmt', license: 'MIT' },
  { name: 'fast_float', license: 'MIT OR Apache-2.0 OR BSL-1.0' },
  { name: 'glog', license: 'BSD-3-Clause' },
  { name: 'SocketRocket', license: 'BSD-3-Clause' },
  { name: 'ZIPFoundation (used by react-native-file-access)', license: 'MIT' },
  { name: 'SQLite, built into op-sqlite', license: 'Public domain' },
];
