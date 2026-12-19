module.exports = {
  root: true,
  extends: '@react-native',
  ignorePatterns: ['coverage/', 'android/', 'ios/', 'src/demo/sampleImages.ts', 'src/legal/thirdPartyLicences.ts'],
  rules: {
    // The ZIP, PDF, JPEG, CRC-32, UUID and colour code works on bits by nature.
    'no-bitwise': 'off',
  },
  overrides: [
    {
      files: ['scripts/**/*.mjs'],
      parser: 'espree',
      parserOptions: { ecmaVersion: 2023, sourceType: 'module' },
      env: { node: true, es2022: true },
    },
  ],
};
