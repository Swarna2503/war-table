/**
 * Done criterion 5: play start to finish three times in a row using "Play again",
 * choosing differently, with no stuck states or wrong soldier counts. Script
 * errors are checked in the Lens Studio log after the run.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {finalText, General, POINTS, START_SOLDIERS, TRAITOR} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {accuseName, WarTableDriver} from "./WarTableDriver"
import {ALLY_NAMES} from "./WarTableLens"

interface Game {
  orders: General[]
  accused: General
  soldiers: number
}

const GAMES: Game[] = [
  {orders: ["meera", "rao", "meera"], accused: "rao", soldiers: 12},
  {orders: ["rao", "rao", "rao"], accused: "meera", soldiers: 6},
  {orders: ["rao", "meera", "rao"], accused: "rao", soldiers: 3}
]

@component
export class WarTableC5_ThreePlaythroughs extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C5")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens

      for (let i = 0; i < GAMES.length; i++) {
        const game = GAMES[i]
        const label = `game ${i + 1}`
        await driver.waitPhase("opening", 0, 8000)
        for (let f = 0; f < 5; f++) await nextFrame()
        const start = lens.snapshot()
        checks.equal(start.soldierCount, START_SOLDIERS, `${label} starts with 12 soldiers`)
        checks.equal(start.lastChoice, null, `${label} starts with no choice`)
        checks.equal(start.won, null, `${label} starts with no result`)
        checks.equal([start.score, start.evidence], [0, 0], `${label} starts with score 0 and no evidence`)
        checks.equal(lens.ambushCount(), 0, `${label} starts with no enemies`)
        const standing = ALLY_NAMES.map((n) => lens.soldier(n)).filter(
          (s) => s.enabled && s.upY > 0.95 && s.alpha > 0.95
        )
        checks.equal(standing.length, START_SOLDIERS, `${label} starts with 12 figures standing`)

        const soldiers = await driver.playRounds(game.orders, ["right", "right", "right"])
        checks.equal(soldiers, game.soldiers, `${label} expected total`)
        checks.equal(lens.snapshot().soldierCount, game.soldiers, `${label} soldiers at the accusation`)
        checks.equal(lens.visibleFigures().length, game.soldiers, `${label} figures at the accusation`)

        await driver.choose(accuseName(game.accused), "right")
        await driver.waitPhase("end", 3, 5000)
        checks.equal(lens.snapshot().won, game.accused === "rao", `${label} win or loss`)
        const safe = game.orders.filter((o, r) => o === (["meera", "rao", "meera"] as General[])[r]).length
        const score = safe * POINTS.safeOrder + 3 * POINTS.evidence + (game.accused === TRAITOR ? POINTS.accusation : 0)
        checks.equal(lens.snapshot().score, score, `${label} final score`)
        checks.equal(lens.liveText("endDialog").split("|").slice(1).join("|"), finalText(score), `${label} score and rank text`)
        await driver.throughRecap("right")
        checks.note(`${label} finished: orders=${game.orders.join("/")} accused=${game.accused} soldiers=${game.soldiers}`)
        if (i < GAMES.length - 1) await driver.choose("playAgainButton", "right")
      }

      await driver.choose("playAgainButton", "right")
      await driver.waitPhase("opening", 0, 5000)
      await sleep(6000)
      checks.equal(lens.snapshot().phase, "opening", "after the third Play again the start screen waits")
      await driver.choose("beginButton", "right")
      await driver.waitPhase("claim1", 1, 5000)
      driver.stop()
    })
  }
}
