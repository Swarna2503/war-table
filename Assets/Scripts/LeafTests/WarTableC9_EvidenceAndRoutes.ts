/**
 * Evidence, score, the proof gate and the chosen routes.
 * Game 1: a hidden clue cannot be marked, a visible one can, once; March in walks to the
 * tent (ambush, 3 lost), Walk in river wades across the water to the far bank, Use valley
 * walks along the valley; the accusation is refused with "The council needs proof." until
 * round 3's clue is marked. Game 2: Wait here keeps everyone still, Go uphill climbs.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {
  EVIDENCE_TOAST,
  finalText,
  General,
  PROOF_LINE,
  statusText
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {accuseName, WarTableDriver} from "./WarTableDriver"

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
          if (round === 1) {
            // From the starting position the clue is hidden: a pinch on it marks nothing.
            await driver.pinch("evidenceR1", "right")
            checks.equal(lens.snapshot().evidence, 0, "a clue hidden from the starting view cannot be marked")
            checks.that(!lens.isShown("evidenceToast"), "no toast for a hidden clue")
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
            checks.equal(lens.liveText("statusLine"), statusText(9, 1, 150), "status after round 2")
          }
          if (round === 3) checks.equal(lens.liveText("statusLine"), statusText(9, 1, 250), "status after round 3")
        }
      )

      // The accusation without proof.
      checks.equal(lens.snapshot().phase, "accusation", "accusation reached")
      let proofShown = false
      const sampler = (async () => {
        for (let i = 0; i < 400; i++) {
          if (lens.liveText("narrationPanel") === PROOF_LINE) proofShown = true
          await nextFrame()
        }
      })()
      await driver.choose(accuseName("rao"), "right")
      await nextFrame()
      checks.equal(lens.snapshot().phase, "accusation", "no accusation without proof")
      await sampler
      checks.that(proofShown, "the council needs proof is shown")
      await driver.choose(accuseName("meera"), "right")
      checks.equal(lens.snapshot().phase, "accusation", "still no accusation without proof (retry works)")
      const counted = await driver.markEvidence(3)
      checks.that(counted, "round 3's clue (still on the board) can be marked during the accusation")
      await sleep(2000)
      checks.equal(lens.liveText("narrationPanel"), "Who is the traitor?", "the question is back")
      await driver.choose(accuseName("rao"), "right")
      await driver.waitPhase("end", 3, 5000)
      checks.equal(lens.snapshot().score, 600, "score: 2 safe orders, 2 clues, correct accusation")
      checks.equal(lens.liveText("endDialog").split("|").slice(1).join("|"), finalText(600), "Captain rank")
      await driver.throughRecap("right")
      await driver.choose("playAgainButton", "right")
      await driver.waitPhase("opening", 0, 5000)

      // ------------------------------------------------------------ Game 2
      driver.autoEvidence = true
      const orders: General[] = ["meera", "meera", "rao"]
      let still: vec3[] = []
      await driver.playRounds(
        orders,
        ["right", "right", "right"],
        async (round) => {
          if (round === 1) still = ["soldierL1", "soldierR3", "soldierL6"].map((n) => lens.soldier(n).localPosition)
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
      await driver.choose(accuseName("meera"), "right")
      await driver.waitPhase("end", 3, 5000)
      checks.equal(lens.snapshot().score, 100 + 150, "game 2 score: 1 safe order and 3 clues, wrong accusation")
      driver.stop()
    })
  }
}
