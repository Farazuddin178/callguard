export function isAndroidBrowser(userAgent: string): boolean {
  return /\bAndroid\b/i.test(userAgent)
}

export class SilentMic {
  private zeroSamples = 0
  private reported = false

  constructor(private readonly minimumSamples: number) {}

  push(samples: Float32Array): boolean {
    if (this.reported) return false
    for (const sample of samples) {
      this.zeroSamples = sample === 0 ? this.zeroSamples + 1 : 0
      if (this.zeroSamples >= this.minimumSamples) {
        this.reported = true
        return true
      }
    }
    return false
  }
}
