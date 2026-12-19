/**
 * Photo files. Every photo goes the same way: the picked or captured file (a temporary copy in the cache folder) is
 * re-encoded into the staging folder without metadata and scaled down, then moved into the private photo folder,
 * and only then recorded in the database. Temporary files are removed at once, and whatever an interrupted capture
 * leaves behind (the app closed by the system while the camera was open, a crash between steps) is removed the next
 * time the app starts.
 */
import { join, type FileSystemPort } from './fileSystem';
import type { ImageProcessor } from './images';
import { PHOTO_LIMITS, photoFileName } from '../domain/photos';
import { uuidv7 } from '../domain/ids';

export class MediaError extends Error {
  constructor(
    public readonly code: 'sourceTooLarge' | 'resultTooLarge' | 'processingFailed' | 'storageFailed',
    message: string,
  ) {
    super(message);
    this.name = 'MediaError';
  }
}

export interface StoredImage {
  id: string;
  fileName: string;
  width: number;
  height: number;
  byteSize: number;
  sha256: string;
}

/** Temporary files that react-native-image-picker writes into the cache folder. */
export const PICKER_TEMP_PREFIX = 'rn_image_picker_lib_temp_';

export interface CleanupResult {
  staging: number;
  pickerTemps: number;
  exports: number;
  orphanPhotos: number;
}

export class MediaStore {
  readonly photosDir: string;
  readonly stagingDir: string;
  readonly exportsDir: string;

  constructor(
    private readonly fs: FileSystemPort,
    private readonly images: ImageProcessor,
    private readonly newId: () => string = () => uuidv7(),
    private readonly limits: {
      maxSourceBytes: number;
      maxStoredBytes: number;
      maxEdgePx: number;
      jpegQuality: number;
    } = PHOTO_LIMITS,
  ) {
    this.photosDir = join(fs.documentDir, 'photos');
    this.stagingDir = join(fs.cacheDir, 'staging');
    this.exportsDir = join(fs.cacheDir, 'exports');
  }

  async init(): Promise<void> {
    await this.fs.mkdir(this.photosDir);
    await this.fs.mkdir(this.stagingDir);
    await this.fs.mkdir(this.exportsDir);
  }

  photoPath(fileName: string): string {
    return join(this.photosDir, fileName);
  }

  photoUri(fileName: string): string {
    return `file://${this.photoPath(fileName)}`;
  }

  /** Only temporary copies in the app's own cache folder are ever deleted, never a file the user owns. */
  private isTemporary(path: string): boolean {
    return path.startsWith(`${this.fs.cacheDir.replace(/\/+$/, '')}/`);
  }

  private async removeQuietly(path: string | null | undefined): Promise<void> {
    if (!path) {
      return;
    }
    try {
      if (await this.fs.exists(path)) {
        await this.fs.unlink(path);
      }
    } catch {
      // Left for the next cleanup.
    }
  }

  /**
   * Stores one picked or captured image. `sourcePath` is deleted afterwards when it is a temporary copy in the cache
   * folder, whether the import succeeds or not.
   */
  async importImage(source: { uri: string; path: string; byteSize?: number }): Promise<StoredImage> {
    let processedPath: string | null = null;
    try {
      const sourceSize = source.byteSize ?? (await this.fs.size(source.path));
      if (sourceSize > this.limits.maxSourceBytes) {
        throw new MediaError('sourceTooLarge', 'The image file is too large');
      }
      let processed;
      try {
        processed = await this.images.toStrippedJpeg(
          source.uri,
          this.stagingDir,
          this.limits.maxEdgePx,
          this.limits.jpegQuality,
        );
      } catch (e) {
        throw new MediaError('processingFailed', `The image could not be read: ${String(e)}`);
      }
      processedPath = processed.path;
      const size = processed.byteSize || (await this.fs.size(processed.path));
      if (size > this.limits.maxStoredBytes) {
        throw new MediaError('resultTooLarge', 'The processed image is too large');
      }
      const id = this.newId();
      const fileName = photoFileName(id);
      const target = this.photoPath(fileName);
      try {
        await this.fs.mv(processed.path, target);
        processedPath = null;
        const sha256 = await this.fs.sha256(target);
        return { id, fileName, width: processed.width, height: processed.height, byteSize: size, sha256 };
      } catch (e) {
        await this.removeQuietly(target);
        throw new MediaError('storageFailed', `The image could not be stored: ${String(e)}`);
      }
    } finally {
      await this.removeQuietly(processedPath);
      if (this.isTemporary(source.path)) {
        await this.removeQuietly(source.path);
      }
    }
  }

  /** Removes the temporary copy of an image that is not going to be imported. */
  async discardSource(path: string): Promise<void> {
    if (this.isTemporary(path)) {
      await this.removeQuietly(path);
    }
  }

  /** Writes an image given as base64 (the bundled example photos) through the same pipeline. */
  async importBase64(base64: string): Promise<StoredImage> {
    const path = join(this.stagingDir, `${this.newId()}-source.jpg`);
    await this.fs.writeBase64(path, base64);
    return this.importImage({ uri: `file://${path}`, path });
  }

  async deletePhotoFiles(fileNames: Iterable<string>): Promise<void> {
    for (const name of fileNames) {
      if (/^[A-Za-z0-9._-]+$/.test(name)) {
        await this.removeQuietly(this.photoPath(name));
      }
    }
  }

  /**
   * Removes temporary files and photo files that no database record refers to: what an interrupted capture or
   * export leaves behind. Run at start-up, before anything new is captured.
   */
  async cleanup(knownPhotoFiles: Set<string>): Promise<CleanupResult> {
    const result: CleanupResult = { staging: 0, pickerTemps: 0, exports: 0, orphanPhotos: 0 };
    await this.init();
    for (const name of await this.fs.ls(this.stagingDir)) {
      await this.removeQuietly(join(this.stagingDir, name));
      result.staging++;
    }
    for (const name of await this.fs.ls(this.exportsDir)) {
      await this.removeQuietly(join(this.exportsDir, name));
      result.exports++;
    }
    for (const name of await this.fs.ls(this.fs.cacheDir)) {
      if (name.startsWith(PICKER_TEMP_PREFIX)) {
        await this.removeQuietly(join(this.fs.cacheDir, name));
        result.pickerTemps++;
      }
    }
    for (const name of await this.fs.ls(this.photosDir)) {
      if (!knownPhotoFiles.has(name)) {
        await this.removeQuietly(join(this.photosDir, name));
        result.orphanPhotos++;
      }
    }
    return result;
  }

  /** Removes every photo and temporary file ("Delete all data"). */
  async deleteAllFiles(): Promise<void> {
    await this.cleanup(new Set());
  }

  async readPhotoBase64(fileName: string): Promise<string | null> {
    const path = this.photoPath(fileName);
    if (!(await this.fs.exists(path))) {
      return null;
    }
    return this.fs.readBase64(path);
  }

  async photoExists(fileName: string): Promise<boolean> {
    return this.fs.exists(this.photoPath(fileName));
  }
}
