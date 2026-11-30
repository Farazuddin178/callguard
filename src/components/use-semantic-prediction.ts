import { useEffect, useMemo, useRef, useState } from 'react'
import type { SemanticPrediction } from '../detect/score'
import { WebSemanticScorer } from '../detect/web-semantic-scorer'

export function useSemanticPrediction(text: string, preferRecent = false) {
  const id = useMemo(() => text.trim() ? Symbol() : undefined, [text])
  const active = !!id
  const scorer = useRef<WebSemanticScorer>(null)
  const [result, setResult] = useState<{ id: symbol; prediction: SemanticPrediction }>()

  useEffect(() => {
    if (!active) return
    const worker = new WebSemanticScorer(undefined, preferRecent)
    scorer.current = worker
    function dispose() { worker.dispose() }
    window.addEventListener('pagehide', dispose, { once: true })
    return () => {
      window.removeEventListener('pagehide', dispose)
      dispose()
      scorer.current = null
    }
  }, [active, preferRecent])

  useEffect(() => {
    if (!id) return
    let current = true
    scorer.current?.score(text, prediction => { if (current) setResult({ id, prediction }) })
    return () => { current = false }
  }, [id, text, preferRecent])

  return result?.id === id ? result?.prediction : undefined
}
