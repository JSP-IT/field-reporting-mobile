# Export format

Field Reporting shares data as a ZIP file. This page describes its contents so that other programs can read it.
The JSON document follows the versioned export envelope of the
[JSP-IT application interoperability standard](https://github.com/JSP-IT-Solutions-Group/.github/blob/main/docs/interoperability/README.md#versioned-json-documents)
1.0.0, and its full shape is in the JSON Schema [export-format.schema.json](export-format.schema.json)
(JSON Schema 2020-12).

## The ZIP file

| Entry | Content |
| --- | --- |
| `export.json` | The export document, UTF-8 JSON, described below. |
| `reports.csv` | The same reports as a table for spreadsheets, described below. For people; programs should read `export.json`. |
| `photos/<photo id>.jpg` | Every photo of the exported reports, JPEG without metadata. |

Entries are stored without compression (the photos are JPEG already), with UTF-8 names. Every entry carries the
export's time. The file is called `field-reporting-export-<date>.zip` for all data and `<report title>-<date>.zip`
for one report.

## The document

```json
{
  "format": "field-reporting-mobile-export",
  "formatVersion": 1,
  "app": "field-reporting-mobile",
  "appVersion": "0.1.0",
  "exportedAt": "2026-12-18T12:00:00Z",
  "exportId": "019b3a4e-6f10-7c2a-9d41-6c0e2f8a7b31",
  "installationId": "019b2f10-2c44-7a8e-8f3b-1d5e9c7a4b20",
  "scope": "all",
  "notice": "Times and locations in this export were recorded by the device that made it. They are not proof of when or where anything happened, and nothing in this file is signed or certified.",
  "data": { "sites": [], "templates": [], "reports": [] },
  "counts": { "sites": 0, "templates": 0, "reports": 0, "photos": 0 }
}
```

| Field | Meaning |
| --- | --- |
| `format` | Always `field-reporting-mobile-export`. |
| `formatVersion` | `1`. It grows only with an incompatible change. **Readers must refuse a newer version** than they know. |
| `app`, `appVersion` | The app id and the version that wrote the file. |
| `exportedAt` | When the file was written, RFC 3339 in UTC. |
| `exportId` | A random UUID of this export. |
| `installationId` | A random UUID made when the app was first started on the phone; the same in every export of that installation until all data is deleted. |
| `scope` | `all`: every site, template and report except example data (an example site or template that one of your own reports uses is included, marked `"example": true`). `reports`: the chosen report with its site and template (an example report is marked `"example": true`). |
| `notice` | The statement that times and locations are not proof. |
| `data` | `sites`, `templates` and `reports`, each sorted by `id`. |
| `counts` | The number of sites, templates, reports and photos in `data`. |

The same data gives the same document apart from `exportedAt` and `exportId`. Readers ignore fields they do not
know; later versions of format 1 may add optional fields.

### Ids and times

- `id`s of sites, templates, reports and photos are UUID version 7, lowercase. They never change and are never
  reused. Template field and choice ids are short strings in the standard's resource id format
  (`^[A-Za-z0-9_.:-]{1,80}$`, for example `f-overall`, `o-ok`). Treat all ids as opaque.
- Record times (`createdAt`, `updatedAt`, `completedAt`, `capturedAt`) are **local times of the phone with their UTC
  offset**, RFC 3339 to the second: `2026-12-18T14:05:00+02:00`. A report also has `timeZone`, the IANA time zone of
  the phone when the report was started (`Europe/Helsinki`). The local time is kept on purpose: the time on site is
  what a field report is about. Convert with the offset to get UTC.
- Only `exportedAt` is in UTC.

### Sites

```json
{
  "id": "019b2f10-3a11-7b0e-a1c4-5f6e7d8c9b01",
  "name": "Harbour Depot",
  "customer": "Example Logistics Ltd",
  "address": "Varastotie 8, 01510 Vantaa",
  "contactName": "Maija Virtanen",
  "contactPhone": "+358 40 000 0002",
  "notes": "Gate code at the reception.",
  "version": 2,
  "createdAt": "2026-12-04T08:00:00+02:00",
  "updatedAt": "2026-12-10T09:12:44+02:00"
}
```

`version` starts at 1 and grows with every change. Empty texts are empty strings.

### Templates

```json
{
  "id": "019b2f10-3a11-7b0e-a1c4-5f6e7d8c9b02",
  "currentVersion": 2,
  "archived": false,
  "createdAt": "2026-12-04T08:00:00+02:00",
  "updatedAt": "2026-12-09T16:20:00+02:00",
  "versions": [
    {
      "version": 1,
      "name": "Site inspection",
      "description": "General inspection.",
      "createdAt": "2026-12-04T08:00:00+02:00",
      "fields": [
        {
          "id": "f-overall", "type": "choice", "label": "Overall condition", "required": true,
          "options": [
            { "id": "o-ok", "label": "OK", "tone": "ok" },
            { "id": "o-attention", "label": "Needs attention", "tone": "attention" },
            { "id": "o-fault", "label": "Serious defect", "tone": "fault" }
          ]
        },
        { "id": "f-people", "type": "number", "label": "People on site", "required": false, "decimals": 0, "min": "0" },
        { "id": "f-photos", "type": "photos", "label": "Photos", "required": false, "maxPhotos": 10 }
      ]
    }
  ]
}
```

All versions of each exported template are included. Field types:

| `type` | Extra properties | Value in `report.values` |
| --- | --- | --- |
| `text` | | string |
| `multiline` | | string, may contain line breaks |
| `choice` | `options`: 2–20 of `{id, label, tone}`, `tone` one of `ok`, `attention`, `fault`, `neutral` | the chosen option's `id` |
| `checkbox` | | `true` or `false` |
| `number` | `decimals` (0–6), optional `unit`, `min`, `max` (decimal strings) | a decimal string with a dot, for example `"4.5"`, `"-2"` (never a JSON number) |
| `photos` | `maxPhotos` (1–30) | none; the photos are in `report.photos` with `attachedTo.kind` `field` |

Every field may have `help`, a hint shown under the label. Readers should keep a field type they do not know as
unknown rather than fail.

### Reports

```json
{
  "id": "019b3a1c-0f00-7d55-8c2e-0a1b2c3d4e5f",
  "siteId": "019b2f10-3a11-7b0e-a1c4-5f6e7d8c9b01",
  "templateId": "019b2f10-3a11-7b0e-a1c4-5f6e7d8c9b02",
  "templateVersion": 1,
  "title": "Monthly inspection, Harbour Depot",
  "status": "completed",
  "values": { "f-overall": "o-attention", "f-people": "4" },
  "observations": [
    {
      "id": "019b3a1c-1200-7e01-9a3b-112233445566",
      "text": "Railing loose at the loading bay.",
      "status": "fault",
      "createdAt": "2026-12-17T10:12:00+02:00",
      "photoIds": ["019b3a1c-1300-7a02-8b4c-223344556677"]
    }
  ],
  "location": { "latitude": 60.3007, "longitude": 25.0438, "accuracyM": 6, "capturedAt": "2026-12-17T10:05:00+02:00" },
  "timeZone": "Europe/Helsinki",
  "createdAt": "2026-12-17T10:00:00+02:00",
  "updatedAt": "2026-12-17T10:41:00+02:00",
  "completedAt": "2026-12-17T10:41:00+02:00",
  "version": 9,
  "duplicatedFrom": null,
  "photos": [
    {
      "id": "019b3a1c-1300-7a02-8b4c-223344556677",
      "attachedTo": { "kind": "observation", "id": "019b3a1c-1200-7e01-9a3b-112233445566" },
      "position": 0,
      "file": "photos/019b3a1c-1300-7a02-8b4c-223344556677.jpg",
      "mediaType": "image/jpeg",
      "width": 2048,
      "height": 1536,
      "byteSize": 412337,
      "sha256": "9f2c…",
      "caption": "",
      "source": "camera",
      "createdAt": "2026-12-17T10:13:00+02:00"
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `siteId` | The site, or `null`. Always one of the exported sites. |
| `templateId`, `templateVersion` | The template version the report was written with. Always included in `templates`. |
| `status` | `draft` or `completed`. A completed report has `completedAt` and is no longer changed by the app. |
| `values` | Answers by field id, see the table above. Unanswered fields are missing. A draft may hold a value that does not pass the template's checks yet; a completed report's values passed them when it was completed. |
| `observations` | In the order shown, each with `status` `ok`, `attention`, `fault` or `info`, and the ids of its photos. |
| `location` | `null`, or the position attached on request: degrees (WGS 84) as JSON numbers, `accuracyM` in metres or `null`. |
| `version` | Grows with every change of the report or its photos. Together with `id` it identifies one state of the report. |
| `duplicatedFrom` | The report this draft was started from, or `null`. That report may not be in the export. |
| `photos` | Sorted by `attachedTo` and `position`. `file` is the path in the ZIP, `sha256` the hash of that file (lowercase hex) to check it is complete. `source` is `camera`, `library` or `example`. |

## The CSV file

`reports.csv` is UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting. In Finnish the separator is a
semicolon and numbers have a decimal comma; in English a comma and a decimal point. The header row is in the app's
language. There is one row per field of each report and one per observation:

| Column | Content |
| --- | --- |
| Report id, Title, Status, Site, Customer, Template, Template version, Created, Completed, Latitude, Longitude | The report, repeated on each of its rows. Times as in the JSON. |
| Type | *Field* or *Observation*. |
| Item | The field label, or the observation's status. |
| Value | The answer as shown in the app (the choice label, *Yes* or *No*, the number with its unit), or the observation text. |
| Photos | The number of photos of the field or observation. |

Text that a spreadsheet would run as a formula (starting with `=`, `+`, `-`, `@`, tab or carriage return) is
prefixed with an apostrophe. The CSV is for reading; ids and the JSON are for programs.

## Reading an export

A reader should:

1. Check `format` and refuse a `formatVersion` newer than it knows.
2. Treat the file as untrusted input: check ids, references (`siteId`, `templateId` + `templateVersion`,
   `photoIds`), timestamps and lengths, and open only `photos/<id>.jpg` entries named in the document.
3. Check each photo against its `sha256` and `byteSize`.
4. Keep the ids, so that a later export of the same records can be matched to the earlier one, and use `version` to
   see whether a report changed.

The app's own reader, `parseExportDocument` in `src/export/exportFormat.ts`, does steps 1 and 2 and is covered by
`tests/export.test.ts`. The app has no import yet.
