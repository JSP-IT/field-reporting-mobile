import { Dirs, FileSystem } from 'react-native-file-access';
import type { FileSystemPort } from './fileSystem';

export const fileAccess: FileSystemPort = {
  documentDir: Dirs.DocumentDir,
  cacheDir: Dirs.CacheDir,
  exists: path => FileSystem.exists(path),
  mkdir: async path => {
    if (!(await FileSystem.exists(path))) {
      await FileSystem.mkdir(path);
    }
  },
  ls: path => FileSystem.ls(path),
  size: async path => (await FileSystem.stat(path)).size,
  mv: (from, to) => FileSystem.mv(from, to),
  cp: (from, to) => FileSystem.cp(from, to),
  unlink: path => FileSystem.unlink(path),
  readBase64: path => FileSystem.readFile(path, 'base64'),
  writeBase64: (path, data) => FileSystem.writeFile(path, data, 'base64'),
  appendBase64: (path, data) => FileSystem.appendFile(path, data, 'base64'),
  writeText: (path, text) => FileSystem.writeFile(path, text, 'utf8'),
  sha256: async path => (await FileSystem.hash(path, 'SHA-256')).toLowerCase(),
};
