import expoConfig from 'eslint-config-expo/flat.js';

export default [
  { ignores: ['.expo/**', 'dist/**', 'android/**', 'ios/**'] },
  ...expoConfig,
];
