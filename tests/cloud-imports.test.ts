import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { expect, it } from 'vitest'

it('uses emitted JavaScript specifiers throughout the cloud proxy import graph', () => {
  const visited = new Set<string>()

  function walk(file: string) {
    if (visited.has(file)) return
    visited.add(file)

    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
    for (const statement of source.statements) {
      const specifier = ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
        ? statement.moduleSpecifier
        : undefined
      if (!specifier || !ts.isStringLiteral(specifier) || !/^\.\.?\//.test(specifier.text)) continue

      const edge = `${file} -> ${specifier.text}`
      expect(specifier.text, edge).toMatch(/\.js$/)
      const target = resolve(dirname(file), specifier.text.replace(/\.js$/, '.ts'))
      expect(statSync(target, { throwIfNoEntry: false })?.isFile(), edge).toBe(true)
      walk(target)
    }
  }

  walk(fileURLToPath(new URL('../api/ask-ai.ts', import.meta.url)))
})
