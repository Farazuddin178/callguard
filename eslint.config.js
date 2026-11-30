import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['dist/', '.npm-cache/', '.venv-training/', '.stage13-work/', 'public/scam-model/', 'coverage/', 'playwright-report/', 'test-results/',
    'android/app/build/', 'android/app/src/main/assets/detect.js']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['tests/**/*.ts', 'scripts/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
)
