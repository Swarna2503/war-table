/**
 * Done criterion 3: pinching either banner once locks the choice, moves the
 * soldiers, updates the counter and starts the next round automatically (after
 * round 3, the accusation). Counter, figures, result line and automatic advance
 * are checked in WarTableDriver.playRounds.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {General, SECONDS, SECONDS_TOLERANCE} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {bannerName, WarTableDriver} from "./WarTableDriver"
import {ALLY_NAMES} from "./WarTableLens"

@component
export class WarTableC3_PinchLocksAndAdvances extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C3")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens
      // Both banners, both hands, good and bad orders: 12 -> 12 -> 9 -> 6.
      const orders: General[] = ["meera", "meera", "rao"]
      let positions: vec3[] = []
      let secondPinchLanded = 0

      const soldiers = await driver.playRounds(
        orders,
        ["right", "left", "right"],
        async () => {
          positions = ALLY_NAMES.map((name) => lens.soldier(name).localPosition)
        },
        async (round) => {
          const chosen = orders[round - 1]
          const other: General = chosen === "rao" ? "meera" : "rao"
          checks.equal(lens.snapshot().phase, "movement", `round ${round}: the order starts the movement`)
          checks.that(lens.isShown(bannerName(chosen)), `round ${round}: chosen banner stays`)
          checks.that(!lens.isShown(bannerName(other)), `round ${round}: other banner disappears`)

          // A second pinch (chosen banner in rounds 1 and 3, hidden one in round 2) changes nothing.
          const target = round === 2 ? other : chosen
          const landed = await driver.pinch(bannerName(target), "right")
          checks.note(`round ${round}: second pinch on ${bannerName(target)} fired the target's trigger events: ${landed}`)
          if (target === chosen && landed) secondPinchLanded++
          if (target !== chosen) checks.that(!landed, `round ${round}: the hidden banner cannot be pinched`)
          // The attempt may outlast the movement and result; the choice must still be the first one.
          checks.equal(
            lens.snapshot().lastChoice,
            chosen,
            `round ${round}: second pinch on ${bannerName(target)} keeps the choice`
          )
        },
        (round) => {
          // At the result, living soldiers stand somewhere else than before the order.
          let moved = 0
          let largest = 0
          ALLY_NAMES.forEach((name, i) => {
            const s = lens.soldier(name)
            const distance = s.localPosition.distance(positions[i])
            if (s.enabled && distance > 0.2) moved++
            if (s.enabled) largest = Math.max(largest, distance)
          })
          checks.note(`round ${round}: ${moved} soldier figures displaced, largest ${largest.toFixed(2)} cm`)
          checks.that(moved > 0, `round ${round}: soldiers move after the order`)
        }
      )
      checks.that(secondPinchLanded > 0, "at least one second pinch actually landed on a locked banner")
      // A second pinch must not restart, shorten or repeat anything: one movement at its
      // normal length and one result per round.
      for (let round = 1; round <= 3; round++) {
        for (const phase of ["movement", "result"] as ("movement" | "result")[]) {
          const records = driver.timeline.filter((r) => r.round === round && r.phase === phase)
          checks.equal(records.length, 1, `round ${round} has exactly one ${phase}`)
          if (phase === "movement" && records.length === 1 && records[0].end > 0) {
            const lasted = records[0].end - records[0].start
            checks.within(lasted, SECONDS.movement, SECONDS_TOLERANCE, `round ${round} movement duration`)
          }
        }
      }
      checks.equal(
        driver.timeline.filter((r) => r.phase === "investigation").map((r) => r.round),
        [1, 2, 3],
        "each round is investigated once, in order"
      )
      checks.equal(soldiers, 6, "expected soldiers for this order pattern")
      checks.equal(lens.snapshot().phase, "accusation", "after round 3 the accusation starts by itself")
      driver.stop()
    })
  }
}
