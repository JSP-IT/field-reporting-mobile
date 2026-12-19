# Privacy and data

This page says what Field Reporting stores, where, who can see it and what the operating system does and does not
do for it. The app has no server and no account: JSP-IT receives nothing from it.

## What the app stores

| What | Where | Notes |
| --- | --- | --- |
| Sites: name, customer, address, contact person, phone, notes | SQLite database in the app's private storage | Typed by you. Contact details of other people are personal data; keep only what you need. |
| Templates and their versions | Same database | |
| Reports: answers, observations, title, status, times with the UTC offset, time zone | Same database | Times come from the phone's clock. |
| A location, when you tap *Add current location* | Same database, with the report | Latitude, longitude, accuracy and the time it was taken. Nothing else is ever located. |
| Photos | Image files in the app's private storage (`files/photos` on Android, the app's Documents folder on iOS) | Re-encoded without metadata, see below. |
| Settings: language, theme, an installation id | Same database | The installation id is a random UUID written into exports so that a reader can tell exports of different phones apart. It identifies nothing else. |

Temporary files (a photo being processed, an export being shared) are in the app's cache folder and are removed at
the next start at the latest.

## What leaves the phone

Nothing, unless you share it.

- **Android:** the release app has no internet permission, so the system does not let it open network connections.
  There is no analytics, advertising, crash reporting or update check.
- **iOS:** iOS has no internet permission to remove; the app simply contains no network code (a test checks that the
  app code makes no network calls).
- **Sharing:** when you share a PDF or a ZIP, the file goes to the app you choose in the system share sheet (email,
  a messenger, a cloud drive). From then on, that app's and the recipient's privacy practices apply.
- **Backups:** on Android, cloud backup and device-to-device transfer of the app's data are turned off. On iOS, the
  app's data is included in the device's iCloud or computer backup if you have those turned on, like any app's data;
  the app does not opt out in v0.1.0.

## Photos

A photo taken with the camera or chosen from the gallery is decoded and written again as a new JPEG, at most 2048
pixels on its long edge. The new file has **no EXIF or other metadata**: no GPS position, camera make or serial
number, or original time. The picked file itself is not changed: a photo chosen from the gallery stays in the
gallery, with its metadata, as before. A photo taken with the camera through the app is not saved to the gallery by
the app (on some phones the camera app may keep its own copy; that depends on the camera app).

On Android, the app uses the **system camera app** and the **system photo picker**, so it never gets the camera or
storage permission and can read only the photos you pick. On iOS, the system photo picker is used; iOS asks for
camera access the first time you take a photo.

## Location

- Asked only when you tap *Add current location* on a draft, for one position. There is no background location and
  the app never asks for it (on Android the background location permission is removed from the app; on iOS only
  *while using the app* is requested).
- If you refuse, the report works without a location. If you refused for good, the app offers to open the system
  settings.
- On Android the position comes from the platform's own location service (GPS and network); the app does not use
  Google Play services. On iOS it comes from Core Location.
- *Remove location* deletes it from the draft. A completed report keeps its location.

## What the operating system protects, and what it does not

- **Other apps cannot read** the database or photos: both platforms keep an app's private storage to that app.
- **Encryption at rest is the device's**: Android (file-based encryption) and iOS (Data Protection) encrypt the
  storage with keys tied to the screen lock. The app adds **no encryption of its own**. Without a screen lock, or on
  a rooted or jailbroken device, the data is as safe as the device.
- **Anyone who can unlock the phone can open the app**: there is no separate password.
- **Uninstalling deletes everything**, the database and the photos.
- On a **lost phone**, the data is protected only by the screen lock and the device encryption; use the platform's
  remote wipe if you need it.

## Times and locations are not proof

Every time in a report comes from the phone's clock, with the phone's time zone; the location comes from the phone's
positioning. Both can be wrong, and both can be changed by whoever controls the phone (setting the clock, mock
locations). Nothing is signed, sealed or timestamped by a third party. A report records what the phone said, which
is useful for your own records, but it is **not evidence** of when or where anything happened. Every PDF page and the
`notice` field of every export say so.

## Deleting data

- A photo, an observation, a report, a site with its reports, the example data or all data can be deleted in the app.
  The app asks first and says what will be lost. The records and the photo files are deleted at once.
- **Delete all data** (Settings) also deletes the settings and the installation id; the next start is like a new
  installation.
- Files you have shared are not affected: delete them where you shared them.

## Example data

The example data uses invented companies, people, sites and addresses, placeholder phone numbers (+358 40 000 000x),
and photos drawn by the app. It is marked as example data and left out of *Export all data*.
