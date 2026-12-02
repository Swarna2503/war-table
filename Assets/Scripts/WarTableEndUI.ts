/**
 * WarTableEndUI
 * Owns: the end dialog (title and one-line explanation) and the "Play again" button.
 * Inputs: two scene-authored roots and text sizes; copy arrives through showEnd.
 * Must not: hold game rules, timers or phases, or move, scale or toggle a root.
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Plate, PinchButton, resolveSize, TEXT_LIGHT} from "./UIKitHelpers"
import {ElementView} from "./WarTableContracts"
import {VIEW_FOLLOW} from "./WarTableLayout"

const DIALOG_WIDTH_CM = 46
const DIALOG_HEIGHT_CM = 15.4
const COLUMN_WIDTH_CM = 44
const TITLE_ROW_CM = 3.8
const BODY_ROW_CM = 10.8
const ROW_GAP_CM = 0.4
const BUTTON_WIDTH_CM = 22
const BUTTON_HEIGHT_CM = 6.4
const PLAY_AGAIN_LABEL = "Play again"

@component
export class WarTableEndUI extends BaseScriptComponent {
  @input
  @allowUndefined
  endRoot: SceneObject

  @input
  @allowUndefined
  playAgainRoot: SceneObject

  @input
  titleTextSize: number = 125

  @input
  bodyTextSize: number = 108

  @input
  buttonTextSize: number = 115

  private readonly onPlayAgainEvent: Event<void> = new Event<void>()
  /** Emits at most once per showEnd. */
  public readonly onPlayAgain: PublicApi<void> = this.onPlayAgainEvent.publicApi()

  private shown: boolean = false
  private bodySize: number = 108
  private title: string = ""
  private explanation: string = ""
  private withPlayAgain: boolean = false

  private dialog: Plate | null = null
  private titleText: Text | null = null
  private explanationText: Text | null = null
  private playAgainButton: PinchButton | null = null

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  /** Shows the dialog with the given copy, and a fresh "Play again" button when asked. */
  public showEnd(title: string, explanation: string, withPlayAgain: boolean): void {
    this.shown = true
    this.title = title
    this.explanation = explanation
    this.withPlayAgain = withPlayAgain
    this.render()
  }

  public hideAll(): void {
    this.shown = false
    this.render()
  }

  /** Empty before build; afterwards the dialog then the button, hidden ones included. */
  public getElementViews(): ElementView[] {
    if (!this.dialog || !this.playAgainButton) {
      return []
    }
    return [this.dialog.view(this.title + "\n" + this.explanation), this.playAgainButton.view()]
  }

  private build(): void {
    const missing: string[] = []
    if (!this.endRoot) {
      missing.push("endRoot")
    }
    if (!this.playAgainRoot) {
      missing.push("playAgainRoot")
    }
    if (missing.length > 0) {
      print("[WarTable] WarTableEndUI: missing input " + missing.join(", ") + "; UI not built.")
      return
    }

    const titleSize = resolveSize(this.titleTextSize, 125)
    const bodySize = resolveSize(this.bodyTextSize, 108)
    this.bodySize = bodySize
    const buttonSize = resolveSize(this.buttonTextSize, 115)

    this.dialog = new Plate(this.endRoot, "endDialog", DIALOG_WIDTH_CM, DIALOG_HEIGHT_CM)
    const texts = this.dialog.addTextColumn(
      COLUMN_WIDTH_CM,
      [
        {height: TITLE_ROW_CM, size: titleSize, color: TEXT_LIGHT},
        {height: BODY_ROW_CM, size: bodySize, color: TEXT_LIGHT, wrap: true}
      ],
      ROW_GAP_CM
    )
    this.titleText = texts[0]
    this.explanationText = texts[1]

    this.playAgainButton = new PinchButton(
      this.playAgainRoot,
      "playAgainButton",
      BUTTON_WIDTH_CM,
      BUTTON_HEIGHT_CM,
      buttonSize,
      TEXT_LIGHT,
      () => this.onPlayAgainEvent.invoke()
    )
    this.playAgainButton.setText(PLAY_AGAIN_LABEL)
    // The end screen appears in front of the view, over the board.
    this.dialog.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.playAgainButton.drawOnTop(VIEW_FOLLOW.renderOrder)

    this.render()
  }

  /** Applies the recorded state. Only showEnd, hideAll and build call this, so show() re-arms the button once. */
  private render(): void {
    if (!this.dialog || !this.titleText || !this.explanationText || !this.playAgainButton) {
      return
    }
    if (!this.shown) {
      this.dialog.setVisible(false)
      this.playAgainButton.hide()
      return
    }
    this.titleText.text = this.title
    this.explanationText.text = this.explanation
    // The score breakdown has up to 8 short lines: smaller letters keep it inside the panel.
    const lines = this.explanation.split("\n").length
    this.explanationText.size = Math.round(this.bodySize * (lines > 4 ? 5.4 / lines : 1))
    this.dialog.setVisible(true)
    if (this.withPlayAgain) {
      this.playAgainButton.show()
    } else {
      this.playAgainButton.hide()
    }
  }
}
