/**
 * The start screen, claims and results wait for a pinch: nothing advances on its
 * own, one pinch moves exactly one step, the order prompt shows in every round
 * only while both banners are up, and a result that appeared over the board while
 * the user looked down lifts clear of it once they look up.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {Phase} from "../WarTableContracts"
import {General, PROMPT_LINE, reactionsAfter, ROUNDS} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {bannerName, ViewPose, WarTableDriver} from "./WarTableDriver"
import {textsUnder} from "./WarTableLens"

const WAIT_MS = 8000

@component
export class WarTableC8_StartAndNext extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C8")
    await checks.run(async () => {
      const driver = new WarTableDriver(this, checks)
      await driver.begin()
      const lens = driver.lens
      const home = driver.startView
      const tipped = (degrees: number): ViewPose => ({
        position: home.position,
        rotation: quat
          .angleAxis((-degrees * Math.PI) / 180, home.rotation.multiplyVec3(vec3.right()))
          .multiply(home.rotation)
      })

      /** Nothing changes for WAIT_MS: same phase, round and panels. */
      const waits = async (phase: Phase, round: number) => {
        await driver.waitPhase(phase, round, 8000)
        const before = driver.shownElements()
        await sleep(WAIT_MS)
        const now = lens.snapshot()
        checks.equal([now.phase, now.round], [phase, round], `${phase} round ${round} waits for a pinch`)
        checks.equal(driver.shownElements(), before, `${phase} round ${round} stays on screen`)
        checks.that(driver.largestEdge(before) <= 1, `${phase} round ${round} stays fully visible`)
      }

      await waits("opening", 0)
      await driver.choose("storyNextButton", "right")
      await waits("opening", 0)
      const sizes = textsUnder(lens.object("startPanel")!).map((t) => t.size)
      checks.that(
        sizes.length === 5 && sizes[4] < Math.min(sizes[0], sizes[1], sizes[2], sizes[3]),
        `four start lines with a smaller note under them (sizes ${sizes.join(", ")})`
      )
      const heights = textsUnder(lens.object("startPanel")!).map((t) => t.getSceneObject().getTransform().getWorldPosition().y)
      checks.that(heights[4] < heights[3] && heights[3] < heights[2] && heights[2] < heights[1] && heights[1] < heights[0], "lines are in order")
      await driver.choose("beginButton", "left")

      const orders: General[] = ["meera", "meera", "rao"]
      for (let round = 1; round <= 3; round++) {
        if (round > 1) {
          // Before the claims, each general reacts once to last round's order: followed first, then passed over.
          driver.previousOrder = orders[round - 2]
          await waits("reaction1", round)
          checks.equal(lens.liveText("claimPanel"), reactionsAfter(orders[round - 2], round)[0], `round ${round}: the general followed last reacts`)
          await driver.choose("claimNextButton", "right")
          await waits("reaction2", round)
          checks.equal(lens.liveText("claimPanel"), reactionsAfter(orders[round - 2], round)[1], `round ${round}: the other general reacts`)
          await driver.choose("claimNextButton", "left")
        } else {
          checks.that(!lens.isShown("evidenceToast"), "no hint before the banners")
        }
        await waits("claim1", round)
        await driver.choose("claimNextButton", "right")
        await waits("claim2", round)
        await driver.choose("claimNextButton", "left")
        await waits("investigation", round)
        checks.equal(lens.liveText("narrationPanel"), PROMPT_LINE, `round ${round}: order prompt`)
        checks.that(
          lens.isShown("raoBanner") && lens.isShown("meeraBanner"),
          `round ${round}: the prompt shows with both banners`
        )
        checks.equal(driver.cluesBehindUI(), [], `round ${round}: nothing covers a clue while choosing`)
        // The clue is marked first: an order without one shows a warning (checked in C9).
        await driver.markEvidence(round)
        await driver.choose(bannerName(orders[round - 1]), "right")
        checks.that(!lens.isShown("narrationPanel"), `round ${round}: the prompt leaves with the choice`)
        // Round 2: the user is looking down at the board when the result appears.
        if (round === 2) await driver.moveView(tipped(10))
        await driver.waitPhase("result", round, 8000)
        if (round === 2) {
          await sleep(500)
          const low = driver.covered(["narrationPanel", "resultNextButton"])
          checks.note(`result that appeared while looking down covers [${low.join(", ")}]`)
          await driver.moveView(home)
          await sleep(2000)
          checks.equal(
            driver.covered(["narrationPanel", "resultNextButton"]),
            [],
            "the result lifts clear of the board once the user looks up"
          )
        }
        await waits("result", round)
        const line = orders[round - 1] === ROUNDS[round - 1].correct ? ROUNDS[round - 1].goodLine : ROUNDS[round - 1].badLine
        checks.equal(lens.liveText("narrationPanel"), line, `round ${round}: result line still there`)
        await driver.choose("resultNextButton", "right")
      }
      await driver.waitPhase("accusation", 3, 5000)
      checks.equal(lens.snapshot().soldierCount, 6, "soldiers for this order pattern")
      driver.stop()
    })
  }
}
