const shared = {
  brand: 'brand', guard: 'guard', stop: 'stop', preparing: 'preparing', careful: 'careful',
  scam_likely: 'scam-likely', hang_up: 'hangUp', warning: 'warning', reasons: 'reasons', model_reasons: 'modelReasons',
  family_alert: 'familySetting', family_help: 'familyHelp', call_1930: 'helpline', hung_up: 'hungUp',
  settings: 'settings', silence: 'silence', close: 'close', language: 'language',
} as const

type AndroidCopy = { ui: Record<(typeof shared)[keyof typeof shared], string> & {
  nativeAndroid: Record<string, string>
} }

const formatted = new Set([
  'android_model_download', 'android_model_download_both', 'android_model_languages',
  'android_hearing', 'android_models_missing', 'android_live_words', 'android_practice_warning_time',
  'android_platform_status', 'android_semantic_download',
  'android_setup_language', 'android_setup_speech', 'android_setup_working',
  'android_setup_vosk_size', 'android_setup_vosk_progress', 'android_setup_ai_size',
])

function xmlText(value: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Expected a localized string')
  if (/\?{3,}|\uFFFD/u.test(value)) throw new Error('Invalid translation encoding')
  // Android double quotes preserve spaces and apostrophes. Escape XML and Android syntax separately.
  return '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '"'
}

export function androidStrings(copy: AndroidCopy): string {
  const strings = Object.fromEntries(Object.entries(shared).map(([id, key]) => [id, copy.ui[key]]))
  const native = copy.ui.nativeAndroid
  if (!native) throw new Error('Missing native Android translations')
  for (const [id, value] of Object.entries(native)) {
    if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error('Invalid Android resource name: ' + id)
    strings['android_' + id] = value
  }
  const rows = Object.entries(strings).map(([id, value]) => '    <string name="' + id + '"' +
    (formatted.has(id) ? '' : ' formatted="false"') + '>' + xmlText(value) + '</string>')
  return '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated from src/i18n by npm run build:android-detect. -->\n' +
    '<resources>\n' + rows.join('\n') + '\n</resources>\n'
}
