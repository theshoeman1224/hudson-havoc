import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    'dist',
    'android',
    'ios',
    'node_modules',
    'test-results',
    'playwright-report',
    'benchmark-results',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      eqeqeq: 'error',
      // Babylon declares StandardMaterial through a mixin type the rule cannot trace to Material.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['tools/**/*.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        console: 'readonly',
        document: 'readonly',
        fetch: 'readonly',
        navigator: 'readonly',
        performance: 'readonly',
        process: 'readonly',
      },
    },
  },
  {
    // The Babylon barrel files defeat tree shaking; deep imports keep the bundle small.
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: '@babylonjs/core', message: 'Import from the specific module path.' }] },
      ],
    },
  },
  {
    // Simulation and rules code stays engine-agnostic (see ARCHITECTURE.md section 2).
    files: [
      'src/core/**/*.ts',
      'src/config/**/*.ts',
      'src/physics/physicsWorld.ts',
      'src/scoring/**/*.ts',
      'src/easter-eggs/**/*.ts',
      'src/geography/**/*.ts',
      'src/scooter/**/*.ts',
      'src/people/**/*.ts',
      'src/pickups/**/*.ts',
      'src/traffic/**/*.ts',
      'src/world/**/*.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@babylonjs/*'], message: 'Keep this module engine-agnostic.' }] },
      ],
    },
  },
);
