First release of Field Reporting (Kenttäraportointi in Finnish): a mobile app for site inspections, service visits and other field reports. Start a report from your own template, fill in statuses, numbers and notes, add observations and photos and, if you want, the current location, then lock it and share it as a PDF or as data. Everything stays on the phone; the Android app has no internet permission.

## Highlights

- **Sites and templates:** customers and work sites, and report templates with text, status or choice, checkbox, number and photo fields. Changing a template creates a new version; existing reports keep theirs.
- **Reports that save themselves:** drafts are saved as you type, also when the phone rings. Observations with a status and their own photos.
- **Photos without metadata:** taken with the camera or chosen from the gallery, re-encoded without EXIF or GPS into the app's private storage. No camera or storage permission on Android.
- **Location only when you ask:** one position with its accuracy, asked while the app is open, never in the background.
- **Complete, lock and duplicate:** completing checks required fields and values; a completed report is locked and can start the next visit as a new draft.
- **Search** by text, site, template, status and date.
- **Share** a report as a PDF, or a report or all data as a ZIP with JSON (documented, with a JSON Schema), CSV for spreadsheets and the photos.
- **Finnish and English, light and dark,** and example data to try the app right away.

## Installation

Requires Android 7.0 or later. Download the APK below on your phone, open it and allow the install. The app is not in Google Play. Verify the download with `SHA256SUMS`. There is no iOS binary; the iOS app builds from source with Xcode.

## Notes

- Times and locations come from the phone's clock and positioning. They are not proof of when or where anything happened, and the PDF and the export say so.
- The app does not encrypt its data itself; it relies on Android's app sandbox and device encryption. Use a screen lock.
- There is no import yet. Use Settings, Export all data to keep a copy of your data.
