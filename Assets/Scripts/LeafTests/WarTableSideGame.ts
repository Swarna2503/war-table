/**
 * Shared body of the C6 scenarios: one whole game played from one standing place
 * (the start, 30 cm left or 30 cm right). Orders are distance-pinched on the
 * banners, which stay fixed on the table; results, the accusation and the end
 * screen must appear centred in that view about 1 m away, facing the user, stay
 * put for small head turns and follow smoothly once they leave the view.
 */
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {General, ROUNDS, TRAITOR} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {aabbCorners, accuseName, ViewPose, WarTableDriver} from "./WarTableDriver"
import {AMBUSH_NAMES, visualsUnder} from "./WarTableLens"

/** Where each round's red soldiers must appear after a bad order (board-local cm). */
const AMBUSH_PLACES: {name: string; test: (p: vec3) => boolean}[] = [
  {name: "beside the tent", test: (p) => p.z > 12 && Math.abs(p.x) <= 12 && p.y < 0.1},
  {name: "on the bridge deck", test: (p) => Math.abs(p.z + 11) < 0.1 && Math.abs(p.y - 3.6) < 0.1},
  {name: "on the front of the hill", test: (p) => p.z > 13 && Math.abs(p.x) <= 7 && p.y > 0.2}
]

export async function playFrom(
  script: BaseScriptComponent,
  checks: Checks,
  place: string,
  eyeX: number,
  orders: General[],
  accused: General
): Promise<void> {
  const driver = new WarTableDriver(script, checks)
  await driver.begin()
  const lens = driver.lens
  // The start keeps the preview's own starting view; the others turn toward the board.
  const home: ViewPose = eyeX === 0 ? driver.startView : driver.pose(new vec3(eyeX, 20, 80))
  const camera = () => lens.camera.getTransform()

  const elements = (names: string[]) => lens.snapshot().elements.filter((e) => names.indexOf(e.id) >= 0 && e.visible)
  const centreOf = (names: string[]) => {
    let sum = vec3.zero()
    let count = 0
    for (const e of elements(names)) {
      for (const c of e.worldCorners) {
        sum = sum.add(c)
        count++
      }
    }
    return sum.uniformScale(1 / Math.max(1, count))
  }
  const largestEdge = (names: string[]) => {
    let max = 0
    for (const e of elements(names)) {
      for (const c of e.worldCorners) {
        const p = driver.project(c)
        max = Math.max(max, p.depth > 0 ? Math.max(Math.abs(p.x), Math.abs(p.y)) : 99)
      }
    }
    return max
  }
  /** Degrees between a panel's front and the direction to the user. */
  const tilt = (name: string) => {
    const e = elements([name])[0]
    if (!e) return 180
    const c = e.worldCorners
    const normal = c[1].sub(c[0]).cross(c[0].sub(c[3])).normalize()
    const centre = c[0].add(c[2]).uniformScale(0.5)
    const toUser = camera().getWorldPosition().sub(centre).normalize()
    return (Math.acos(Math.min(1, normal.dot(toUser))) * 180) / Math.PI
  }

  /** Screen position of a world point in the view the camera holds right now. */
  const onScreen = (world: vec3) => {
    const local = camera().getInvertedWorldTransform().multiplyPoint(world)
    const halfHeight = -local.z * Math.tan(lens.camera.fov / 2)
    return {x: local.x / (halfHeight * lens.camera.aspect), y: local.y / halfHeight}
  }
  const viewNames: {[phase: string]: string[]} = {
    result: ["narrationPanel"],
    accusation: ["narrationPanel", "accuseRaoButton", "accuseMeeraButton"],
    end: ["endDialog", "playAgainButton"]
  }
  /**
   * The group is where "appears centred in the current view" says it should be,
   * measured as it appears (a pinch may still be holding the head turned).
   */
  const checkPlaced = (label: string, names: string[]) => {
    checks.equal(elements(names).length, names.length, `${label}: all of its panels are shown`)
    const centre = centreOf(names)
    const p = onScreen(centre)
    const distance = centre.distance(camera().getWorldPosition())
    let edge = 0
    for (const e of elements(names)) {
      for (const c of e.worldCorners) edge = Math.max(edge, Math.abs(onScreen(c).x), Math.abs(onScreen(c).y))
    }
    const largestTilt = Math.max(...names.map(tilt))
    checks.note(
      `${label}: centre (${p.x.toFixed(3)}, ${p.y.toFixed(3)}), ${distance.toFixed(1)} cm away, ` +
        `edge ${edge.toFixed(3)}, largest tilt ${largestTilt.toFixed(1)} deg`
    )
    checks.that(Math.abs(p.x) < 0.05 && Math.abs(p.y) < 0.05, `${label}: centred in the current view`)
    checks.within(distance, 100, 4, `${label}: about 1 m away`)
    checks.that(edge <= 1, `${label}: nothing cut off (edge value ${edge.toFixed(3)})`)
    // Side panels of a flat group sit off the view axis, so they are not perfectly square on.
    checks.that(largestTilt < 12, `${label}: faces the user (tilt ${largestTilt.toFixed(1)} deg)`)
  }
  driver.onArrive = (snapshot) => {
    const names = viewNames[snapshot.phase]
    if (names) checkPlaced(`${place} ${snapshot.phase} (round ${snapshot.round})`, names)
  }

  /** The view turned by `degrees` to the side from `from`. */
  const turned = (from: ViewPose, degrees: number): ViewPose => ({
    position: from.position,
    rotation: quat.angleAxis((degrees * Math.PI) / 180, vec3.up()).multiply(from.rotation)
  })

  const checkFollow = async (label: string, names: string[]) => {
    // Start looking straight at the group: a pinch may have left it off to one side.
    const eye = home.position
    const facing: ViewPose = {position: eye, rotation: quat.lookAt(eye.sub(centreOf(names)).normalize(), vec3.up())}
    await driver.moveView(facing)
    await sleep(1500)
    const before = centreOf(names)
    await driver.moveView(turned(facing, 2))
    await sleep(800)
    checks.that(centreOf(names).distance(before) < 0.1, `${label}: stays still for a 2 deg head turn`)

    let previous = centreOf(names)
    const turning = driver.moveView(turned(facing, 30))
    let largestStep = 0
    for (let i = 0; i < 90; i++) {
      await nextFrame()
      const now = centreOf(names)
      largestStep = Math.max(largestStep, now.distance(previous))
      previous = now
    }
    await turning
    const moved = previous.distance(before)
    checks.note(`${label}: after a 30 deg turn moved ${moved.toFixed(1)} cm, largest frame step ${largestStep.toFixed(1)} cm`)
    checks.that(moved > 20, `${label}: follows after leaving the view`)
    checks.that(largestStep < moved * 0.5, `${label}: follows smoothly, not in one jump`)
    checks.that(largestEdge(names) <= 1, `${label}: fully back on screen (edge ${largestEdge(names).toFixed(3)})`)
    checks.that(Math.max(...names.map(tilt)) < 16, `${label}: faces the user after following`)

    // Moving to the other side of the table brings it along too.
    await driver.moveView(driver.pose(new vec3(eyeX > 0 ? -30 : 30, 20, 80)))
    await sleep(1500)
    checks.that(largestEdge(names) <= 1, `${label}: on screen after moving across (edge ${largestEdge(names).toFixed(3)})`)
    await driver.moveView(home)
    await sleep(1500)
    checks.that(largestEdge(names) <= 1, `${label}: on screen after moving back (edge ${largestEdge(names).toFixed(3)})`)
  }

  let bannerPositions: vec3[] = []
  const banners = () => ["raoBanner", "meeraBanner"].map((n) => lens.object(n)!.getTransform().getWorldPosition())

  await driver.playRounds(
    orders,
    ["right", "right", "right"],
    async (round) => {
      if (round === 1) {
        bannerPositions = banners()
      }
      await driver.moveView(home)
      await sleep(500)
      const eye = lens.main.worldToLocal(camera().getWorldPosition())
      checks.that(
        Math.abs(eye.x - eyeX) < 1,
        `round ${round}: the user really stands ${place} (camera x ${eye.x.toFixed(1)} cm)`
      )
      banners().forEach((p, i) =>
        checks.that(p.distance(bannerPositions[i]) < 0.01, `round ${round}: banner ${i} stays fixed on the table`)
      )
      checks.note(`${place} round ${round}: choosing ${orders[round - 1]}`)
    },
    undefined,
    (round) => {
      // A result that is still in view stays put and keeps facing the user.
      checks.that(largestEdge(["narrationPanel"]) <= 1, `round ${round}: result is on screen from ${place}`)
      checks.that(tilt("narrationPanel") < 12, `round ${round}: result still faces the user from ${place}`)
      if (orders[round - 1] === ROUNDS[round - 1].correct) return
      const rule = AMBUSH_PLACES[round - 1]
      const panel = elements(["narrationPanel"])[0].worldCorners.map((c) => driver.project(c))
      const top = Math.max(...panel.map((p) => p.y))
      const bottom = Math.min(...panel.map((p) => p.y))
      let clear = 0
      for (const name of AMBUSH_NAMES) {
        const soldier = lens.soldier(name)
        checks.that(soldier.enabled && rule.test(soldier.localPosition), `round ${round}: ${name} appears ${rule.name}`)
        let corners: vec3[] = []
        for (const visual of visualsUnder(lens.object(name)!)) corners = corners.concat(aabbCorners(visual))
        const ys = corners.map((c) => driver.project(c))
        checks.that(
          ys.every((p) => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1),
          `round ${round}: ${name} is on screen from ${place}`
        )
        if (Math.min(...ys.map((p) => p.y)) >= top || Math.max(...ys.map((p) => p.y)) <= bottom) clear++
      }
      checks.note(`${place} round ${round}: ${clear} of 3 enemies entirely clear of the result panel`)
    }
  )

  const question = ["narrationPanel", "accuseRaoButton", "accuseMeeraButton"]
  for (let i = 0; i < 5; i++) await nextFrame()
  await checkFollow(`${place} accusation`, question)

  // Pinch from a freshly centred panel in the user's own view.
  await driver.choose(accuseName(accused), "right")
  await driver.waitPhase("end", 3, 5000)
  for (let i = 0; i < 5; i++) await nextFrame()
  checks.equal(lens.snapshot().won, accused === TRAITOR, `${place}: win or loss`)
  const end = ["endDialog", "playAgainButton"]
  await checkFollow(`${place} end screen`, end)
  await driver.choose("playAgainButton", "right")
  await driver.waitPhase("opening", 0, 5000)
  for (let i = 0; i < 5; i++) await nextFrame()
  // The borrowed narration line is back over the table.
  const line = lens.main.worldToLocal(centreOf(["narrationPanel"]))
  checks.that(line.distance(new vec3(0, 24.5, -17.5)) < 0.5, `${place}: opening line is back over the table`)
  driver.stop()
}
