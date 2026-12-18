import ImageResizer from '@bam.tech/react-native-image-resizer';
import { pathFromUri } from './fileSystem';
import type { ImageProcessor } from './images';

export const imageResizer: ImageProcessor = {
  async toStrippedJpeg(sourceUri, outputDir, maxEdge, quality) {
    const r = await ImageResizer.createResizedImage(
      sourceUri,
      maxEdge,
      maxEdge,
      'JPEG',
      quality,
      0,
      outputDir,
      // keepMeta = false: the new file gets no EXIF data at all.
      false,
      { mode: 'contain', onlyScaleDown: true },
    );
    return { path: pathFromUri(r.path || r.uri), width: r.width, height: r.height, byteSize: r.size };
  },
};
