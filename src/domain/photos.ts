/** Photo attachments. The image files live in the app's private storage; the database keeps these records. */

export type PhotoOwner = { kind: 'field'; id: string } | { kind: 'observation'; id: string };
export type PhotoSource = 'camera' | 'library' | 'example';

export interface Photo {
  id: string;
  reportId: string;
  owner: PhotoOwner;
  position: number;
  /** File name inside the photo folder, `<id>.jpg`. */
  fileName: string;
  width: number;
  height: number;
  byteSize: number;
  /** SHA-256 of the stored file, lower-case hex: lets an export's reader check that a file is complete. */
  sha256: string;
  caption: string;
  source: PhotoSource;
  createdAt: string;
}

export const PHOTO_LIMITS = {
  /** A picked or captured file larger than this is refused before it is processed. */
  maxSourceBytes: 50 * 1024 * 1024,
  /** Long edge of the stored image, in pixels. Larger images are scaled down. */
  maxEdgePx: 2048,
  /** JPEG quality of the stored image, 0-100. */
  jpegQuality: 80,
  /** A processed image larger than this is refused (it would only happen with unusual images). */
  maxStoredBytes: 8 * 1024 * 1024,
  caption: 300,
} as const;

export function photoFileName(id: string): string {
  return `${id}.jpg`;
}
