import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('./src/detect/android-semantic/', import.meta.url)),
  base: './',
  publicDir: false,
  environments: { client: { keepProcessEnv: true } },
  resolve: { preserveSymlinks: true },
  esbuild: false,
  plugins: [{
    name: 'callguard-semantic-typescript',
    transform(code, id) {
      if (!id.endsWith('.ts')) return
      return ts.transpileModule(code, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      }).outputText
    },
  }],
  build: {
    outDir: fileURLToPath(new URL('./android/app/build/semantic-web/semantic-runtime/', import.meta.url)),
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    target: 'esnext',
    minify: false,
  },
})
