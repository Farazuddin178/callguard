import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'
import { speechLanguages } from '../src/speech/types.ts'
import config from '../vite.android.config.ts'
import { androidStrings } from './android-strings.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
export async function buildAndroidAssets(check = false) {
  const result = await build({ ...config, root, configFile: false })
  const builds = Array.isArray(result) ? result : [result]
  const outputFiles = builds[0]?.output
  const bundle = outputFiles?.[0]
  if (builds.length !== 1 || outputFiles?.length !== 1 || bundle?.type !== 'chunk' ||
      bundle.imports.length || bundle.dynamicImports.length) {
    throw new Error('Expected one self-contained Android JS bundle')
  }

  async function output(path, contents) {
    const destination = join(root, 'android/app/src/main', path)
    if (check) {
      const saved = await readFile(destination, 'utf8')
      if (saved.replaceAll('\r\n', '\n') !== contents) throw new Error(path + ' is stale. Run npm run build:android-detect.')
      return
    }
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, contents)
  }

  await output('assets/detect.js', bundle.code)
  let expected
  for (const language of speechLanguages) {
    const copy = JSON.parse(await readFile(join(root, 'src/i18n', language + '.json'), 'utf8'))
    const keys = Object.keys(copy.ui.nativeAndroid).sort().join(',')
    expected ??= keys
    if (keys !== expected) throw new Error('Mismatched Android strings in ' + language)
    await output('res/values' + (language === 'en' ? '' : '-' + language) + '/strings.xml', androidStrings(copy))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildAndroidAssets(process.argv.includes('--check'))
}
