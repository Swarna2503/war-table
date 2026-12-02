/**
 * Done criterion 4, shared body: after round 3, accuse a general and see the
 * correct end screen with the explanation, nothing cut off at the edges.
 */
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {finalText, General, PLAY_AGAIN_LABEL, POINTS, TRAITOR} from "./WarTableBrief"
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

  await driver.playRounds(["meera", "rao", "meera"], ["right", "right", "right"], async (round) => {
    // Round 2's bonus: the saboteur under the bridge, seen from 30 cm to the side.
    if (round === 2) checks.that(await driver.markSaboteur("left"), "the saboteur can be pinched from 30 cm to the left")
  })
  for (let i = 0; i < 5; i++) await nextFrame()
  for (const name of ["narrationPanel", "accuseRaoButton", "accuseMeeraButton"]) inView(name)
  checks.equal(lens.liveText("accuseRaoButton"), "Rao", "left accusation label")
  checks.equal(lens.liveText("accuseMeeraButton"), "Meera", "right accusation label")
  // Untimed: the question is still there after a pause.
  await sleep(5000)
  checks.equal(lens.snapshot().phase, "accusation", "the accusation waits for a pinch")

  await driver.choose(accuseName(who), hand)
  await driver.passVerdict(who, hand)
  const win = who === TRAITOR
  checks.equal(lens.snapshot().won, win, `accusing ${who} gives won=${win}`)
  const text = lens.liveText("endDialog")
  checks.note(`end screen text: ${text}`)
  const lower = text.toLowerCase()
  checks.that(
    lower.indexOf(win ? "win" : "lose") >= 0 && lower.indexOf(win ? "lose" : "win") < 0,
    `end screen reads as a ${win ? "win" : "loss"}: ${text}`
  )
  const score = 3 * POINTS.safeOrder + 3 * POINTS.evidence + POINTS.saboteur + (win ? POINTS.accusation : 0)
  checks.equal(text.split("|").length >= 3, true, "end screen has a title and the score lines")
  checks.equal(lens.snapshot().score, score, "final score")
  checks.equal(lens.liveText("endDialog").split("|").slice(1).join("|"), finalText(score), "score and rank text")
  inView("endDialog")
  inView("resultNextButton")
  await sleep(4000)
  checks.equal(lens.snapshot().phase, "end", "the score screen stays until Next")
  await driver.throughRecap(hand)
  checks.equal(lens.liveText("playAgainButton"), PLAY_AGAIN_LABEL, "Play again label")
  for (const name of ["endDialog", "playAgainButton"]) inView(name)
  await sleep(2000)
  checks.equal(lens.snapshot().phase, "final", "the last screen stays until Play again")
  driver.stop()
}
