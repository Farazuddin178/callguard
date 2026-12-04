import { ClipboardText, ShieldCheck, ShieldWarning, WarningCircle, X } from '@phosphor-icons/react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { predictScamProbability } from '../detect/model'
import { scoreTranscript, type RiskResult } from '../detect/score'
import { getModelCategoryExplanation, getRuleExplanation, type Copy } from '../i18n'
import type { SpeechLanguage } from '../speech/types'
import { HighlightedWords } from './check-result'
import { RiskDial } from './guard-ui'
import { Button } from './ui/button'
import { useSemanticPrediction } from './use-semantic-prediction'

const maxTextLength = 5000
const verdictIcons = { safe: ShieldCheck, careful: WarningCircle, 'scam-likely': ShieldWarning }

function TryItResult({ copy, language, text, risk }: {
  copy: Copy; language: SpeechLanguage; text: string; risk: RiskResult
}) {
  const id = useId()
  const Icon = verdictIcons[risk.level]
  const noReasons = !risk.rules.length && !risk.modelCategories?.length && !risk.noticeReducedRisk
  const format = new Intl.NumberFormat(language)
  const score = `${format.format(risk.score)}/${format.format(100)}`
  return (
    <>
      <div className="try-verdict risk-card" data-level={risk.level}>
        <div className="try-verdict-copy">
          <div className="try-verdict-heading" role="status" aria-atomic="true">
            <Icon aria-hidden="true" />
            <h3 className="check-verdict">{noReasons ? copy.noWarningSigns : copy[risk.level]}</h3>
            <strong className="try-score"><span className="sr-only">{copy.risk} </span>{score}</strong>
          </div>
          {noReasons && <p>{copy.safeHint}</p>}
        </div>
        <RiskDial score={risk.score} />
      </div>
      {!noReasons && <section className="reasons" aria-labelledby={`${id}-reasons`}>
        <h3 id={`${id}-reasons`}>{risk.rules.length || risk.noticeReducedRisk ? copy.reasons : copy.modelReasons}</h3>
        <ul role="list">{risk.rules.map(rule => <li id={`${id}-${rule.id}`} tabIndex={-1} key={rule.id}>
          <WarningCircle aria-hidden="true" />{getRuleExplanation(rule.id, language)}
        </li>)}{risk.noticeReducedRisk && <li><ShieldCheck aria-hidden="true" />{copy.noticeReducedRisk}</li>}{(!risk.rules.length || risk.modelEscalated) && risk.modelCategories?.map(category => <li key={category}>
          <WarningCircle aria-hidden="true" />{getModelCategoryExplanation(category, language)}
        </li>)}</ul>
      </section>}
      {risk.rules.some(rule => rule.spans?.length) && <section className="check-words" aria-labelledby={`${id}-words`}>
        <h3 id={`${id}-words`}>{copy.heard}</h3>
        <HighlightedWords text={text} risk={risk} id={id} />
      </section>}
    </>
  )
}

export function TryIt({ copy, language }: { copy: Copy; language: SpeechLanguage }) {
  const [text, setText] = useState('')
  const [pasteFallback, setPasteFallback] = useState(false)
  const [scrollRequest, setScrollRequest] = useState(0)
  const input = useRef<HTMLTextAreaElement>(null)
  const result = useRef<HTMLDivElement>(null)
  const editCount = useRef(0)
  const c = copy.tryIt
  const prediction = useSemanticPrediction(text)
  const risk = text.trim() ? scoreTranscript(text, prediction ?? predictScamProbability(text), true) : undefined

  useLayoutEffect(() => {
    if (!scrollRequest || !matchMedia('(max-width: 36rem)').matches) return
    result.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [scrollRequest])

  function changeText(value: string, showResult = false) {
    editCount.current++
    setPasteFallback(false)
    setText(value.slice(0, maxTextLength))
    if (showResult && value.trim()) setScrollRequest(count => count + 1)
  }

  async function paste() {
    const current = ++editCount.current
    try {
      const value = await navigator.clipboard?.readText()
      if (editCount.current !== current) return
      if (value?.trim()) {
        changeText(value, true)
        return
      }
    } catch {
      if (editCount.current !== current) return
    }
    setPasteFallback(true)
    input.current?.focus()
  }

  return (
    <section className="text-checker surface" aria-labelledby="try-title">
      <h2 id="try-title" data-read tabIndex={-1}>{c.title}</h2>
      <div className="try-examples" role="group" aria-labelledby="try-examples-label">
        <p id="try-examples-label" data-read>{c.examples}</p>
        <div className="example-chips">{c.chips.map(([title, words]) =>
          <Button key={title} variant="outline" aria-pressed={text === words} onClick={() => changeText(words ?? '', true)}>{title}</Button>
        )}</div>
      </div>
      <div className="try-input">
        <div className="try-input-tools">
          <label htmlFor="caller-words" data-read>{c.prompt}</label>
          <div className="try-buttons">
            <Button onClick={paste}><ClipboardText aria-hidden="true" />{c.paste}</Button>
            <Button variant="outline" disabled={!text} onClick={() => {
              changeText('')
              input.current?.focus()
            }}><X aria-hidden="true" />{c.clear}</Button>
          </div>
        </div>
        <div className="try-editor" data-value={text}>
          <textarea ref={input} id="caller-words" value={text} maxLength={maxTextLength} rows={4}
            spellCheck={false} autoComplete="off" autoCorrect="off" onChange={event => changeText(event.target.value,
              event.nativeEvent instanceof InputEvent && event.nativeEvent.inputType === 'insertFromPaste')}
            aria-describedby={pasteFallback ? 'try-paste-help' : undefined} />
        </div>
        {pasteFallback && <p id="try-paste-help" role="status">{c.pasteHint}</p>}
      </div>
      {risk ? <div className="try-results" ref={result}>
        <TryItResult copy={copy} language={language} text={text} risk={risk} />
      </div> : <p className="checker-idle" data-read>{c.empty}</p>}
    </section>
  )
}
