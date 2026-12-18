/**
 * Operations that span the database and the photo files: adding and deleting photos, deleting reports, sites and
 * everything, and the clean-up at start-up. Files are deleted after the database change has been committed, so a
 * failure leaves at most an unused file, which the next start-up removes; never a record without its file.
 */
import { Repository, RepositoryError } from '../db/repository';
import { MediaError, MediaStore, type CleanupResult } from '../media/mediaStore';
import type { PickedImage } from '../media/picker';
import type { PhotoOwner, PhotoSource, Photo } from '../domain/photos';
import { starterTemplates } from '../demo/starterTemplates';
import type { Language } from '../i18n';

export interface AddPhotosResult {
  added: Photo[];
  failed: { code: MediaError['code'] | 'limit' | 'other' }[];
}

export class ReportService {
  constructor(
    readonly repo: Repository,
    readonly media: MediaStore,
  ) {}

  /** First start: creates the starter templates. Every start: removes leftovers of interrupted work. */
  async startUp(language: Language): Promise<CleanupResult> {
    if ((await this.repo.getSetting('starterTemplates')) === null) {
      for (const t of starterTemplates(language)) {
        await this.repo.createTemplate(t);
      }
      await this.repo.setSetting('starterTemplates', 'created');
    }
    await this.repo.installationId();
    return this.media.cleanup(await this.repo.allPhotoFileNames());
  }

  /**
   * Stores picked or captured images one by one. Images that do not fit (limits, unreadable, too large) are reported
   * and their temporary files removed; the others are kept.
   */
  async addPhotos(
    reportId: string,
    owner: PhotoOwner,
    images: PickedImage[],
    source: PhotoSource,
  ): Promise<AddPhotosResult> {
    const result: AddPhotosResult = { added: [], failed: [] };
    let room: number;
    try {
      room = await this.repo.photoRoom(reportId, owner);
    } catch (e) {
      // A locked or deleted report: none of the images is kept.
      for (const image of images) {
        await this.media.discardSource(image.path);
      }
      throw e;
    }
    for (const image of images) {
      if (room <= 0) {
        result.failed.push({ code: 'limit' });
        await this.media.discardSource(image.path);
        continue;
      }
      try {
        const stored = await this.media.importImage(image);
        try {
          result.added.push(
            await this.repo.addPhoto({
              id: stored.id,
              reportId,
              owner,
              fileName: stored.fileName,
              width: stored.width,
              height: stored.height,
              byteSize: stored.byteSize,
              sha256: stored.sha256,
              caption: '',
              source,
            }),
          );
          room--;
        } catch (e) {
          await this.media.deletePhotoFiles([stored.fileName]);
          throw e;
        }
      } catch (e) {
        if (e instanceof MediaError) {
          result.failed.push({ code: e.code });
        } else if (e instanceof RepositoryError && e.code === 'limit') {
          result.failed.push({ code: 'limit' });
        } else {
          result.failed.push({ code: 'other' });
        }
      }
    }
    return result;
  }

  async deletePhoto(photoId: string): Promise<void> {
    const file = await this.repo.deletePhoto(photoId);
    await this.media.deletePhotoFiles([file]);
  }

  async deleteObservationPhotos(reportId: string, observationId: string): Promise<void> {
    await this.media.deletePhotoFiles(await this.repo.deleteObservationPhotos(reportId, observationId));
  }

  async deleteReport(reportId: string): Promise<void> {
    await this.media.deletePhotoFiles(await this.repo.deleteReport(reportId));
  }

  async deleteSite(siteId: string): Promise<void> {
    await this.media.deletePhotoFiles(await this.repo.deleteSite(siteId));
  }

  async deleteExampleData(): Promise<void> {
    await this.media.deletePhotoFiles(await this.repo.deleteExampleData());
  }

  /** Deletes every record, setting and file of the app. The next start is like a new installation. */
  async deleteEverything(): Promise<void> {
    await this.repo.deleteEverything();
    await this.media.deleteAllFiles();
  }
}
