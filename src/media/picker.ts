/**
 * Taking and choosing photos. On Android the system camera app and the system photo picker are used, so the app
 * needs no camera or storage permission; on iOS the system asks for camera access the first time.
 */
import { launchCamera, launchImageLibrary, type ImagePickerResponse } from 'react-native-image-picker';
import { pathFromUri } from './fileSystem';

export interface PickedImage {
  uri: string;
  path: string;
  byteSize?: number;
}

export type PickResult =
  | { status: 'ok'; images: PickedImage[] }
  | { status: 'cancelled' }
  | { status: 'error'; code: 'cameraUnavailable' | 'permission' | 'other'; message?: string };

export function toPickResult(r: ImagePickerResponse): PickResult {
  if (r.didCancel) {
    return { status: 'cancelled' };
  }
  if (r.errorCode) {
    const code =
      r.errorCode === 'camera_unavailable' ? 'cameraUnavailable' : r.errorCode === 'permission' ? 'permission' : 'other';
    return { status: 'error', code, message: r.errorMessage };
  }
  const images = (r.assets ?? [])
    .filter(a => !!a.uri)
    .map(a => ({ uri: a.uri!, path: pathFromUri(a.uri!), byteSize: a.fileSize }));
  return images.length ? { status: 'ok', images } : { status: 'cancelled' };
}

export type PhotoSourceKind = 'camera' | 'library';

export async function pickImages(kind: PhotoSourceKind, limit: number): Promise<PickResult> {
  try {
    const common = {
      mediaType: 'photo' as const,
      // No location or other metadata is read from the image; the stored copy is re-encoded without metadata.
      includeExtra: false,
      includeBase64: false,
      quality: 1 as const,
    };
    const r =
      kind === 'camera'
        ? await launchCamera({ ...common, saveToPhotos: false, cameraType: 'back' })
        : await launchImageLibrary({ ...common, selectionLimit: Math.max(1, limit) });
    return toPickResult(r);
  } catch (e) {
    return { status: 'error', code: 'other', message: String(e) };
  }
}
