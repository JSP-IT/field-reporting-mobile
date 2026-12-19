# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through GitHub's
[private vulnerability reporting](https://github.com/JSP-IT/field-reporting-mobile/security/advisories/new) for this
repository. Include the affected version, the Android or iOS version and device, a description and, if possible,
steps to reproduce.

We aim to acknowledge reports within 5 business days and will agree on a fix and disclosure timeline with you.

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |

## Scope

Field Reporting is an offline-first, single-user mobile app. Of particular interest: data readable by other apps,
data leaving the device without the user sharing it, photo metadata (location, device details) surviving into the
stored photos or the exports, formula injection through the CSV export, crashes or resource exhaustion caused by
picked images, and the app using permissions it should not need.

## How the app protects your data

- **No network:** the Android release build has no `INTERNET` permission (it is removed from the merged manifest),
  and the code makes no network requests (a test checks both). No analytics, ads or crash reporting. Debug builds
  add the permission only to reach the development server.
- **Permissions:** `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION`, asked only when the user taps *Add current
  location*, used in the foreground for one position. `ACCESS_BACKGROUND_LOCATION`, `CAMERA` and the storage
  permissions are explicitly removed: photos are taken by the system camera app and chosen with the system photo
  picker. (The manifest also lists `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, which AndroidX defines to keep the
  app's internal broadcasts private; it grants nothing to the app.) On iOS the app asks for location *when in use*
  only, and the system asks for camera access when a photo is first taken.
- **Photos:** every picked or captured image is decoded and written again as a new JPEG without metadata, so EXIF
  data such as GPS position, camera serial number and original time is not stored. Source files larger than 50 MB
  are refused before they are read; results larger than 8 MB are refused. The temporary copies are deleted at once,
  and leftovers of an interrupted capture are removed at the next start.
- **Storage:** the SQLite database and photos are in the app's private storage. The app does **not** add its own
  encryption; the data is protected by the operating system's app sandbox and, when the device is locked, by device
  encryption. On Android, backups to the cloud and device-to-device transfers are excluded
  (`allowBackup="false"` and data extraction rules). Database queries use bound parameters only.
- **Exports:** files are written into the app's cache folder and handed to the system share sheet; the folder is
  emptied at every start. Values that a spreadsheet would run as a formula (starting with `=`, `+`, `-`, `@`, tab
  or carriage return) are prefixed with an apostrophe in the CSV. ZIP entry names are checked against path
  traversal.
- **Release builds** are minified with R8 and built by GitHub Actions from the tagged source. The APK is published
  with a SHA-256 checksum and its signing certificate fingerprint.

## Recommendations

- Install only APKs from this repository's releases, and verify them against `SHA256SUMS` and the certificate
  fingerprint in the release notes.
- Use a screen lock on the phone: the app has no password of its own.
- Reports and exports may contain names, addresses, phone numbers, photos and locations. Share them only with
  people who should have them, and delete what you no longer need.

## Known limitations

- Times come from the device clock and the location from the device's positioning; both can be changed or spoofed
  by whoever controls the device. Nothing in a report is signed or timestamped by a third party, so a report is
  not evidence of when or where anything happened.
- There is no password protection or encryption inside the app; anyone who can unlock the phone can open the
  reports.
- iOS builds are verified in CI with a simulator build only; there is no published iOS binary.
