import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import ts from 'typescript'
import { defineConfig } from 'vite'

const compileRegExp: (pattern: string, flags: string, options: { unicodePropertyEscapes: 'transform' }) => string =
  createRequire(import.meta.url)('regexpu-core')

const lowerUnicodeProperties: ts.TransformerFactory<ts.SourceFile> = context => source => {
  const visit: ts.Visitor = node => {
    if (ts.isRegularExpressionLiteral(node) && /\\[pP]\{/.test(node.text)) {
      const end = node.text.lastIndexOf('/')
      const flags = node.text.slice(end + 1)
      const pattern = compileRegExp(node.text.slice(1, end), flags, { unicodePropertyEscapes: 'transform' })
      return context.factory.createRegularExpressionLiteral(`/${pattern}/${flags}`)
    }
    return ts.visitEachChild(node, visit, context)
  }
  return ts.visitEachChild(source, visit, context)
}

export default defineConfig({
  publicDir: false,
  esbuild: false,
  resolve: { preserveSymlinks: true },
  plugins: [{
    name: 'callguard-android-explanations',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/src\/i18n\/(en|hi)\.json$/.test(id)) return
      // Native UI copy comes from XML. Keep the scorer explanations in the JS isolate.
      const { ruleExplanations, modelCategoryExplanations, ui } = JSON.parse(code)
      return JSON.stringify({ ruleExplanations, modelCategoryExplanations, ui: { callWindow: ui.callWindow } })
    },
  }, {
    name: 'callguard-android-typescript',
    transform(code, id) {
      if (!id.endsWith('.ts')) return
      return ts.transpileModule(code, {
        compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.ESNext },
        transformers: { before: [lowerUnicodeProperties] },
      }).outputText
    },
  }],
  build: {
    lib: {
      entry: fileURLToPath(new URL('./src/detect/android.ts', import.meta.url)),
      name: 'CallGuardDetect',
      formats: ['iife'],
      fileName: () => 'detect.js',
    },
    target: 'es2017',
    minify: false,
    write: false,
  },
})
