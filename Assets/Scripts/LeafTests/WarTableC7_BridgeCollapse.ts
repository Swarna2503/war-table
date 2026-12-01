/**
 * Round 2: a bad order sends three soldiers onto the bridge, which collapses into
 * the river and takes them down; a good order leaves it standing. No enemies
 * appear either way, and the next game starts with the bridge up again.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {nextFrame} from "Leaf.lspkg/Utils/common/Utils"
import {General} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {accuseName, WarTableDriver} from "./WarTableDriver"
import {ALLY_NAMES} from "./WarTableLens"

/** After a good round 1 every soldier is standing, so these are next to fall. */
const VICTIMS = ["soldierL1", "soldierR1", "soldierL2"]

@component
export class WarTableC7_BridgeCollapse extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C7")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens

      /** Board-local height of the deck at each broken end. */
      const deckEnds = () =>
        [
          ["r2_spanLeft", -2.4],
          ["r2_spanRight", 2.4]
        ].map(([name, x]) => {
          const world = lens
            .object(name as string)!
            .getTransform()
            .getWorldTransform()
            .multiplyPoint(new vec3(x as number, 3.6, -11))
          return lens.main.worldToLocal(world).y
        })
      const checkStanding = (label: string) =>
        deckEnds().forEach((y, i) => checks.within(y, 3.6, 0.05, `${label}: deck end ${i} is up`))

      const playGame = async (secondOrder: General, bad: boolean) => {
        const label = bad ? "bad order" : "good order"
        const onDeck: {[name: string]: boolean} = {}
        const rodeDown: {[name: string]: boolean} = {}
        let lowest = [99, 99]
        let enemiesSeen = 0
        // Watching starts before the pinch: the simulated pinch can return after
        // the movement has already finished.
        let watched: Promise<void> = Promise.resolve()
        const watchMovement = async () => {
          while (lens.snapshot().phase === "investigation") await nextFrame()
          while (lens.snapshot().phase === "movement") {
            const ends = deckEnds()
            lowest = lowest.map((y, i) => Math.min(y, ends[i]))
            enemiesSeen = Math.max(enemiesSeen, lens.ambushCount())
            for (const name of VICTIMS) {
              const s = lens.soldier(name)
              const p = s.localPosition
              const overWater = Math.abs(p.x) < 9.5 && Math.abs(p.z + 11) < 0.1
              if (s.enabled && overWater && p.y > 3.4) onDeck[name] = true
              if (onDeck[name] && overWater && p.y < 2 && ends.some((y) => y < 2)) rodeDown[name] = true
            }
            for (const name of ALLY_NAMES.filter((n) => VICTIMS.indexOf(n) < 0)) {
              const p = lens.soldier(name).localPosition
              checks.that(Math.abs(p.z + 11) > 3 || p.y < 1, `${label}: ${name} stays off the bridge`)
            }
            await nextFrame()
          }
        }
        await driver.playRounds(
          ["meera", secondOrder, "meera"],
          ["right", "right", "right"],
          async (round) => {
            if (round !== 2) return
            checkStanding(`${label} investigation`)
            watched = watchMovement()
          },
          async (round) => {
            if (round === 2) await watched
          },
          (round) => {
            if (round !== 2) return
            checks.equal(lens.ambushCount(), 0, `${label}: no enemies in the round 2 result`)
            const ends = deckEnds()
            checks.note(`${label}: deck ends at the result ${ends.map((y) => y.toFixed(2)).join(" / ")} cm`)
            if (bad) {
              ends.forEach((y, i) => checks.that(y < 0.5, `${label}: deck end ${i} stays in the river (${y.toFixed(2)})`))
              for (const name of VICTIMS) checks.that(!lens.soldier(name).enabled, `${label}: ${name} is gone`)
            } else {
              checkStanding(`${label} result`)
            }
          }
        )
        checks.equal(enemiesSeen, 0, `${label}: no enemies at any point in the round 2 movement`)
        for (const name of VICTIMS) {
          checks.equal(!!onDeck[name], bad, `${label}: ${name} walks onto the bridge`)
          checks.equal(!!rodeDown[name], bad, `${label}: ${name} falls with the bridge`)
        }
        checks.note(`${label}: lowest deck ends during movement ${lowest.map((y) => y.toFixed(2)).join(" / ")} cm`)
        checks.equal(lens.snapshot().soldierCount, bad ? 9 : 12, `${label}: soldiers at the accusation`)
        await driver.choose(accuseName("rao"), "right")
        await driver.passVerdict("rao", "right")
        await driver.throughRecap("right")
      }

      await playGame("meera", true)
      await driver.choose("playAgainButton", "right")
      await driver.waitPhase("opening", 0, 5000)
      await playGame("rao", false)
      driver.stop()
    })
  }
}
