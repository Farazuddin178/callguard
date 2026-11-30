export class CloudPolicy {
  private lastSent = -Infinity
  private lastRevision = 0
  private calls = 0
  private careful: number[] = []

  record(at: number, level: string) {
    if (level === 'careful' && this.careful.at(-1) !== at) this.careful.push(at)
    this.careful = this.careful.filter(time => at - time <= 60_000).slice(-2)
  }

  take(now: number, revision: number, level: string, manual: boolean) {
    if (this.calls >= 5 || now - this.lastSent < 30_000 || revision <= this.lastRevision) return false
    if (!manual && (level !== 'careful' || this.careful.filter(at => now - at <= 60_000).length < 2)) return false
    this.calls++
    this.lastSent = now
    this.lastRevision = revision
    return true
  }
}
