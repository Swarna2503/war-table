/**
 * Done criterion 2: each round's clue is hidden or unnoticeable from the starting
 * view and obvious after a 30 cm move to at least one side; round 3's figures must
 * show clearly together from both sides. The fractions come from the lens's own
 * visibility computation over its layout data (self-referential); the enabled
 * pieces and the UI sight lines are read from the live scene.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  OBVIOUS_FRACTION,
  REVEAL_LEFT_EYE,
  REVEAL_RIGHT_EYE,
  ROUNDS,
  START_EYE,
  START_JITTER_CM,
  TOGETHER_FRACTION,
  UNNOTICEABLE_FRACTION
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {aabbCorners, WarTableDriver} from "./WarTableDriver"

/** True when the segment from eye to point passes through the quad. */
function crossesQuad(eye: vec3, point: vec3, quad: vec3[]): boolean {
  const u = quad[1].sub(quad[0])
  const v = quad[3].sub(quad[0])
  const normal = u.cross(v)
  const direction = point.sub(eye)
  const along = normal.dot(direction)
  if (Math.abs(along) < 0.0001) return false
  const t = normal.dot(quad[0].sub(eye)) / along
  if (t <= 0 || t >= 1) return false
  const hit = eye.add(direction.uniformScale(t)).sub(quad[0])
  const a = hit.dot(u) / u.dot(u)
  const b = hit.dot(v) / v.dot(v)
  return a >= 0 && a <= 1 && b >= 0 && b <= 1
}

@component
export class WarTableC2_ClueHiddenAndRevealed extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C2")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens

      await driver.playRounds(["meera", "rao", "meera"], ["right", "right", "right"], async (round) => {
        const parts = ROUNDS[round - 1].clueParts
        const fractions = (eye: vec3) => {
          const result = lens.main.queryClueVisibility(eye)
          checks.equal(
            result.map((r) => r.id).sort(),
            parts.slice().sort(),
            `round ${round} visibility covers exactly the brief's clue pieces`
          )
          return result
        }

        // Hidden from the starting eye and from 27 small head positions around it.
        const worstHidden: {[id: string]: number} = {}
        for (const dx of [-1, 0, 1]) {
          for (const dy of [-1, 0, 1]) {
            for (const dz of [-1, 0, 1]) {
              const eye = START_EYE.add(new vec3(dx, dy, dz).uniformScale(START_JITTER_CM))
              for (const r of fractions(eye)) worstHidden[r.id] = Math.max(worstHidden[r.id] || 0, r.fraction)
            }
          }
        }
        for (const id of parts) {
          checks.that(
            worstHidden[id] !== undefined && worstHidden[id] <= UNNOTICEABLE_FRACTION,
            `${id} is unnoticeable from the starting view +-${START_JITTER_CM} cm (visible fraction ${worstHidden[id]})`
          )
        }

        const eyes: [string, vec3][] = [
          ["right 30 cm", REVEAL_RIGHT_EYE],
          ["left 30 cm", REVEAL_LEFT_EYE]
        ]
        const obviousFrom: string[] = []
        for (const [label, eye] of eyes) {
          const result = fractions(eye)
          for (const r of result) checks.note(`round ${round} ${r.id} from ${label}: ${r.fraction.toFixed(2)}`)
          // The two splintered deck ends are one clue; each side sees one end better.
          const ends = result.filter((r) => r.id.indexOf("r2_brokenEnd") === 0)
          const whole = result.filter((r) => ends.indexOf(r) < 0).map((r) => r.fraction)
          if (ends.length > 0) whole.push(ends.reduce((sum, r) => sum + r.fraction, 0) / ends.length)
          if (whole.length > 0 && whole.every((f) => f >= OBVIOUS_FRACTION)) obviousFrom.push(label)
          if (round === 3) {
            checks.that(
              result.length === 4 && result.every((r) => r.fraction >= TOGETHER_FRACTION),
              `round 3: Rao's man and all three red soldiers show clearly together from ${label}`
            )
          }
        }
        checks.note(`round ${round}: whole clue obvious from: ${obviousFrom.join(" and ") || "neither side"}`)
        checks.that(obviousFrom.length > 0, `round ${round}: the whole clue is obvious from at least one side`)

        // No banner or counter lies between an eye and a clue piece (live scene).
        const uiShown = lens.snapshot().elements.filter((e) => e.visible)
        checks.that(uiShown.length === 3, `round ${round} investigation reports 3 visible UI elements`)
        for (const id of parts) {
          const object = lens.object(id)
          if (!checks.that(object !== null && object.isEnabledInHierarchy, `${id} is on the board in round ${round}`)) {
            continue
          }
          const visual = object!.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
          const points = aabbCorners(visual)
          for (const eyeLocal of [START_EYE, REVEAL_RIGHT_EYE, REVEAL_LEFT_EYE]) {
            const eye = lens.main.localToWorld(eyeLocal)
            for (const element of uiShown) {
              checks.that(
                !points.some((p) => crossesQuad(eye, p, element.worldCorners)),
                `${element.id} does not cover ${id} from eye x=${eyeLocal.x}`
              )
            }
          }
        }
      })
      driver.stop()
    })
  }
}
