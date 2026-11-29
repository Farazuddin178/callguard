import type { Copy } from '../i18n'
import { Button } from './ui/button'

export const androidRelease = 'https://github.com/Farazuddin178/callguard/releases?q=android-v'
export const tryItRoute = '#/try-it'

export function focusTryIt() {
  const target = document.getElementById('try-title')
  target?.scrollIntoView()
  target?.focus({ preventScroll: true })
}

export function AndroidCallOptions({ copy, muted = false, onTry }: {
  copy: Copy; muted?: boolean; onTry?: () => void
}) {
  const text = copy.androidWeb
  return <div className="android-call-options">
    <p role={muted ? 'alert' : undefined}>{muted ? text.muted : text.limit}</p>
    <p>{text.secondDevice}</p>
    <div className="android-call-actions">
      <Button asChild><a href={androidRelease}>{text.getApp}</a></Button>
      <Button variant="outline" asChild><a href={tryItRoute} onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        onTry?.()
        if (location.hash === tryItRoute) {
          event.preventDefault()
          requestAnimationFrame(focusTryIt)
        }
      }}>{text.afterCall}</a></Button>
    </div>
  </div>
}
