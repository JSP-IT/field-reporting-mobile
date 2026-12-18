/** Re-encoding of photos. The app implements this with @bam.tech/react-native-image-resizer. */
export interface ProcessedImage {
  path: string;
  width: number;
  height: number;
  byteSize: number;
}

export interface ImageProcessor {
  /**
   * Writes a JPEG copy of `sourceUri` into `outputDir`, scaled down so that neither edge exceeds `maxEdge`, rotated
   * upright, and without any metadata (no EXIF, so no GPS position, camera serial number or original time).
   */
  toStrippedJpeg(sourceUri: string, outputDir: string, maxEdge: number, quality: number): Promise<ProcessedImage>;
}
