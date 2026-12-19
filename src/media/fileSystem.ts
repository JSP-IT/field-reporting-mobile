/**
 * The file operations the app needs. The app implements them with react-native-file-access; the tests with Node.js's
 * file system in a temporary folder. Paths are plain absolute paths, never URIs.
 */
export interface FileSystemPort {
  /** Persistent private folder of the app (Android: files dir; iOS: Documents, not shared with the Files app). */
  readonly documentDir: string;
  /** Temporary private folder; the system may clear it when storage runs low. */
  readonly cacheDir: string;
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<void>;
  /** Names (not paths) of the entries in a folder. */
  ls(path: string): Promise<string[]>;
  size(path: string): Promise<number>;
  mv(from: string, to: string): Promise<void>;
  cp(from: string, to: string): Promise<void>;
  unlink(path: string): Promise<void>;
  readBase64(path: string): Promise<string>;
  writeBase64(path: string, data: string): Promise<void>;
  appendBase64(path: string, data: string): Promise<void>;
  writeText(path: string, text: string): Promise<void>;
  /** Lower-case hex SHA-256 of a file. */
  sha256(path: string): Promise<string>;
}

export function join(...parts: string[]): string {
  return parts
    .map((p, i) => (i === 0 ? p.replace(/\/+$/, '') : p.replace(/^\/+|\/+$/g, '')))
    .filter(Boolean)
    .join('/');
}

/** Removes a file:// prefix and URL escapes from a path given by a native library. */
export function pathFromUri(uri: string): string {
  if (!uri.startsWith('file://')) {
    return uri;
  }
  try {
    return decodeURIComponent(uri.slice('file://'.length));
  } catch {
    return uri.slice('file://'.length);
  }
}
