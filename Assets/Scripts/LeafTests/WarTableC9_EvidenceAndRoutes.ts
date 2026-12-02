/**
 * Evidence, the saboteur, score, the evidence gate and the chosen routes.
 * Game 1: the one-time hint; a hidden clue cannot be marked, a visible one can, once, and
 * gets a tick; the round 2 saboteur gives +100 but is not evidence; March in walks to the
 * tent (ambush, 3 lost), Walk in river wades across the water to the far bank, Use valley
 * walks along the valley; the accusation is refused until two clues are marked.
 * Game 2: any two clues (rounds 1 and 2) are enough; the saboteur is found from the left;
 * Wait here keeps everyone still, Go uphill climbs.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {
  EVIDENCE_TOAST,
  finalText,
  General,
  HINT_LINE,
  PROOF_LINE,
  SABOTEUR_TOAST,
  statusText
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {aabbCorners, accuseName, crossesQuad, WarTableDriver} from "./WarTableDriver"
import {REVEAL_LEFT_EYE, REVEAL_RIGHT_EYE, START_EYE} from "./WarTableBrief"

@component
export class WarTableC9_EvidenceAndRoutes extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C9")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens
      driver.autoEvidence = false

      /** Samples one soldier every frame until the movement ends. */
      const track = async (name: string) => {
        while (lens.snapshot().phase === "investigation") await nextFrame()
        const seen: vec3[] = []
        while (lens.snapshot().phase === "movement") {
          seen.push(lens.soldier(name).localPosition)
          await nextFrame()
        }
        return seen
      }
      let walk: Promise<vec3[]> = Promise.resolve([])

      // ------------------------------------------------------------ Game 1
      await driver.playRounds(
        ["rao", "rao", "meera"],
        ["right", "right", "right"],
        async (round) => {
          // Every clue, and the saboteur, is clearly visible from at least one side, so it can be pinched.
          for (const [label, eye] of [["right", REVEAL_RIGHT_EYE], ["left", REVEAL_LEFT_EYE]] as [string, vec3][]) {
            const set = lens.main.queryClueVisibility(eye)
            const id = ["r1_campSoldier", "r2_brokenSupport", "r3_scout"][round - 1]
            const seen = set.filter((r) => r.id === id)[0]
            checks.that(seen !== undefined && seen.fraction >= 0.25, `round ${round}: the clue shows from 30 cm ${label}`)
          }
          // No glow or marker: the pinch area has no visual, and no tick shows before the clue is marked.
          checks.equal(
            (lens.object(`evidenceR${round}`)!.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]).length,
            0,
            `round ${round}: the clue's pinch area draws nothing`
          )
          checks.that(!lens.isShown(`evidenceTickR${round}`), `round ${round}: no tick before the clue is marked`)
          if (round === 1) {
            // The one-time hint, over the board, covering no clue from any of the three eyes.
            checks.equal(lens.liveText("evidenceToast"), HINT_LINE, "round 1: the hint shows when the banners appear")
            const host = lens.object("evidenceToast")!.getTransform().getWorldTransform()
            const quad = [new vec3(-13, 2.7, 0), new vec3(13, 2.7, 0), new vec3(13, -2.7, 0), new vec3(-13, -2.7, 0)].map((c) =>
              host.multiplyPoint(c)
            )
            for (const id of ["r1_campSoldier", "r1_campFire"]) {
              const visual = lens.object(id)!.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
              for (const eyeLocal of [START_EYE, REVEAL_RIGHT_EYE, REVEAL_LEFT_EYE]) {
                const eye = lens.main.localToWorld(eyeLocal)
                checks.that(!aabbCorners(visual).some((p) => crossesQuad(eye, p, quad)), `the hint does not cover ${id} from eye x=${eyeLocal.x}`)
              }
            }
            await sleep(4400)
            checks.that(!lens.isShown("evidenceToast"), "the hint goes away by itself")
            // From the starting position the clue is hidden: a pinch on it marks nothing.
            await driver.pinch("evidenceR1", "right")
            checks.equal(lens.snapshot().evidence, 0, "a clue hidden from the starting view cannot be marked")
            checks.that(!lens.isShown("evidenceToast"), "no toast for a hidden clue")
            checks.that(!lens.isShown("evidenceTickR1"), "no tick for a hidden clue")
            let toastText = ""
            const watcher = (async () => {
              for (let i = 0; i < 300; i++) {
                if (lens.isShown("evidenceToast")) toastText = lens.liveText("evidenceToast")
                await nextFrame()
              }
            })()
            const counted = await driver.markEvidence(1)
            checks.that(counted, "round 1 clue marked from 30 cm to the side")
            await watcher
            checks.equal(toastText, EVIDENCE_TOAST, "Evidence found shows briefly")
            checks.that(lens.isShown("evidenceTickR1"), "a tick shows above the marked clue")
            checks.equal(
              lens.liveText("statusLine"),
              statusText(12, 1, 50),
              "status line after the first evidence"
            )
            // Once only.
            const again = await driver.markEvidence(1, "right", false)
            checks.that(!again, "the same clue cannot be marked twice")
            await sleep(2200)
            checks.that(!lens.isShown("evidenceToast"), "the toast goes away by itself")
          }
          if (round === 2) {
            // The saboteur: hidden from the start, found from the side, +100, not evidence.
            let worst = 0
            for (const dx of [-1, 0, 1]) {
              for (const dy of [-1, 0, 1]) {
                for (const dz of [-1, 0, 1]) {
                  worst = Math.max(worst, lens.main.queryBonusVisibility(START_EYE.add(new vec3(dx, dy, dz).uniformScale(8))))
                }
              }
            }
            checks.that(worst <= 0.001, `the saboteur is hidden from the whole start zone (worst ${worst.toFixed(4)})`)
            checks.that(lens.main.queryBonusVisibility(REVEAL_LEFT_EYE) >= 0.25, "the saboteur shows from 30 cm to the left")
            checks.that(lens.main.queryBonusVisibility(REVEAL_RIGHT_EYE) <= 0.001, "the saboteur is hidden from 30 cm to the right")
            await driver.pinch("saboteurR2", "right")
            checks.equal(lens.snapshot().saboteurFound, false, "a pinch on the hidden saboteur does nothing")
            let toast = ""
            const watcher = (async () => {
              for (let i = 0; i < 200; i++) {
                if (lens.isShown("evidenceToast")) toast = lens.liveText("evidenceToast")
                await nextFrame()
              }
            })()
            checks.that(await driver.markSaboteur("left"), "the saboteur is found from 30 cm to the left")
            await watcher
            checks.equal(toast, SABOTEUR_TOAST, "Saboteur found! shows briefly")
            checks.that(lens.isShown("saboteurTickR2"), "a tick shows above the saboteur")
            checks.equal(lens.snapshot().evidence, 1, "the saboteur is not a piece of evidence")
            checks.equal(lens.liveText("statusLine"), statusText(9, 1, 150), "status after the saboteur: +100, evidence unchanged")
            checks.that(!(await driver.markSaboteur("left")), "the saboteur counts once")
          }
          walk = track(round === 1 ? "soldierR2" : "soldierL5")
        },
        async (round) => {
          const seen = await walk
          const last = seen[seen.length - 1]
          if (round === 1) {
            checks.that(seen.length > 8, "round 1 movement is seen over many frames")
            checks.that(
              seen[0].distance(new vec3(18.2, 0, 8)) < 0.5,
              "March in: the soldier starts at home"
            )
            checks.that(last.x < 17 && last.x > 11.5 && last.z > 8, "March in: soldiers walk toward the tent")
          }
          if (round === 2) {
            const wading = seen.filter((p) => Math.abs(p.x) < 9.5)
            checks.that(wading.length > 3, "Walk in river: the soldier is in the water for a while")
            checks.that(
              wading.every((p) => p.y < -0.5),
              `Walk in river: soldiers are sunk in the water (lowest ${Math.min(...seen.map((p) => p.y)).toFixed(2)}, highest in water ${Math.max(...wading.map((p) => p.y)).toFixed(2)})`
            )
            checks.that(
              wading.every((p) => Math.abs(p.z - wading[0].z) < 0.2),
              "Walk in river: straight across, not sideways along the land"
            )
            checks.that(seen[0].x < -11 && last.x > 13, `Walk in river: ends on the far bank (x ${last.x.toFixed(1)})`)
          }
          if (round === 3) {
            checks.that(last.z < -10 && Math.abs(last.x + 15) < 0.6, "Use valley: along the valley path")
          }
        },
        (round) => {
          const line = lens.liveText("narrationPanel")
          if (round === 1) {
            checks.equal(line, "Ambush! 3 soldiers lost.", "bad order result is only the outcome")
            checks.equal(lens.ambushCount(), 3, "enemies by the tent")
            checks.equal(lens.liveText("statusLine"), statusText(9, 1, 50), "status after round 1")
          }
          if (round === 2) {
            checks.equal(line, "Your army is safe.", "good order result is only the outcome")
            checks.equal(lens.liveText("statusLine"), statusText(9, 1, 250), "status after round 2")
          }
          if (round === 3) checks.equal(lens.liveText("statusLine"), statusText(9, 1, 350), "status after round 3")
        }
      )

      // The accusation with one clue and the saboteur: not enough, the saboteur is not evidence.
      checks.equal(lens.snapshot().phase, "accusation", "accusation reached")
      checks.equal([lens.snapshot().evidence, lens.snapshot().saboteurFound], [1, true], "one clue and the saboteur so far")
      let proofShown = false
      const sampler = (async () => {
        for (let i = 0; i < 400; i++) {
          if (lens.liveText("narrationPanel") === PROOF_LINE) proofShown = true
          await nextFrame()
        }
      })()
      await driver.choose(accuseName("rao"), "right")
      await nextFrame()
      checks.equal(lens.snapshot().phase, "accusation", "no accusation with fewer than 2 pieces of evidence")
      await sampler
      checks.that(proofShown, "the council needs 2 pieces of evidence is shown")
      await driver.choose(accuseName("meera"), "right")
      checks.equal(lens.snapshot().phase, "accusation", "still no accusation with 1 piece of evidence (retry works)")
      const counted = await driver.markEvidence(3, "right", true, "left")
      checks.that(counted, "round 3's clue (still on the board) can be marked during the accusation, from the left")
      checks.that(lens.isShown("evidenceTickR3"), "a tick shows above round 3's clue")
      await sleep(2000)
      checks.equal(lens.liveText("narrationPanel"), "Who is the traitor?", "the question is back")
      await driver.choose(accuseName("rao"), "right")
      await driver.passVerdict("rao", "right")
      checks.equal(lens.snapshot().score, 700, "score: 2 safe orders, 2 clues, the saboteur, correct accusation")
      checks.equal(lens.liveText("endDialog").split("|").slice(1).join("|"), finalText(700), "Captain rank")
      await driver.throughRecap("right")
      await driver.choose("playAgainButton", "right")
      await driver.waitPhase("opening", 0, 5000)

      // ------------------------------------------------------------ Game 2
      driver.autoEvidence = false
      const orders: General[] = ["meera", "meera", "rao"]
      let still: vec3[] = []
      await driver.playRounds(
        orders,
        ["right", "right", "right"],
        async (round) => {
          if (round === 1) {
            still = ["soldierL1", "soldierR3", "soldierL6"].map((n) => lens.soldier(n).localPosition)
            await driver.markEvidence(1)
          }
          if (round === 2) {
            // Any two clues will do: round 2's from the left, and the saboteur from the left too.
            await driver.markEvidence(2, "right", true, "left")
            checks.that(lens.isShown("evidenceTickR2"), "a tick shows above round 2's clue")
            checks.that(await driver.markSaboteur("left"), "the saboteur is found from 30 cm to the left")
          }
          walk = track("soldierL5")
        },
        async (round) => {
          const seen = await walk
          const last = seen[seen.length - 1]
          if (round === 1) {
            const now = ["soldierL1", "soldierR3", "soldierL6"].map((n) => lens.soldier(n).localPosition)
            checks.that(
              now.every((p, i) => p.distance(still[i]) < 0.05),
              "Wait here: the soldiers stay put"
            )
          }
          if (round === 3) {
            checks.that(
              last.distance(new vec3(-7.2, 1.1, 3.8)) < 0.6,
              `Go uphill: climbs onto the hill toward the rock (ends ${last.x.toFixed(1)}, ${last.y.toFixed(1)}, ${last.z.toFixed(1)})`
            )
            checks.that(seen.some((p) => p.y > 0.4 && p.y < 1.05), "Go uphill: a visible climb")
          }
        }
      )
      checks.equal(lens.snapshot().evidence, 2, "game 2: two clues marked, not round 3's")
      await driver.choose(accuseName("meera"), "right")
      await driver.passVerdict("meera", "right")
      checks.equal(lens.snapshot().score, 100 + 100 + 100, "game 2 score: 1 safe order, 2 clues and the saboteur, wrong accusation")
      checks.equal(lens.liveText("endDialog").split("|").slice(1).join("|"), finalText(300), "Recruit rank")
      driver.stop()
    })
  }
}
