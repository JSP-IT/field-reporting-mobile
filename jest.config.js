module.exports = {
  preset: '@react-native/jest-preset',
  // The tested code is plain TypeScript (domain, database, files, export); it runs in Node.js with its built-in SQLite.
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  setupFiles: ['<rootDir>/tests/setup.ts'],
};
