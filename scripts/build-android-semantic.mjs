import { build } from 'vite'
import config from '../vite.android-semantic.config.ts'

await build({ ...config, configFile: false })
