/**
 * WarTableNarrationUI
 * Owns: the narration panel, the small round label, the general's claim panel (one shared message slot)
 *   and the soldier counter.
 * Inputs: three scene-authored roots, the two general colours and two text sizes.
 * Must not: hold game rules, timers or phases, or move or toggle its roots.
 */

import {ElementView, GeneralId, LOG_PREFIX} from "./WarTableContracts"
import {MEERA_BLUE, Plate, RAO_YELLOW, TEXT_LIGHT, resolveColor, resolveSize} from "./UIKitHelpers"
import {BUBBLE, STATUS_FOLLOW, VIEW_FOLLOW} from "./WarTableLayout"
import {statusLine} from "./WarTableRules"

type Message = "none" | "narration" | "roundLabel" | "claim"

const MESSAGE_WIDTH_CM = 50
const MESSAGE_HEIGHT_CM = 9.6
/** Wide enough for the longest one-line narration at full size. */
const MESSAGE_TEXT_WIDTH_CM = 49
/** Backing for text broken onto two short lines: the claims and the order prompt. */
const TWO_LINE_WIDTH_CM = 32
const TWO_LINE_TEXT_WIDTH_CM = 31
const TWO_LINE_NARRATION_HEIGHT_CM = 6.6
/** The claim is a speech bubble: narrow enough for the +-16 degree view, so its text is a little smaller. */
const CLAIM_WIDTH_CM = BUBBLE.widthCm
const CLAIM_TEXT_WIDTH_CM = BUBBLE.widthCm - 1.2
const CLAIM_HEIGHT_CM = BUBBLE.heightCm
const CLAIM_NAME_ROW_CM = 3.2
const CLAIM_SENTENCE_ROW_CM = 6.6
const CLAIM_TEXT_SIZE = 92
const TAIL_BASE_WIDTH_CM = 4
const SHORT_NARRATION_HEIGHT_CM = 4.6
const SHORT_NARRATION_MAX_CHARS = 40
const ROUND_LABEL_WIDTH_CM = 17
const ROUND_LABEL_HEIGHT_CM = 3
const ROUND_LABEL_TEXT_SIZE = 68
const COUNTER_WIDTH_CM = STATUS_FOLLOW.widthCm
const COUNTER_HEIGHT_CM = STATUS_FOLLOW.heightCm
const COUNTER_TEXT_WIDTH_CM = STATUS_FOLLOW.widthCm - 0.6
/** Taller than the plate so vertical shrink never reduces the single centred line. */
const COUNTER_TEXT_HEIGHT_CM = 3.4
const COUNTER_TEXT_SIZE = 99

@component
export class WarTableNarrationUI extends BaseScriptComponent {
  @input
  @allowUndefined
  narrationRoot: SceneObject

  @input
  @allowUndefined
  claimRoot: SceneObject

  @input
  @allowUndefined
  counterRoot: SceneObject

  @input("vec4", "{1.0, 0.84, 0.2, 1.0}")
  @widget(new ColorWidget())
  raoColor: vec4

  @input("vec4", "{0.58, 0.82, 1.0, 1.0}")
  @widget(new ColorWidget())
  meeraColor: vec4

  @input
  narrationTextSize: number = 108

  @input
  counterTextSize: number = COUNTER_TEXT_SIZE

  private message: Message = "none"
  private narration: string = ""
  private roundText: string = ""
  private claimGeneral: GeneralId = "rao"
  private claimSentence: string = ""
  private hasClaim: boolean = false
  private soldierCount: number = 12
  private evidenceCount: number = 0
  private score: number = 0
  private counterVisible: boolean = false

  private built: boolean = false
  private narrationPlate: Plate
  private narrationLabel: Text
  private roundPlate: Plate
  private roundTextLabel: Text
  private claimPlate: Plate
  private claimNameLabel: Text
  private claimSentenceLabel: Text
  private counterPlate: Plate
  private counterLabel: Text

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  public showNarration(text: string): void {
    this.message = "narration"
    this.narration = text
    this.render()
  }

  /** The small "Round N of 3" label, in the narration slot. */
  public showRoundLabel(text: string): void {
    this.message = "roundLabel"
    this.roundText = text
    this.render()
  }

  public showClaim(general: GeneralId, sentence: string): void {
    this.message = "claim"
    this.claimGeneral = general
    this.claimSentence = sentence
    this.hasClaim = true
    this.render()
  }

  /** Who is speaking in the bubble (the last claim shown). */
  public getClaimGeneral(): GeneralId {
    return this.claimGeneral
  }

  /** Hides narration, round label and claim; the counter is left as it is. */
  public hideMessage(): void {
    this.message = "none"
    this.render()
  }

  /** Updates the top line's numbers only; visibility is controlled by setStatusVisible. */
  public setStatus(soldiers: number, evidence: number, score: number): void {
    this.soldierCount = soldiers
    this.evidenceCount = evidence
    this.score = score
    this.render()
  }

  public setStatusVisible(visible: boolean): void {
    this.counterVisible = visible
    this.render()
  }

  public hideAll(): void {
    this.message = "none"
    this.counterVisible = false
    this.render()
  }

  /** Empty before build; afterwards narration panel, round label, claim panel, soldier counter. */
  public getElementViews(): ElementView[] {
    if (!this.built) {
      return []
    }
    return [
      this.narrationPlate.view(this.narration),
      this.roundPlate.view(this.roundText),
      this.claimPlate.view(this.claimText()),
      this.counterPlate.view(this.counterText())
    ]
  }

  private build(): void {
    const missing: string[] = []
    if (!this.narrationRoot) {
      missing.push("narrationRoot")
    }
    if (!this.claimRoot) {
      missing.push("claimRoot")
    }
    if (!this.counterRoot) {
      missing.push("counterRoot")
    }
    if (missing.length > 0) {
      print(LOG_PREFIX + " ERROR WarTableNarrationUI not built, missing input: " + missing.join(", "))
      return
    }

    const messageSize = resolveSize(this.narrationTextSize, 108)
    const counterSize = resolveSize(this.counterTextSize, COUNTER_TEXT_SIZE)

    this.narrationPlate = new Plate(this.narrationRoot, "narrationPanel", MESSAGE_WIDTH_CM, MESSAGE_HEIGHT_CM)
    this.narrationLabel = this.narrationPlate.addText(MESSAGE_TEXT_WIDTH_CM, 9.2, messageSize, TEXT_LIGHT, {
      wrap: true
    })
    // Results and the question are shown in front of the view, over the board.
    this.narrationPlate.drawOnTop(VIEW_FOLLOW.renderOrder)

    this.roundPlate = new Plate(this.narrationRoot, "roundLabel", ROUND_LABEL_WIDTH_CM, ROUND_LABEL_HEIGHT_CM)
    this.roundTextLabel = this.roundPlate.addText(
      ROUND_LABEL_WIDTH_CM - 0.4,
      ROUND_LABEL_HEIGHT_CM + 0.6,
      ROUND_LABEL_TEXT_SIZE,
      TEXT_LIGHT
    )

    this.claimPlate = new Plate(this.claimRoot, "claimPanel", CLAIM_WIDTH_CM, CLAIM_HEIGHT_CM)
    const claimSize = Math.min(messageSize, CLAIM_TEXT_SIZE)
    const claimRows = this.claimPlate.addTextColumn(
      CLAIM_TEXT_WIDTH_CM,
      [
        // The name colour is replaced by the speaking general's colour on each render.
        {height: CLAIM_NAME_ROW_CM, size: claimSize, color: resolveColor(this.raoColor, RAO_YELLOW)},
        {height: CLAIM_SENTENCE_ROW_CM, size: claimSize, color: TEXT_LIGHT, wrap: true}
      ],
      0
    )
    this.claimPlate.addTail(BUBBLE.tailCm, TAIL_BASE_WIDTH_CM)
    this.claimPlate.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.claimNameLabel = claimRows[0]
    this.claimSentenceLabel = claimRows[1]

    this.counterPlate = new Plate(this.counterRoot, "statusLine", COUNTER_WIDTH_CM, COUNTER_HEIGHT_CM)
    this.counterLabel = this.counterPlate.addText(
      COUNTER_TEXT_WIDTH_CM,
      COUNTER_TEXT_HEIGHT_CM,
      counterSize,
      TEXT_LIGHT
    )
    // It rides at the top edge of the view, over the board.
    this.counterPlate.drawOnTop(VIEW_FOLLOW.renderOrder)

    this.built = true
    this.render()
  }

  private render(): void {
    if (!this.built) {
      return
    }

    this.narrationLabel.text = this.narration
    if (this.narration.indexOf("\n") >= 0) {
      this.narrationPlate.setSize(TWO_LINE_WIDTH_CM, TWO_LINE_NARRATION_HEIGHT_CM)
    } else {
      this.narrationPlate.setSize(
        MESSAGE_WIDTH_CM,
        this.narration.length <= SHORT_NARRATION_MAX_CHARS ? SHORT_NARRATION_HEIGHT_CM : MESSAGE_HEIGHT_CM
      )
    }
    this.narrationPlate.setVisible(this.message === "narration")

    this.roundTextLabel.text = this.roundText
    this.roundPlate.setVisible(this.message === "roundLabel")

    if (this.hasClaim) {
      this.claimNameLabel.textFill.color =
        this.claimGeneral === "rao"
          ? resolveColor(this.raoColor, RAO_YELLOW)
          : resolveColor(this.meeraColor, MEERA_BLUE)
      this.claimNameLabel.text = this.generalName(this.claimGeneral)
      this.claimSentenceLabel.text = this.claimSentence
      this.claimPlate.setTailX(BUBBLE.slots[this.claimGeneral].tailX)
    }
    this.claimPlate.setVisible(this.message === "claim")

    this.counterLabel.text = this.counterText()
    this.counterPlate.setVisible(this.counterVisible)
  }

  private generalName(general: GeneralId): string {
    return general === "rao" ? "Rao" : "Meera"
  }

  private claimText(): string {
    return this.hasClaim ? this.generalName(this.claimGeneral) + "\n" + this.claimSentence : ""
  }

  private counterText(): string {
    return statusLine(this.soldierCount, this.evidenceCount, this.score)
  }
}
