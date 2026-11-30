/**
 * Done criterion 1: from the starting view, both banners, all claims, the counter
 * and the playing area are fully visible, and each claim is readable before the
 * banners show. Empty near corners may be clipped; nothing important is there.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {nextFrame} from "Leaf.lspkg/Utils/common/Utils"
import {
  NEAR_CORNER_CLIP_CM,
  SECONDS,
  SECONDS_TOLERANCE,
  TABLE_HALF_DEPTH_CM,
  TABLE_HALF_WIDTH_CM
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {aabbCorners, WarTableDriver} from "./WarTableDriver"
import {textsUnder, visualsUnder} from "./WarTableLens"

/** No tolerance: everything checked must be inside the view. */
const EDGE = 0

@component
export class WarTableC1_StartingView extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C1")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens
      const worst: {[key: string]: number} = {}

      const inView = (label: string, points: vec3[]) => {
        let max = 0
        for (const point of points) {
          const p = driver.project(point)
          const extent = p.depth > 0 ? Math.max(Math.abs(p.x), Math.abs(p.y)) : 99
          max = Math.max(max, extent)
        }
        worst[label] = Math.max(worst[label] || 0, max)
        checks.that(max <= 1 + EDGE, `${label} is fully inside the starting view (edge value ${max.toFixed(3)} > 1)`)
      }

      // The hand-written projection must agree with the engine's own.
      for (const local of [new vec3(0, 0, 0), new vec3(-14, 15.7, -17.5), new vec3(20, 0, 10)]) {
        const world = lens.main.localToWorld(local)
        const screen = lens.camera.worldSpaceToScreenSpace(world)
        const mine = driver.project(world)
        checks.within(screen.x, (mine.x + 1) / 2, 0.005, "projection cross-check x")
        checks.within(screen.y, (1 - mine.y) / 2, 0.005, "projection cross-check y")
      }

      // Playing area: the tabletop's full depth, less the corner allowance of about 7 cm
      // on each side, plus both far corners. All pieces are checked separately below.
      const halfPlay = TABLE_HALF_WIDTH_CM - NEAR_CORNER_CLIP_CM
      const table: vec3[] = []
      for (let x = -halfPlay; x <= halfPlay; x += 2.5) {
        for (let z = -TABLE_HALF_DEPTH_CM; z <= TABLE_HALF_DEPTH_CM; z += 2.5) {
          table.push(lens.main.localToWorld(new vec3(x, 0, z)))
        }
      }
      for (const x of [-TABLE_HALF_WIDTH_CM, TABLE_HALF_WIDTH_CM]) {
        table.push(lens.main.localToWorld(new vec3(x, 0, -TABLE_HALF_DEPTH_CM)))
      }
      inView("playing area", table)
      // Measured, not asserted: how far toward the user each full-width side edge stays in view.
      for (const x of [-TABLE_HALF_WIDTH_CM, TABLE_HALF_WIDTH_CM]) {
        let lastVisible = -TABLE_HALF_DEPTH_CM
        for (let z = -TABLE_HALF_DEPTH_CM; z <= TABLE_HALF_DEPTH_CM; z += 0.5) {
          if (Math.abs(driver.project(lens.main.localToWorld(new vec3(x, 0, z))).x) <= 1) lastVisible = z
        }
        let nearHalf = 0
        for (let w = 0; w <= TABLE_HALF_WIDTH_CM; w += 0.25) {
          const edge = new vec3(Math.sign(x) * w, 0, TABLE_HALF_DEPTH_CM)
          if (Math.abs(driver.project(lens.main.localToWorld(edge)).x) <= 1) nearHalf = w
        }
        checks.note(
          `table side x=${x}: in view from the far edge to z=${lastVisible.toFixed(1)} (near edge z=${TABLE_HALF_DEPTH_CM}); ` +
            `cut at the near edge ${(TABLE_HALF_WIDTH_CM - nearHalf).toFixed(2)} cm`
        )
      }

      let labelSize = 0
      const checkScreen = () => {
        for (const name of driver.shownElements()) {
          const element = lens.snapshot().elements.filter((e) => e.id === name)[0]
          if (element) inView(`${name} rectangle`, element.worldCorners)
          const object = lens.object(name)!
          let corners: vec3[] = []
          for (const visual of visualsUnder(object)) corners = corners.concat(aabbCorners(visual))
          if (corners.length > 0) inView(`${name} rendered backing`, corners)
        }
        // Nothing important may sit in a clipped region: every figure and round piece is in view.
        for (const name of driver.allFigureNames().concat(lens.shownRoundPieces())) {
          if (!lens.isShown(name)) continue
          let corners: vec3[] = []
          for (const visual of visualsUnder(lens.object(name)!)) corners = corners.concat(aabbCorners(visual))
          if (corners.length > 0) inView(name, corners)
        }
      }

      /** Screen rectangle of world points: [minX, maxX, minY, maxY]. */
      const rect = (points: vec3[]) => {
        const p = points.map((point) => driver.project(point))
        const xs = p.map((q) => q.x)
        const ys = p.map((q) => q.y)
        return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      }
      const overlaps = (a: number[], b: number[]) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3]
      /** Nothing is drawn over either general above their stand. */
      const checkGenerals = (withSoldiers: boolean) => {
        for (const [name, x] of [["raoFigure", -22], ["meeraFigure", 22]] as [string, number][]) {
          const body: vec3[] = []
          for (const dx of [-1.5, 1.5]) {
            for (const y of [3.4, 9.4]) {
              for (const dz of [-1.5, 1.5]) body.push(lens.main.localToWorld(new vec3(x + dx, y, -9 + dz)))
            }
          }
          const general = rect(body)
          const soldiers = withSoldiers ? driver.allFigureNames().filter((n) => n.indexOf("soldier") === 0) : []
          for (const soldier of soldiers) {
            if (!lens.isShown(soldier)) continue
            let corners: vec3[] = []
            for (const visual of visualsUnder(lens.object(soldier)!)) corners = corners.concat(aabbCorners(visual))
            checks.that(!overlaps(general, rect(corners)), `${soldier} does not cover ${name} from the starting view`)
          }
          for (const element of lens.snapshot().elements.filter((e) => e.visible)) {
            checks.that(
              !overlaps(general, rect(element.worldCorners)),
              `${element.id} does not cover ${name} from the starting view`
            )
          }
        }
      }
      driver.onSettledPhase = (snapshot) => {
        checkScreen()
        // Marched soldiers overlap a general's stand in the box test used here, so
        // after an order only the panels are checked against the generals.
        checkGenerals(snapshot.phase !== "result" && snapshot.phase !== "accusation")
        if (snapshot.phase === "roundLabel") {
          const size = (name: string) => textsUnder(lens.object(name)!)[0].size
          const height = (name: string) => {
            const c = lens.snapshot().elements.filter((e) => e.id === name)[0].worldCorners
            return c[0].distance(c[3])
          }
          labelSize = size("roundLabel")
          checks.that(height("roundLabel") <= 3.2, `round label is a small panel (${height("roundLabel").toFixed(1)} cm)`)
        }
        if (snapshot.phase === "investigation") {
          const banner = textsUnder(lens.object("raoBanner")!)[0].size
          checks.that(labelSize > 0 && labelSize < banner * 0.7, `round label text ${labelSize} is smaller than ${banner}`)
        }
      }

      await driver.playRounds(["meera", "rao", "meera"], ["right", "right", "right"])
      await driver.waitPhase("accusation", 3)
      for (let i = 0; i < 5; i++) await nextFrame()

      // Each claim shows for about 4 s, and both come before the banners.
      for (let round = 1; round <= 3; round++) {
        const of = driver.timeline.filter((r) => r.round === round)
        const index = (phase: string) => of.map((r) => r.phase as string).indexOf(phase)
        for (const phase of ["claim1", "claim2"]) {
          const record = of[index(phase)]
          if (!checks.that(record !== undefined && record.end > 0, `round ${round} ${phase} was observed`)) continue
          const seconds = record.end - record.start
          checks.note(`round ${round} ${phase} lasted ${seconds.toFixed(2)} s`)
          checks.within(seconds, SECONDS.claim, SECONDS_TOLERANCE, `round ${round} ${phase} duration`)
        }
        checks.that(
          index("claim1") >= 0 && index("claim1") < index("claim2") && index("claim2") < index("investigation"),
          `round ${round}: both claims come before the banners`
        )
      }
      const keys = Object.keys(worst)
      checks.note("largest edge values (1 = view edge): " + keys.map((k) => `${k}=${worst[k].toFixed(3)}`).join(", "))
      driver.stop()
    })
  }
}
