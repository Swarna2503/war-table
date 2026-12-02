/**
 * WarTableDriver
 * Shared by the scenarios: distance pinches through LEAF's arm interactor on the
 * real SIK Interactables, a per-frame record of phases and what is on screen, the
 * brief's "what shows when" rules, and projection from the starting view.
 * Never calls a flow or UI method.
 */
import {IKBodyInteractor} from "Leaf.lspkg/Interactors/interactor/ik/IKBodyInteractor"
import {nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Phase, Snapshot} from "../WarTableContracts"
import {
  General,
  LOOK_AT,
  BEGIN_LABEL,
  finalText,
  LOSS_PER_BAD_ORDER,
  NEXT_LABEL,
  POINTS,
  REVEAL_RIGHT_EYE,
  statusText,
  PROMPT_LINE,
  QUESTION_LINE,
  reactionsAfter,
  RECAP_TITLES,
  RECENTER_LINE,
  VERDICT,
  ROUNDS,
  START_LINES,
  STORY_LINES,
  START_NOTE,
  START_SOLDIERS
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {ALLY_NAMES, UI_NAMES, visualsUnder, WarTableLens} from "./WarTableLens"

export interface ViewPose {
  position: vec3
  rotation: quat
}

export interface PhaseRecord {
  phase: Phase
  round: number
  start: number
  end: number
}

export type Hand = "left" | "right"

export const bannerName = (g: General) => (g === "rao" ? "raoBanner" : "meeraBanner")
export const accuseName = (g: General) => (g === "rao" ? "accuseRaoButton" : "accuseMeeraButton")

/** The only UI elements the brief allows on screen in each phase. */
function expectedElements(snapshot: Snapshot, lens: WarTableLens): string[] {
  switch (snapshot.phase) {
    case "opening":
      return lens.isShown("storyNextButton") ? ["startPanel", "storyNextButton"] : ["beginButton", "startPanel"]
    case "recenter":
      return ["narrationPanel", "statusLine"]
    case "roundLabel":
      return ["roundLabel", "statusLine"]
    case "reaction1":
    case "reaction2":
    case "claim1":
    case "claim2":
      return ["claimNextButton", "claimPanel", "statusLine"]
    case "investigation":
      return ["meeraBanner", "narrationPanel", "raoBanner", "statusLine"]
    case "movement":
      return [bannerName(snapshot.lastChoice as General), "statusLine"].sort()
    case "result":
      return ["narrationPanel", "resultNextButton", "statusLine"]
    case "accusation":
      return ["accuseMeeraButton", "accuseRaoButton", "narrationPanel", "statusLine"]
    case "orderWarn":
      return ["confirmBackButton", "confirmProceedButton", "narrationPanel", "statusLine"]
    case "accuseWarn":
      return ["confirmBackButton", "confirmProceedButton", "narrationPanel", "statusLine"]
    case "verdict":
    case "end":
    case "recap":
      return ["endDialog", "resultNextButton"]
    case "final":
      return ["endDialog", "playAgainButton"]
    default:
      return []
  }
}

export class WarTableDriver {
  readonly lens = new WarTableLens()
  readonly timeline: PhaseRecord[] = []
  /** Camera pose the user currently holds: the starting view until moveView changes it. */
  startView!: ViewPose
  /** The preview's own starting view, which moveView never changes. */
  launchView!: ViewPose
  /** Called on the first full frame of each phase, before the user's view can change again. */
  onArrive: ((snapshot: Snapshot) => void) | null = null
  /** Called once per phase, a few frames after it began. */
  onSettledPhase: ((snapshot: Snapshot) => void) | null = null
  pinchAttempts = 0
  pinchSuccesses = 0
  /** When true, playRounds marks each round's evidence from 30 cm to the right during the investigation. */
  autoEvidence = true
  /** Score the brief says the game should show, tracked as the driver plays. */
  expectedScore = 0
  expectedEvidence = 0

  /** The order the driver gave in the round before, for the reactions of rounds 2 and 3. */
  previousOrder: General | null = null

  private ik!: IKBodyInteractor
  private framesInPhase = 0
  private watching = false

  constructor(
    private readonly script: BaseScriptComponent,
    readonly checks: Checks
  ) {}

  /** Waits for placement, records the starting view and begins watching every frame. */
  async begin(): Promise<void> {
    await waitUntil(() => this.lens.snapshot().phase !== "placing", 20000, () => "lens never left placing")
    const t = this.lens.camera.getTransform()
    this.startView = {position: t.getWorldPosition(), rotation: t.getWorldRotation()}
    this.launchView = this.startView
    const local = this.lens.main.worldToLocal(this.startView.position)
    const forward = t.back
    print(
      `[WT-VIEW] start eye local=(${local.x.toFixed(2)},${local.y.toFixed(2)},${local.z.toFixed(2)}) ` +
        `view pitch=${((Math.asin(forward.y) * 180) / Math.PI).toFixed(2)}deg fov=${((this.lens.camera.fov * 180) / Math.PI).toFixed(2)}deg aspect=${this.lens.camera.aspect.toFixed(4)}`
    )
    this.watching = true
    this.script.createEvent("UpdateEvent").bind(() => this.watch())
  }

  /** Story page, then the instructions page. */
  async passStart(hand: Hand): Promise<void> {
    await this.choose("storyNextButton", hand)
    await this.choose("beginButton", hand)
  }

  stop(): void {
    this.watching = false
    this.checks.note(`distance pinches registered on first attempt: ${this.pinchSuccesses}/${this.pinchAttempts}`)
  }

  shownElements(): string[] {
    return UI_NAMES.filter((name) => this.lens.isShown(name)).sort()
  }

  private watch(): void {
    if (!this.watching) return
    const snapshot = this.lens.snapshot()
    const now = getTime()
    const last = this.timeline[this.timeline.length - 1]
    if (!last || last.phase !== snapshot.phase || last.round !== snapshot.round) {
      if (last) last.end = now
      this.timeline.push({phase: snapshot.phase, round: snapshot.round, start: now, end: -1})
      this.framesInPhase = 0
      print(`[WT-PHASE] ${snapshot.phase} round=${snapshot.round} soldiers=${snapshot.soldierCount}`)
      return
    }
    this.framesInPhase++
    if (this.framesInPhase === 1 && this.onArrive) this.onArrive(snapshot)
    if (this.framesInPhase < 3) return
    const where = `${snapshot.phase} (round ${snapshot.round})`
    this.checks.equal(this.shownElements(), expectedElements(snapshot, this.lens), `UI on screen during ${where}`)
    this.checkBoard(snapshot, where)
    if (this.framesInPhase === 5) {
      this.checkCopy(snapshot, where)
      if (this.onSettledPhase) this.onSettledPhase(snapshot)
    }
  }

  /** Only the current round's clue is on the board; none at the opening, while recentering or at the end. */
  private checkBoard(snapshot: Snapshot, where: string): void {
    const noClue = ["opening", "recenter", "verdict", "end", "recap", "final"].indexOf(snapshot.phase) >= 0
    if (snapshot.phase === "recenter") {
      this.checks.equal(this.lens.shownRoundPieces(), [], `no round pieces on the board during ${where}`)
    }
    const expected = noClue ? [] : ROUNDS[snapshot.round - 1].clueParts
    this.checks.equal(this.lens.shownClueParts(), expected, `clue pieces enabled during ${where}`)
  }

  private checkCopy(snapshot: Snapshot, where: string): void {
    const text = (name: string) => this.lens.liveText(name)
    const round = ROUNDS[snapshot.round - 1]
    const expectText = (name: string, value: string) =>
      this.checks.equal(text(name), value, `text of ${name} during ${where}`)
    switch (snapshot.phase) {
      case "opening":
        if (this.lens.isShown("storyNextButton")) {
          expectText("startPanel", STORY_LINES.join("|") + "|")
          expectText("storyNextButton", NEXT_LABEL)
        } else {
          expectText("startPanel", START_LINES.concat([START_NOTE]).join("|"))
          expectText("beginButton", BEGIN_LABEL)
        }
        break
      case "recenter":
        expectText("narrationPanel", RECENTER_LINE)
        break
      case "roundLabel":
        expectText("roundLabel", `Round ${snapshot.round} of 3`)
        break
      case "reaction1":
      case "reaction2":
        if (this.previousOrder) {
          expectText("claimPanel", reactionsAfter(this.previousOrder, snapshot.round)[snapshot.phase === "reaction1" ? 0 : 1])
        }
        expectText("claimNextButton", NEXT_LABEL)
        break
      case "claim1":
        expectText("claimPanel", round.claims[0])
        expectText("claimNextButton", NEXT_LABEL)
        break
      case "claim2":
        expectText("claimPanel", round.claims[1])
        expectText("claimNextButton", NEXT_LABEL)
        break
      case "investigation":
        expectText("narrationPanel", PROMPT_LINE)
        expectText("raoBanner", round.banners.rao)
        expectText("meeraBanner", round.banners.meera)
        expectText("statusLine", statusText(snapshot.soldierCount, snapshot.evidence, snapshot.score))
        break
      case "result":
        expectText("resultNextButton", NEXT_LABEL)
        expectText("statusLine", statusText(snapshot.soldierCount, snapshot.evidence, snapshot.score))
        break
      case "accusation":
        expectText("narrationPanel", QUESTION_LINE)
        break
    }
  }

  async waitPhase(phase: Phase, round: number, timeoutMs: number = 25000): Promise<void> {
    await waitUntil(
      () => {
        const s = this.lens.snapshot()
        return s.phase === phase && s.round === round
      },
      timeoutMs,
      () => {
        const s = this.lens.snapshot()
        return `waiting for ${phase} round ${round}; stuck at ${s.phase} round ${s.round}`
      }
    )
    // Let the watcher see a few frames of the new phase before acting on it.
    for (let i = 0; i < 6; i++) await nextFrame()
  }

  /**
   * One distance pinch, no retry. "Registered" means the target's own
   * onTriggerStart and onTriggerEnd both fired.
   */
  async pinch(name: string, hand: Hand): Promise<boolean> {
    await this.ensureInteractor()
    const target = this.lens.interactable(name)
    let started = false
    let ended = false
    const offStart = target.onTriggerStart.add(() => (started = true)) as any
    const offEnd = target.onTriggerEnd.add(() => (ended = true)) as any
    const before = this.lens.snapshot().phase
    const indirect = this.ik[hand].isIndirect(target)
    const distance = target.getSceneObject().getTransform().getWorldPosition().distance(this.startView.position)
    let error = ""
    try {
      await this.ik.trigger(target, hand)
    } catch (e) {
      error = String(e)
    }
    for (let i = 0; i < 3; i++) await nextFrame()
    if (typeof offStart === "function") offStart()
    if (typeof offEnd === "function") offEnd()
    const ok = started && ended
    print(
      `[WT-PINCH] ${name} hand=${hand} indirect=${indirect} distance=${distance.toFixed(1)}cm start=${started} end=${ended} ` +
        `phase ${before} -> ${this.lens.snapshot().phase}${error ? " error=" + error : ""}`
    )
    await this.restoreView()
    return ok
  }

  /**
   * Moves 30 cm to the right of the current view, pinches the round's evidence clue and
   * goes back. Returns whether the game counted it (the evidence total went up).
   */
  async markEvidence(
    round: number,
    hand: Hand = "right",
    expectCounted: boolean = true,
    side: "right" | "left" = "right"
  ): Promise<boolean> {
    const home = this.startView
    const before = this.lens.snapshot().evidence
    const local = this.lens.main.worldToLocal(home.position)
    await this.moveView(this.pose(new vec3(local.x + (side === "right" ? 30 : -30), local.y, local.z)))
    await this.pinch(`evidenceR${round}`, hand)
    await this.moveView(home)
    const counted = this.lens.snapshot().evidence > before
    if (expectCounted) {
      this.checks.that(counted, `round ${round}: pinching the clue from 30 cm to the ${side} marks evidence`)
    }
    if (counted) {
      this.expectedScore += POINTS.evidence
      this.expectedEvidence++
    }
    return counted
  }

  /** The verdict page after an accusation: checks its text, then pinches Next to the score screen. */
  async passVerdict(accused: General, hand: Hand): Promise<void> {
    await this.waitPhase("verdict", 3, 5000)
    const expected = accused === "rao" ? VERDICT.win : VERDICT.lose
    this.checks.equal(this.lens.liveText("endDialog"), expected, "verdict page before the score")
    await this.choose("resultNextButton", hand)
    await this.waitPhase("end", 3, 5000)
  }

  /**
   * Moves 30 cm to the right of the start, pinches the round 2 saboteur and goes back.
   * Returns whether the game counted it (the score went up by the saboteur's points).
   */
  async markSaboteur(side: "right" | "left" = "right", hand: Hand = "right"): Promise<boolean> {
    const home = this.startView
    const before = this.lens.snapshot().saboteurFound
    const local = this.lens.main.worldToLocal(home.position)
    await this.moveView(this.pose(new vec3(local.x + (side === "right" ? 30 : -30), local.y, local.z)))
    await this.pinch("saboteurR2", hand)
    await this.moveView(home)
    const counted = this.lens.snapshot().saboteurFound && !before
    if (counted) this.expectedScore += POINTS.saboteur
    return counted
  }

  /**
   * From the score screen to the Play again screen: checks and pinches Next through the
   * three recap pages (one per round, explaining each clue).
   */
  async throughRecap(hand: Hand): Promise<void> {
    await this.waitPhase("end", 3, 5000)
    for (let page = 0; page < ROUNDS.length; page++) {
      await this.choose("resultNextButton", hand)
      await this.waitPhase("recap", 3, 5000)
      const text = this.lens.liveText("endDialog")
      this.checks.equal(text, `${RECAP_TITLES[page]}|${ROUNDS[page].recap}`, `recap page ${page + 1}`)
      this.checks.equal(this.lens.liveText("resultNextButton"), NEXT_LABEL, `recap page ${page + 1} has Next`)
      if (page < ROUNDS.length - 1) continue
    }
    await this.choose("resultNextButton", hand)
    await this.waitPhase("final", 3, 5000)
  }

  /** A pinch that the game must act on; counted for the reliability numbers. */
  async choose(name: string, hand: Hand): Promise<void> {
    this.pinchAttempts++
    await this.ensureInteractor()
    this.checks.that(
      this.ik[hand].isIndirect(this.lens.interactable(name)),
      `${name} is pinched at a distance, not by reaching`
    )
    const ok = await this.pinch(name, hand)
    if (ok) this.pinchSuccesses++
    if (!this.checks.that(ok, `first-attempt ${hand}-hand distance pinch on ${name} registered`)) {
      throw new Error(`cannot continue: pinch on ${name} (${hand}) did not register`)
    }
  }

  private async ensureInteractor(): Promise<void> {
    if (this.ik) return
    this.ik = new IKBodyInteractor()
    await sleep(1500)
  }

  /** Screen rectangle [minX, maxX, minY, maxY] of world points in the user's view. */
  screenRect(points: vec3[]): number[] {
    const p = points.map((point) => this.project(point))
    const xs = p.map((q) => (q.depth > 0 ? q.x : 99))
    const ys = p.map((q) => (q.depth > 0 ? q.y : 99))
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  }

  /** The largest screen value of any corner of the named elements; at most 1 is fully visible. */
  largestEdge(names: string[]): number {
    let max = 0
    for (const e of this.shownViews(names)) max = Math.max(max, ...this.screenRect(e.worldCorners).map((v) => Math.abs(v)))
    return max
  }

  shownViews(names: string[]) {
    return this.lens.snapshot().elements.filter((e) => names.indexOf(e.id) >= 0 && e.visible)
  }

  /** Board, soldiers, generals or counter pieces that one of the named elements draws over. */
  covered(names: string[]): string[] {
    const things: {name: string; area: number[]}[] = []
    for (const visual of visualsUnder(this.lens.boardContent())) {
      things.push({name: visual.getSceneObject().name, area: this.screenRect(aabbCorners(visual))})
    }
    for (const e of this.shownViews(["statusLine"])) {
      things.push({name: e.id, area: this.screenRect(e.worldCorners)})
    }
    const hits: string[] = []
    for (const panel of this.shownViews(names)) {
      const a = this.screenRect(panel.worldCorners)
      for (const thing of things) {
        const b = thing.area
        if (a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3] && hits.indexOf(thing.name) < 0) {
          hits.push(thing.name)
        }
      }
    }
    return hits
  }

  /** Clue pieces of the current round with a shown element between them and the user's eye. */
  cluesBehindUI(): string[] {
    const eye = this.startView.position
    const hidden: string[] = []
    for (const id of this.lens.shownClueParts()) {
      const visual = this.lens.object(id)!.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
      const points = aabbCorners(visual)
      for (const element of this.lens.snapshot().elements.filter((e) => e.visible)) {
        if (points.some((p) => crossesQuad(eye, p, element.worldCorners))) hidden.push(`${element.id} over ${id}`)
      }
    }
    return hidden
  }

  /** Camera pose at a board-local eye, looking at a board-local point. */
  pose(eyeLocal: vec3, lookLocal: vec3 = LOOK_AT): ViewPose {
    const position = this.lens.main.localToWorld(eyeLocal)
    const back = position.sub(this.lens.main.localToWorld(lookLocal)).normalize()
    return {position, rotation: quat.lookAt(back, vec3.up())}
  }

  /**
   * Moves the user to a new pose; later pinches and projections use it. The
   * preview's head tracking is switched off, or it would put the camera back on
   * the next frame.
   */
  async moveView(view: ViewPose): Promise<void> {
    const camera = this.lens.camera.getSceneObject()
    const tracking = camera.getComponent("Component.DeviceTracking") as DeviceTracking
    if (!tracking) throw new Error("camera has no DeviceTracking to suspend")
    tracking.enabled = false
    this.startView = view
    await this.restoreView()
  }

  /** The arm interactor turns the head toward its target; put the user's view back. */
  async restoreView(): Promise<void> {
    if (this.ik) (this.ik as any)._headController = new (this.headControllerClass())()
    const t = this.lens.camera.getTransform()
    t.setWorldPosition(this.startView.position)
    t.setWorldRotation(this.startView.rotation)
    await nextFrame()
    await nextFrame()
  }

  private headControllerClass(): any {
    return (this.ik as any)._headController.constructor
  }

  /**
   * Plays one game from the start screen to the accusation with the given orders,
   * pinching Begin and every Next on the way.
   */
  async playRounds(
    orders: General[],
    hands: Hand[],
    onInvestigation?: (round: number, soldiersBefore: number) => Promise<void>,
    onChosen?: (round: number) => Promise<void>,
    onResult?: (round: number) => void | Promise<void>,
    onClaim?: (round: number, claim: number) => Promise<void>,
    onNextRound?: (round: number) => Promise<void>
  ): Promise<number> {
    let soldiers = START_SOLDIERS
    this.expectedScore = 0
    this.expectedEvidence = 0
    this.previousOrder = null
    if (this.lens.snapshot().phase === "opening") await this.passStart(hands[0])
    for (let round = 1; round <= 3; round++) {
      if (round > 1) {
        for (const phase of ["reaction1", "reaction2"] as Phase[]) {
          await this.waitPhase(phase, round, 8000)
          await this.choose("claimNextButton", hands[round - 1])
        }
      }
      for (const claim of [1, 2]) {
        await this.waitPhase(claim === 1 ? "claim1" : "claim2", round, 8000)
        if (onClaim) await onClaim(round, claim)
        await this.choose("claimNextButton", hands[round - 1])
      }
      await this.waitPhase("investigation", round)
      this.checks.equal(this.lens.snapshot().soldierCount, soldiers, `soldiers entering round ${round}`)
      this.checks.equal(this.lens.visibleFigures().length, soldiers, `soldier figures entering round ${round}`)
      if (onInvestigation) await onInvestigation(round, soldiers)
      if (this.autoEvidence) await this.markEvidence(round)
      const choice = orders[round - 1]
      await this.choose(bannerName(choice), hands[round - 1])
      this.previousOrder = choice
      this.checks.equal(this.lens.snapshot().lastChoice, choice, `round ${round} recorded choice`)
      const good = choice === ROUNDS[round - 1].correct
      if (!good) soldiers -= LOSS_PER_BAD_ORDER
      else this.expectedScore += POINTS.safeOrder
      const expected = soldiers
      const expectedScore = this.expectedScore
      // Watch for the result while the caller's extra checks run.
      const result = this.waitPhase("result", round, 8000).then(() => {
        this.checks.equal(this.lens.snapshot().soldierCount, expected, `soldiers after round ${round}`)
        this.checks.equal(
          this.lens.liveText("statusLine"),
          statusText(expected, this.expectedEvidence, expectedScore),
          `status line after round ${round}`
        )
        this.checks.equal(
          this.lens.liveText("narrationPanel"),
          good ? ROUNDS[round - 1].goodLine : ROUNDS[round - 1].badLine,
          `result line of round ${round}`
        )
        this.checks.equal(this.lens.visibleFigures().length, expected, `soldier figures after round ${round}`)
        const enemies = !good && ROUNDS[round - 1].enemies
        this.checks.equal(this.lens.ambushCount(), enemies ? 3 : 0, `enemies present in round ${round} result`)
      })
      await Promise.all([result, onChosen ? onChosen(round) : Promise.resolve()])
      if (onResult) await onResult(round)
      await this.choose("resultNextButton", hands[round - 1])
      if (onNextRound && round < 3) await onNextRound(round + 1)
    }
    await this.waitPhase("accusation", 3, 5000)
    return soldiers
  }

  /** Normalised device coordinates from the starting view; |x| and |y| <= 1 is inside. */
  project(world: vec3): {x: number; y: number; depth: number} {
    const local = this.startView.rotation.invert().multiplyVec3(world.sub(this.startView.position))
    const depth = -local.z
    const tanV = Math.tan(this.lens.camera.fov / 2)
    return {
      x: local.x / depth / (tanV * this.lens.camera.aspect),
      y: local.y / depth / tanV,
      depth
    }
  }

  allFigureNames(): string[] {
    return ALLY_NAMES.concat(["raoFigure", "meeraFigure"])
  }
}

/** True when the segment from eye to point passes through the quad. */
export function crossesQuad(eye: vec3, point: vec3, quad: vec3[]): boolean {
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

export function aabbCorners(visual: RenderMeshVisual): vec3[] {
  const a = visual.worldAabbMin()
  const b = visual.worldAabbMax()
  const corners: vec3[] = []
  for (const x of [a.x, b.x]) {
    for (const y of [a.y, b.y]) {
      for (const z of [a.z, b.z]) corners.push(new vec3(x, y, z))
    }
  }
  return corners
}
