/**
 * Done criterion 4, shared body: after round 3, accuse a general and see the
 * correct end screen with the explanation, nothing cut off at the edges.
 */
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {EXPLANATION_LINE, General, PLAY_AGAIN_LABEL, TRAITOR} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {aabbCorners, accuseName, Hand, WarTableDriver} from "./WarTableDriver"
import {visualsUnder} from "./WarTableLens"

export async function accuse(script: BaseScriptComponent, checks: Checks, who: General, hand: Hand): Promise<void> {
  const driver = new WarTableDriver(script, checks)
  await driver.begin()
  const lens = driver.lens

  const inView = (name: string) => {
    const element = lens.snapshot().elements.filter((e) => e.id === name)[0]
    let points: vec3[] = element ? element.worldCorners : []
    for (const visual of visualsUnder(lens.object(name)!)) points = points.concat(aabbCorners(visual))
    let max = 0
    for (const point of points) {
      const p = driver.project(point)
      max = Math.max(max, p.depth > 0 ? Math.max(Math.abs(p.x), Math.abs(p.y)) : 99)
    }
    checks.note(`${name} largest edge value ${max.toFixed(3)} (1 = view edge)`)
    checks.that(points.length > 0 && max <= 1.003, `${name} is not cut off (edge value ${max.toFixed(3)})`)
  }

  await driver.playRounds(["meera", "rao", "meera"], ["right", "right", "right"])
  for (let i = 0; i < 5; i++) await nextFrame()
  for (const name of ["narrationPanel", "accuseRaoButton", "accuseMeeraButton"]) inView(name)
  checks.equal(lens.liveText("accuseRaoButton"), "Rao", "left accusation label")
  checks.equal(lens.liveText("accuseMeeraButton"), "Meera", "right accusation label")
  // Untimed: the question is still there after a pause.
  await sleep(5000)
  checks.equal(lens.snapshot().phase, "accusation", "the accusation waits for a pinch")

  await driver.choose(accuseName(who), hand)
  await driver.waitPhase("end", 3, 5000)
  const win = who === TRAITOR
  checks.equal(lens.snapshot().won, win, `accusing ${who} gives won=${win}`)
  const text = lens.liveText("endDialog")
  checks.note(`end screen text: ${text}`)
  const lower = text.toLowerCase()
  checks.that(
    lower.indexOf(win ? "win" : "lose") >= 0 && lower.indexOf(win ? "lose" : "win") < 0,
    `end screen reads as a ${win ? "win" : "loss"}: ${text}`
  )
  checks.that(text.indexOf(EXPLANATION_LINE) >= 0, `end screen shows "${EXPLANATION_LINE}"`)
  checks.equal(lens.liveText("playAgainButton"), PLAY_AGAIN_LABEL, "Play again label")
  for (const name of ["endDialog", "playAgainButton"]) inView(name)
  await sleep(4000)
  checks.equal(lens.snapshot().phase, "end", "the end screen stays until Play again")
  driver.stop()
}
