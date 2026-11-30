/**
 * WarTableChecks
 * Soft assertions: every failed check is recorded and logged, and the scenario
 * throws all of them together at the end (or alongside a fatal error).
 */
import {expect} from "Leaf.lspkg/Utils/common/Expect"

export class Checks {
  private failures: string[] = []
  private passed: number = 0

  constructor(private readonly scenario: string) {}

  /** Records `message` as a failure unless `condition` holds. */
  that(condition: boolean, message: string): boolean {
    try {
      expect(condition, message).toBe(true)
      this.passed++
      return true
    } catch (error) {
      this.add(message)
      return false
    }
  }

  equal(actual: unknown, expected: unknown, message: string): boolean {
    const a = JSON.stringify(actual)
    const e = JSON.stringify(expected)
    return this.that(a === e, `${message}: expected ${e}, got ${a}`)
  }

  within(actual: number, target: number, tolerance: number, message: string): boolean {
    return this.that(
      Math.abs(actual - target) <= tolerance,
      `${message}: expected ${target} +- ${tolerance}, got ${actual.toFixed(3)}`
    )
  }

  note(message: string): void {
    print(`[WT-NOTE] ${this.scenario}: ${message}`)
  }

  private add(message: string): void {
    // Identical failures (for example one per frame) are reported once.
    if (this.failures.indexOf(message) >= 0) return
    this.failures.push(message)
    print(`[WT-FAIL] ${this.scenario}: ${message}`)
  }

  /** Runs the scenario body, then throws if anything failed. */
  async run(body: () => Promise<void>): Promise<void> {
    let fatal: Error | null = null
    try {
      await body()
    } catch (error) {
      fatal = error instanceof Error ? error : new Error(String(error))
      print(`[WT-FATAL] ${this.scenario}: ${fatal.message}`)
    }
    print(`[WT-CHECKS] ${this.scenario}: ${this.passed} passed, ${this.failures.length} failed, fatal=${fatal !== null}`)
    if (fatal || this.failures.length > 0) {
      const parts = this.failures.slice()
      if (fatal) parts.unshift("FATAL: " + fatal.message)
      throw new Error(`${parts.length} failure(s): ${parts.join(" || ")}`)
    }
  }
}
