# Possible future integration with JSP-IT apps

> **This is possible future work. None of it exists in v0.1.0.** Field Reporting is a standalone app: it has no
> network access, no sign-in and no connection to JSP-IT Business Suite or any other app. This page records how it
> could later feed other JSP-IT apps, so that the data model and the export stay ready for it.

## What it would build on

Everything below would use what the app already has:

- **Stable ids:** every site, template, report and photo has a UUID that never changes, and template fields,
  choices and observations have stable ids. A receiver can recognise the same report, field or observation again.
- **Versions:** a report's `version` grows with every change, and a completed report no longer changes. `id` +
  `version` identifies one state.
- **The export document** (`field-reporting-mobile-export`, `formatVersion` 1, see
  [export-format.md](export-format.md)): an integration would read what it sends from the same document, so there is
  one description of the data for files and for synchronisation.
- **Statuses with tones:** choice options carry the tone `ok`, `attention`, `fault` or `neutral`, and observations
  the status `ok`, `attention`, `fault` or `info`, so a receiver can find the problems in a report without
  understanding the template.
- **The sync seam** `src/sync/syncAdapter.ts`: an adapter that the user turns on, that never blocks the app, and that
  pushes completed reports. v0.1.0 ships only the "no synchronisation" adapter.

The JSP-IT Business Suite apps already accept work from other apps through the suite's integration contract: task,
equipment and document endpoints under `/api/suite`, called with the signed-in person's own access token and an
`Idempotency-Key` (`^[A-Za-z0-9_.:-]{1,80}$`), so that a retry never creates a second item. A future version of
Field Reporting would be one more caller of those endpoints. It would first need an optional sign-in (authorization
code flow with PKCE in the system browser, as Stock Counter does with Equipment Checkout), the internet permission,
and a queue that keeps unsent items on the phone until the network is back.

## Ideas per app

### Business Checklists: follow-up tasks from faults

- **What:** an observation with status `fault` or `attention` in a completed report becomes a task ("Railing loose at
  the loading bay"), with the site and the report title in its details.
- **How:** `GET /api/suite/tasks/targets` and `POST /api/suite/tasks` with `target` `new` (or a list the person
  picks) and `source.app` `field-reporting-mobile`. A report has no web address, so the source link would be left
  out where the receiver allows it, or point to a shared export. `GET /api/suite/tasks?ids=…` could later show in
  the report whether the tasks are done.
- **Key:** `field-reporting-mobile:observation:<observation id>` (71 characters).

### Handover Log: a visit summary for the next shift

- **What:** a completed report becomes a handover entry for the team: site, template, overall status, the open faults
  and the number of photos, so the next shift sees what was found.
- **How:** Handover Log's integration API `POST /api/v1/handovers`, which already takes handovers made by other
  systems, for example from a completed checklist run. The person's access token or an API key the administrator
  creates would authorise it; the team and shift come from the person's choice.
- **Key:** `field-reporting-mobile:report:<report id>` (65 characters).

### Equipment Checkout: problems with equipment found on site

- **What:** a field linked to an item of Equipment Checkout and an observation marked `fault` report the problem on
  that item, optionally taking it out of use.
- **How:** `GET /api/suite/equipment?q=<asset tag>` to find the item and
  `POST /api/suite/equipment/{id}/problems` with `kind` `broken` (or `missing`), the observation text as `note` and
  `maintenance` when the person asks for it.
- **Key:** `field-reporting-mobile:equipment-problem:<observation id>` (77 characters).
- **Needs:** a new field type "equipment item" in templates (an asset tag, typed or read from the item's QR label).

### Document Expiry Tracker: certificates and inspection records

- **What:** a completed inspection report whose template is marked "creates a document" (for example a yearly fire
  extinguisher inspection) adds a document with an expiry date, so that the next inspection is reminded in time.
- **How:** `GET /api/suite/documents/targets` and `POST /api/suite/documents` with the report title, the site as
  `owner`, the completion date as `issueDate` and the expiry date from the template's validity period.
- **Key:** `field-reporting-mobile:document:<report id>` (68 characters).
- **Needs:** a template setting for the validity period, and a date field type.

## Principles any integration would keep

- The app keeps working fully offline and without any of these apps; integrations are off until the user sets them
  up, and their failures never block writing, completing or exporting a report.
- Only completed reports are sent, and only what the receiver needs (ids, titles, statuses, texts; photos only where
  the receiver stores them).
- Every send has an `Idempotency-Key` derived from a stable id, so retries after a lost connection are safe.
- The same rules about evidence apply: times and locations come from the phone and are not proof.
