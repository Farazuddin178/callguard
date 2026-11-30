export function recentSemanticText(text: string, tokenCount: (text: string) => number, maxTokens: number): string {
  let count = tokenCount(text)
  while (text && count > maxTokens) {
    const characters = Array.from(text)
    const cut = Math.max(1, Math.ceil(characters.length * (1 - maxTokens / count)))
    // Where possible, begin at the next word after dropping the older context.
    text = characters.slice(cut).join('').replace(/^\S+\s+/, '')
    count = tokenCount(text)
  }
  return text
}

export function semanticCallText(segments: readonly string[], count: number): string {
  return segments.slice(-count).map(segment => segment.trim()).filter(Boolean).join('\n')
}
