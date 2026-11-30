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
  LOSS_PER_BAD_ORDER,
  OPENING_LINES,
  PROMPT_LINE,
  QUESTION_LINE,
  ROUNDS,
  SECONDS,
  SECONDS_TOLERANCE,
  START_SOLDIERS
} from "./WarTableBrief"
import {Checks} from "./WarTableChecks"
import {ALLY_NAMES, UI_NAMES, WarTableLens} from "./WarTableLens"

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
function expectedElements(snapshot: Snapshot): string[] {
  switch (snapshot.phase) {
    case "opening":
    case "prompt":
      return ["narrationPanel"]
    case "roundLabel":
      return ["roundLabel"]
    case "claim1":
    case "claim2":
      return ["claimPanel"]
    case "investigation":
      return ["meeraBanner", "raoBanner", "soldierCounter"]
    case "movement":
      return [bannerName(snapshot.lastChoice as General), "soldierCounter"].sort()
    case "result":
      return ["narrationPanel", "soldierCounter"]
    case "accusation":
      return ["accuseMeeraButton", "accuseRaoButton", "narrationPanel"]
    case "end":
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
  /** The opening lines seen in the current opening, with the time each appeared. */
  openingLog: {text: string; time: number}[] = []
  /** Called on the first full frame of each phase, before the user's view can change again. */
  onArrive: ((snapshot: Snapshot) => void) | null = null
  /** Called once per phase, a few frames after it began. */
  onSettledPhase: ((snapshot: Snapshot) => void) | null = null
  pinchAttempts = 0
  pinchSuccesses = 0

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
    const local = this.lens.main.worldToLocal(this.startView.position)
    const forward = t.back
    print(
      `[WT-VIEW] start eye local=(${local.x.toFixed(2)},${local.y.toFixed(2)},${local.z.toFixed(2)}) ` +
        `view pitch=${((Math.asin(forward.y) * 180) / Math.PI).toFixed(2)}deg fov=${((this.lens.camera.fov * 180) / Math.PI).toFixed(2)}deg aspect=${this.lens.camera.aspect.toFixed(4)}`
    )
    this.watching = true
    this.script.createEvent("UpdateEvent").bind(() => this.watch())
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
      if (snapshot.phase === "opening") this.openingLog = []
      print(`[WT-PHASE] ${snapshot.phase} round=${snapshot.round} soldiers=${snapshot.soldierCount}`)
      return
    }
    this.framesInPhase++
    if (this.framesInPhase === 1 && this.onArrive) this.onArrive(snapshot)
    if (snapshot.phase === "opening") {
      const text = this.lens.liveText("narrationPanel")
      const latest = this.openingLog[this.openingLog.length - 1]
      if (text && (!latest || latest.text !== text)) this.openingLog.push({text, time: now})
    }
    if (this.framesInPhase < 3) return
    const where = `${snapshot.phase} (round ${snapshot.round})`
    this.checks.equal(this.shownElements(), expectedElements(snapshot), `UI on screen during ${where}`)
    this.checkBoard(snapshot, where)
    if (this.framesInPhase === 5) {
      this.checkCopy(snapshot, where)
      if (this.onSettledPhase) this.onSettledPhase(snapshot)
    }
  }

  /** Only the current round's clue is on the board; none at the opening or end. */
  private checkBoard(snapshot: Snapshot, where: string): void {
    const noClue = snapshot.phase === "opening" || snapshot.phase === "end"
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
        this.checks.that(
          OPENING_LINES.indexOf(text("narrationPanel")) >= 0,
          `opening shows one of its two lines, saw "${text("narrationPanel")}"`
        )
        break
      case "roundLabel":
        expectText("roundLabel", `Round ${snapshot.round} of 3`)
        break
      case "claim1":
        expectText("claimPanel", round.claims[0])
        break
      case "claim2":
        expectText("claimPanel", round.claims[1])
        break
      case "prompt":
        this.checks.that(snapshot.round === 1, `prompt appears only in round 1, saw round ${snapshot.round}`)
        expectText("narrationPanel", PROMPT_LINE)
        break
      case "investigation":
        expectText("raoBanner", round.banners.rao)
        expectText("meeraBanner", round.banners.meera)
        expectText("soldierCounter", `Soldiers: ${snapshot.soldierCount}`)
        break
      case "result":
        expectText("soldierCounter", `Soldiers: ${snapshot.soldierCount}`)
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

  /** Both opening lines, in order, each for its full time. Call once round 1 has begun. */
  checkOpening(label: string, firstWasPartial: boolean = false): void {
    this.checks.equal(
      this.openingLog.map((l) => l.text),
      OPENING_LINES,
      `${label}: opening lines, one after the other`
    )
    const labelStart = this.timeline.filter((r) => r.phase === "roundLabel" && r.round === 1).pop()
    if (this.openingLog.length !== 2 || !labelStart) return
    const first = this.openingLog[1].time - this.openingLog[0].time
    const second = labelStart.start - this.openingLog[1].time
    this.checks.note(`${label}: opening lines lasted ${first.toFixed(2)} s and ${second.toFixed(2)} s`)
    if (!firstWasPartial) {
      this.checks.within(first, SECONDS.openingLine, SECONDS_TOLERANCE, `${label}: first opening line duration`)
    }
    this.checks.within(second, SECONDS.openingLine, SECONDS_TOLERANCE, `${label}: second opening line duration`)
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

  /** Plays one game from the opening to the accusation with the given orders. */
  async playRounds(
    orders: General[],
    hands: Hand[],
    onInvestigation?: (round: number, soldiersBefore: number) => Promise<void>,
    onChosen?: (round: number) => Promise<void>,
    onResult?: (round: number) => void
  ): Promise<number> {
    let soldiers = START_SOLDIERS
    for (let round = 1; round <= 3; round++) {
      await this.waitPhase("investigation", round)
      this.checks.equal(this.lens.snapshot().soldierCount, soldiers, `soldiers entering round ${round}`)
      this.checks.equal(this.lens.visibleFigures().length, soldiers, `soldier figures entering round ${round}`)
      if (onInvestigation) await onInvestigation(round, soldiers)
      const choice = orders[round - 1]
      await this.choose(bannerName(choice), hands[round - 1])
      this.checks.equal(this.lens.snapshot().lastChoice, choice, `round ${round} recorded choice`)
      const good = choice === ROUNDS[round - 1].correct
      if (!good) soldiers -= LOSS_PER_BAD_ORDER
      const expected = soldiers
      // Watch for the result while the caller's extra checks run, so neither can outlast the other.
      const result = this.waitPhase("result", round, 8000).then(() => {
        this.checks.equal(this.lens.snapshot().soldierCount, expected, `soldiers after round ${round}`)
        this.checks.equal(this.lens.liveText("soldierCounter"), `Soldiers: ${expected}`, `counter after round ${round}`)
        this.checks.equal(
          this.lens.liveText("narrationPanel"),
          good ? ROUNDS[round - 1].goodLine : ROUNDS[round - 1].badLine,
          `result line of round ${round}`
        )
        this.checks.equal(this.lens.visibleFigures().length, expected, `soldier figures after round ${round}`)
        const enemies = !good && ROUNDS[round - 1].enemies
        this.checks.equal(this.lens.ambushCount(), enemies ? 3 : 0, `enemies present in round ${round} result`)
        if (onResult) onResult(round)
      })
      await Promise.all([result, onChosen ? onChosen(round) : Promise.resolve()])
    }
    await this.waitPhase("accusation", 3, SECONDS.result * 1000 + 3000)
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
