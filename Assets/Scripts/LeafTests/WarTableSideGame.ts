/**
 * Shared body of the C6 scenarios: one whole game played from one standing place
 * (the start, 30 cm left or 30 cm right). Orders are distance-pinched on the
 * banners, which stay fixed on the table. The start screen, results, the
 * accusation and the end screen must appear fully visible in the upper part of
 * that view, about 1 m
 * away, covering nothing on the board; stay still for small head turns; follow
 * smoothly after a large one; and never move while aimed at.
 */
import {InteractorInputType} from "InteractionKit.lspkg/Core/Interactor/Interactor"
import {InteractionManager} from "InteractionKit.lspkg/Core/InteractionManager/InteractionManager"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {
  General,
  RECENTER_LINE,
  RECENTER_TOLERANCE_CM,
  ROUNDS,
  START_EYE,
  TRAITOR
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {aabbCorners, accuseName, ViewPose, WarTableDriver} from "./WarTableDriver"
import {AMBUSH_NAMES, visualsUnder} from "./WarTableLens"

/** Where each round's red soldiers must appear after a bad order (board-local cm). */
const AMBUSH_PLACES: ({name: string; test: (p: vec3) => boolean} | null)[] = [
  {name: "beside the tent", test: (p) => p.z > 12 && Math.abs(p.x) <= 12 && p.y < 0.1},
  null,
  {name: "on the front of the hill", test: (p) => p.z > 12 && Math.abs(p.x) <= 9 && p.y > 0.2}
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
  const rect = (points: vec3[]) => driver.screenRect(points)
  const largestEdge = (names: string[]) => driver.largestEdge(names)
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

  const covered = (names: string[]) => driver.covered(names)

  /** Fully visible, in the upper part, about 1 m away, facing the user, covering nothing. */
  const checkPlaced = (label: string, names: string[]) => {
    checks.equal(elements(names).length, names.length, `${label}: all of its panels are shown`)
    const centre = centreOf(names)
    const p = driver.project(centre)
    const distance = centre.distance(camera().getWorldPosition())
    const edge = largestEdge(names)
    const bottom = Math.min(...elements(names).map((e) => rect(e.worldCorners)[2]))
    const largestTilt = Math.max(...names.map(tilt))
    const hits = covered(names)
    checks.note(
      `${label}: centre (${p.x.toFixed(3)}, ${p.y.toFixed(3)}), bottom ${bottom.toFixed(3)}, ${distance.toFixed(1)} cm, ` +
        `edge ${edge.toFixed(3)}, tilt ${largestTilt.toFixed(1)} deg, covers [${hits.join(", ")}]`
    )
    checks.that(p.y > 0.3, `${label}: sits in the upper part of the view (centre ${p.y.toFixed(3)})`)
    checks.that(Math.abs(p.x) < 0.35, `${label}: ahead of the user (centre x ${p.x.toFixed(3)})`)
    checks.within(distance, 100, 4, `${label}: about 1 m away`)
    checks.that(edge <= 1, `${label}: fully visible (edge value ${edge.toFixed(3)})`)
    checks.that(largestTilt < 12, `${label}: faces the user (tilt ${largestTilt.toFixed(1)} deg)`)
    checks.equal(hits, [], `${label}: covers nothing on the board`)
  }

  /** The view turned sideways and tipped up or down from `from`, in degrees. */
  const turned = (from: ViewPose, yaw: number, pitch: number = 0): ViewPose => {
    const sideways = quat.angleAxis((yaw * Math.PI) / 180, vec3.up()).multiply(from.rotation)
    const right = sideways.multiplyVec3(vec3.right())
    return {position: from.position, rotation: quat.angleAxis((pitch * Math.PI) / 180, right).multiply(sideways)}
  }

  const startScreen = ["startPanel", "beginButton"]
  const resultScreen = ["narrationPanel", "resultNextButton"]
  /** Table panels: on screen from here, with no clue behind them. */
  const checkTable = (label: string, names: string[]) => {
    checks.equal(elements(names).length, names.length, `${label}: all of its panels are shown`)
    const edge = largestEdge(names)
    checks.note(`${label}: edge ${edge.toFixed(3)}, clues covered [${driver.cluesBehindUI().join(", ")}]`)
    checks.that(edge <= 1, `${label}: fully visible (edge value ${edge.toFixed(3)})`)
    checks.equal(driver.cluesBehindUI(), [], `${label}: covers no clue`)
  }

  const checkFollow = async (label: string, names: string[], button: string) => {
    /** Moves the user and reports how far the group travelled and its largest frame step. */
    const lookAround = async (view: ViewPose, frames: number = 90) => {
      const before = centreOf(names)
      let previous = before
      let step = 0
      const moving = driver.moveView(view)
      for (let i = 0; i < frames; i++) {
        await nextFrame()
        const now = centreOf(names)
        step = Math.max(step, now.distance(previous))
        previous = now
      }
      await moving
      const astray = (quat.angleBetween(camera().getWorldRotation(), view.rotation) * 180) / Math.PI
      if (astray > 1) checks.note(`${label}: the camera ended ${astray.toFixed(1)} deg from where the test put it`)
      return {moved: previous.distance(before), step}
    }
    const expectStill = async (view: ViewPose, what: string) => {
      const r = await lookAround(view)
      checks.that(r.moved < 0.1, `${label}: stays still ${what} (moved ${r.moved.toFixed(2)} cm)`)
    }
    const expectFollow = async (view: ViewPose, what: string) => {
      const r = await lookAround(view)
      checks.note(`${label}: ${what}: moved ${r.moved.toFixed(1)} cm, largest frame step ${r.step.toFixed(1)} cm`)
      checks.that(r.moved > 5, `${label}: follows ${what}`)
      checks.that(r.step < Math.max(r.moved * 0.5, 0.1), `${label}: moves smoothly ${what}`)
      checks.that(largestEdge(names) <= 1, `${label}: fully visible ${what} (edge ${largestEdge(names).toFixed(3)})`)
      checks.equal(covered(names), [], `${label}: covers nothing ${what}`)
    }

    // The test arm can be left pointing where it last pinched, and a panel under
    // a hand's ray must stay put. Set the hands aside so only the head is judged;
    // aiming is checked separately below.
    const hands = InteractionManager.getInstance().getInteractorsByType(InteractorInputType.BothHands)
    for (const hand of hands) hand.enabled = false

    // Start from a centred group: turn well away so it follows, then come back.
    // (A panel that appeared before the user walked here may sit off-centre.)
    await lookAround(turned(home, 40))
    await lookAround(home)
    const off = Math.abs(driver.project(centreOf(names)).x)
    checks.that(off < 0.05, `${label}: starts the follow checks centred (x ${off.toFixed(3)})`)
    for (const yaw of [4, 10, -10, 13]) await expectStill(turned(home, yaw), `for a ${yaw} deg head turn`)
    await expectStill(home, "on looking back")
    await expectFollow(turned(home, 20), "after a 20 deg head turn")
    checks.that(Math.abs(driver.project(centreOf(names)).x) < 0.05, `${label}: ends centred sideways`)
    await expectFollow(home, "after turning back")
    await expectStill(turned(home, 0, -25), "while looking down 25 deg at the board")
    await expectStill(home, "on looking up again")
    await expectFollow(turned(home, 0, 30), "after looking up 30 deg")
    await expectFollow(home, "after looking down again")
    await lookAround(home)
    checkPlaced(`${label} after following`, names)

    // Aiming holds it in place, however far the head turns.
    const pointer = new DefaultLeafInteractor()
    let aimed = true
    const hovering = pointer.hover(lens.interactable(button), 8000).then(() => (aimed = false))
    await sleep(500)
    const held = centreOf(names)
    await driver.moveView(turned(home, 25))
    const since = getTime()
    while (getTime() - since < 3) await nextFrame()
    checks.that(aimed, `${label}: ${button} was still aimed at when measured`)
    const drift = centreOf(names).distance(held)
    checks.note(`${label}: 3 s aimed at ${button} with the head turned 25 deg: moved ${drift.toFixed(2)} cm`)
    checks.that(drift < 0.1, `${label}: never moves while ${button} is aimed at (moved ${drift.toFixed(2)} cm)`)
    await hovering
    for (let i = 0; i < 90; i++) await nextFrame()
    checks.that(centreOf(names).distance(held) > 5, `${label}: follows once the aim leaves`)
    await lookAround(home)
    for (const hand of hands) hand.enabled = true
  }

  /**
   * Both round transitions. From a side the round waits, hidden, until the user is
   * within the tolerance, then stays when they lean away; from the start it begins at once.
   */
  const checkTransition = async (round: number) => {
    const label = `${place} before round ${round}`
    if (eyeX === 0) {
      await driver.waitPhase("claim1", round, 8000)
      checks.equal(
        driver.timeline.filter((r) => r.phase === "recenter").length,
        0,
        `${label}: a user at the start is not asked to move`
      )
      return
    }
    const hiddenFor = async (seconds: number, what: string) => {
      await sleep(seconds * 1000)
      const now = lens.snapshot()
      checks.equal([now.phase, now.round], ["recenter", round], `${label}: still waiting ${what}`)
      checks.equal(lens.shownRoundPieces(), [], `${label}: round pieces hidden ${what}`)
    }
    /** The start eye shifted sideways toward the user's side. */
    const offCentre = (cm: number) => driver.pose(START_EYE.add(new vec3(Math.sign(eyeX) * cm, 0, 0)))

    await driver.waitPhase("recenter", round, 5000)
    checks.equal(lens.liveText("narrationPanel"), RECENTER_LINE, `${label}: message`)
    checkPlaced(`${label} message`, ["narrationPanel"])
    const stood = camera().getWorldPosition()
    await hiddenFor(3, `from ${place}`)
    checks.that(camera().getWorldPosition().distance(stood) < 0.01, `${label}: the camera is never moved`)
    await driver.moveView(offCentre(RECENTER_TOLERANCE_CM + 2))
    await hiddenFor(1.5, `${RECENTER_TOLERANCE_CM + 2} cm off centre`)
    await driver.moveView(offCentre(RECENTER_TOLERANCE_CM - 2))
    await driver.waitPhase("roundLabel", round, 3000)
    checks.that(lens.shownRoundPieces().length > 0, `${label}: the round shows once the user is back`)
    // Leaning away again must not hide it.
    await driver.moveView(home)
    await driver.waitPhase("claim1", round, 5000)
    await sleep(1000)
    checks.equal(lens.snapshot().phase, "claim1", `${label}: the round stays when the user leans away`)
    checks.that(lens.shownRoundPieces().length > 0, `${label}: round pieces stay when the user leans away`)
  }

  let bannerPositions: vec3[] = []
  const banners = () => ["raoBanner", "meeraBanner"].map((n) => lens.object(n)!.getTransform().getWorldPosition())

  // The start screen appeared at launch. A user who then walks to a side keeps it
  // where it is unless they turn away from it, so there it only has to stay usable.
  await driver.moveView(home)
  await sleep(1500)
  if (eyeX === 0) {
    checkPlaced(`${place} start screen`, startScreen)
  } else {
    checks.note(
      `${place} start screen after walking here: tilt ${Math.max(...startScreen.map(tilt)).toFixed(1)} deg, ` +
        `edge ${largestEdge(startScreen).toFixed(3)}`
    )
    checks.that(largestEdge(startScreen) <= 1, `${place}: start screen still fully visible after walking here`)
    checks.equal(covered(startScreen), [], `${place}: start screen covers nothing after walking here`)
  }
  await checkFollow(`${place} start screen`, startScreen, "beginButton")
  await driver.choose("beginButton", "right")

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
      checkTable(`${place} round ${round} orders`, ["narrationPanel", "raoBanner", "meeraBanner", "statusLine"])
      checks.note(`${place} round ${round}: choosing ${orders[round - 1]}`)
    },
    undefined,
    async (round) => {
      checkPlaced(`${place} round ${round} result`, resultScreen)
      if (round === 1) {
        await checkFollow(`${place} result`, resultScreen, "resultNextButton")
        checks.equal(lens.snapshot().phase, "result", "the result is still waiting after all that looking around")
      }
      const rule = AMBUSH_PLACES[round - 1]
      if (orders[round - 1] === ROUNDS[round - 1].correct || !rule) return
      for (const name of AMBUSH_NAMES) {
        const soldier = lens.soldier(name)
        checks.that(soldier.enabled && rule.test(soldier.localPosition), `round ${round}: ${name} appears ${rule.name}`)
        let corners: vec3[] = []
        for (const visual of visualsUnder(lens.object(name)!)) corners = corners.concat(aabbCorners(visual))
        checks.that(
          rect(corners).every((v) => Math.abs(v) <= 1),
          `round ${round}: ${name} is on screen from ${place}`
        )
      }
    },
    async (round, claim) => {
      await driver.moveView(home)
      await sleep(300)
      checkTable(`${place} round ${round} claim ${claim}`, ["claimPanel", "claimNextButton"])
    },
    checkTransition
  )

  const question = ["narrationPanel", "accuseRaoButton", "accuseMeeraButton"]
  for (let i = 0; i < 5; i++) await nextFrame()
  checkPlaced(`${place} accusation`, question)
  await checkFollow(`${place} accusation`, question, "accuseMeeraButton")

  await driver.choose(accuseName(accused), "right")
  await driver.waitPhase("end", 3, 5000)
  for (let i = 0; i < 5; i++) await nextFrame()
  checks.equal(lens.snapshot().won, accused === TRAITOR, `${place}: win or loss`)
  const score = ["endDialog", "resultNextButton"]
  checkPlaced(`${place} score screen`, score)
  await checkFollow(`${place} score screen`, score, "resultNextButton")
  await driver.throughRecap("right")
  for (let i = 0; i < 5; i++) await nextFrame()
  const end = ["endDialog", "playAgainButton"]
  checkPlaced(`${place} end screen`, end)
  await checkFollow(`${place} end screen`, end, "playAgainButton")
  await driver.choose("playAgainButton", "right")
  await driver.waitPhase("opening", 0, 5000)
  for (let i = 0; i < 5; i++) await nextFrame()
  checks.equal(elements(startScreen).length, 2, `${place}: Play again returns to the start screen`)
  await driver.moveView(home)
  await sleep(1500)
  checkPlaced(`${place} start screen after Play again`, startScreen)
  await driver.choose("beginButton", "right")
  await driver.waitPhase("claim1", 1, 5000)
  // The borrowed narration line is back over the table for the next orders.
  await driver.choose("claimNextButton", "right")
  await driver.waitPhase("claim2", 1, 5000)
  await driver.choose("claimNextButton", "right")
  await driver.waitPhase("investigation", 1, 5000)
  const line = lens.main.worldToLocal(centreOf(["narrationPanel"]))
  checks.that(line.distance(new vec3(0, 24, -17.5)) < 0.5, `${place}: the order prompt is over the table`)
  driver.stop()
}
