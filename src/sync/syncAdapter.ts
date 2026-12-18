/**
 * An optional synchronisation adapter: the seam where a future version could send completed reports to a server or
 * another system. Version 0.1.0 has no implementation and the app has no network access; the only adapter is the
 * one that does nothing. See docs/architecture.md and docs/suite-integration.md.
 *
 * The contract an implementation must keep:
 * - The app works fully without it; a failing adapter never blocks writing, completing or exporting reports.
 * - It sends the same documents as the export (format "field-reporting-mobile-export", formatVersion 1), so a
 *   receiver needs one reader for files and for synchronisation.
 * - Records keep their ids; a repeated push of the same report version is harmless (the report id together with
 *   its `version` is the idempotency key).
 * - Nothing is sent without the user turning synchronisation on.
 */
import type { Report } from '../domain/reports';

export interface SyncOutcome {
  reportId: string;
  reportVersion: number;
  status: 'sent' | 'skipped' | 'failed';
  message?: string;
}

export interface SyncAdapter {
  readonly id: string;
  /** Whether the user has set the adapter up and turned it on. */
  isEnabled(): Promise<boolean>;
  /** Offers completed reports to the remote side. Must not throw for one failing report. */
  pushCompleted(reports: Report[]): Promise<SyncOutcome[]>;
}

export const noSync: SyncAdapter = {
  id: 'none',
  isEnabled: async () => false,
  pushCompleted: async reports =>
    reports.map(r => ({ reportId: r.id, reportVersion: r.version, status: 'skipped' as const })),
};
