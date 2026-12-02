/**
 * WarTablePromptUI
 * Owns: the start screen with Begin, and the Next buttons under claims and
 *   results. Creates its own surface roots; the owner places them.
 * Inputs: the object to hang the roots from.
 * Must not: hold game rules, timers or phases, or move a root.
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import {PinchButton, Plate, TEXT_LIGHT} from "./UIKitHelpers"
import {ElementView, PromptView} from "./WarTableContracts"
import {VIEW_FOLLOW} from "./WarTableLayout"
import {BEGIN_LABEL, NEXT_LABEL, START_LINES, START_NOTE, STORY_LINES} from "./WarTableRules"

const START_WIDTH_CM = 44
const START_HEIGHT_CM = 14.6
const START_TEXT_WIDTH_CM = 42
const LINE_ROW_CM = 2.6
const LINE_SIZE = 88
const NOTE_ROW_CM = 2.2
const NOTE_SIZE = 64
const ROW_GAP_CM = 0.2
const BEGIN_WIDTH_CM = 16
const NEXT_WIDTH_CM = 10
const BUTTON_HEIGHT_CM = 5
const RESULT_NEXT_HEIGHT_CM = 4.8
const BUTTON_TEXT_SIZE = 110
const TOAST_WIDTH_CM = 19
const TOAST_HEIGHT_CM = 3.8
const TOAST_TEXT_SIZE = 96
/** The one-time hint is two lines, so its plate is taller. */
const HINT_WIDTH_CM = 26
const HINT_HEIGHT_CM = 5.4
const RECENTER_WIDTH_CM = 9.5
const RECENTER_HEIGHT_CM = 4
const RECENTER_TEXT_SIZE = 78
const RECENTER_LABEL = "Recenter"
const CONFIRM_WIDTH_CM = 20
const CONFIRM_HEIGHT_CM = 6
const CONFIRM_TEXT_SIZE = 90

export class WarTablePromptUI implements PromptView {
  readonly startRoot: SceneObject
  readonly beginRoot: SceneObject
  readonly storyNextRoot: SceneObject
  readonly claimNextRoot: SceneObject
  readonly resultNextRoot: SceneObject
  readonly toastRoot: SceneObject
  readonly recenterRoot: SceneObject
  readonly confirmProceedRoot: SceneObject
  readonly confirmBackRoot: SceneObject

  private readonly beginEvent = new Event<void>()
  public readonly onBegin: PublicApi<void> = this.beginEvent.publicApi()
  private readonly claimNextEvent = new Event<void>()
  public readonly onClaimNext: PublicApi<void> = this.claimNextEvent.publicApi()
  private readonly resultNextEvent = new Event<void>()
  public readonly onResultNext: PublicApi<void> = this.resultNextEvent.publicApi()
  private readonly recenterEvent = new Event<void>()
  /** The small Recenter button beside Begin and beside Play again. */
  public readonly onRecenter: PublicApi<void> = this.recenterEvent.publicApi()
  private readonly confirmEvent = new Event<boolean>()
  /** true: the warning's "go ahead" button; false: its "go back" button. */
  public readonly onConfirm: PublicApi<boolean> = this.confirmEvent.publicApi()

  private readonly startPanel: Plate
  private readonly beginButton: PinchButton
  private readonly storyNextButton: PinchButton
  private startTexts: Text[] = []
  private storyPage = true
  private readonly claimNextButton: PinchButton
  private readonly resultNextButton: PinchButton
  private readonly toastPlate: Plate
  private readonly toastText: Text
  private readonly recenterButton: PinchButton
  private readonly confirmProceedButton: PinchButton
  private readonly confirmBackButton: PinchButton

  /** Call no earlier than OnStartEvent. Everything starts hidden. */
  constructor(parent: SceneObject) {
    this.startRoot = createChildSceneObjectWithParentLayer("startSurface", parent)
    this.beginRoot = createChildSceneObjectWithParentLayer("beginSurface", parent)
    this.storyNextRoot = createChildSceneObjectWithParentLayer("storyNextSurface", parent)
    this.claimNextRoot = createChildSceneObjectWithParentLayer("claimNextSurface", parent)
    this.resultNextRoot = createChildSceneObjectWithParentLayer("resultNextSurface", parent)
    this.toastRoot = createChildSceneObjectWithParentLayer("toastSurface", parent)
    this.recenterRoot = createChildSceneObjectWithParentLayer("recenterSurface", parent)
    this.confirmProceedRoot = createChildSceneObjectWithParentLayer("confirmProceedSurface", parent)
    this.confirmBackRoot = createChildSceneObjectWithParentLayer("confirmBackSurface", parent)

    this.toastPlate = new Plate(this.toastRoot, "evidenceToast", TOAST_WIDTH_CM, TOAST_HEIGHT_CM)
    this.toastText = this.toastPlate.addText(HINT_WIDTH_CM - 0.8, HINT_HEIGHT_CM + 0.6, TOAST_TEXT_SIZE, TEXT_LIGHT)
    this.toastPlate.setVisible(false)

    this.startPanel = new Plate(this.startRoot, "startPanel", START_WIDTH_CM, START_HEIGHT_CM)
    const rows = START_LINES.map(() => ({height: LINE_ROW_CM, size: LINE_SIZE, color: TEXT_LIGHT}))
    rows.push({height: NOTE_ROW_CM, size: NOTE_SIZE, color: TEXT_LIGHT})
    const texts = this.startPanel.addTextColumn(START_TEXT_WIDTH_CM, rows, ROW_GAP_CM)
    this.startTexts = texts
    this.setStartPage(true)

    const button = (root: SceneObject, id: string, width: number, height: number, label: string, onPinch: () => void) => {
      const made = new PinchButton(root, id, width, height, BUTTON_TEXT_SIZE, TEXT_LIGHT, onPinch)
      made.setText(label)
      return made
    }
    this.beginButton = button(this.beginRoot, "beginButton", BEGIN_WIDTH_CM, BUTTON_HEIGHT_CM, BEGIN_LABEL, () =>
      this.beginEvent.invoke()
    )
    this.storyNextButton = button(this.storyNextRoot, "storyNextButton", NEXT_WIDTH_CM, BUTTON_HEIGHT_CM, NEXT_LABEL, () => {
      this.setStartPage(false)
      this.storyNextButton.hide()
      this.beginButton.show()
      this.recenterButton.show()
    })
    this.claimNextButton = button(
      this.claimNextRoot,
      "claimNextButton",
      NEXT_WIDTH_CM,
      BUTTON_HEIGHT_CM,
      NEXT_LABEL,
      () => this.claimNextEvent.invoke()
    )
    this.resultNextButton = button(
      this.resultNextRoot,
      "resultNextButton",
      NEXT_WIDTH_CM,
      RESULT_NEXT_HEIGHT_CM,
      NEXT_LABEL,
      () => this.resultNextEvent.invoke()
    )
    this.recenterButton = new PinchButton(
      this.recenterRoot, "recenterButton", RECENTER_WIDTH_CM, RECENTER_HEIGHT_CM, RECENTER_TEXT_SIZE, TEXT_LIGHT,
      () => this.recenterEvent.invoke()
    )
    this.recenterButton.setText(RECENTER_LABEL)
    this.recenterButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    // The start screen and the result button appear in front of the view, over the board.
    this.confirmProceedButton = new PinchButton(
      this.confirmProceedRoot, "confirmProceedButton", CONFIRM_WIDTH_CM, CONFIRM_HEIGHT_CM, CONFIRM_TEXT_SIZE, TEXT_LIGHT,
      () => this.confirmEvent.invoke(true)
    )
    this.confirmBackButton = new PinchButton(
      this.confirmBackRoot, "confirmBackButton", CONFIRM_WIDTH_CM, CONFIRM_HEIGHT_CM, CONFIRM_TEXT_SIZE, TEXT_LIGHT,
      () => this.confirmEvent.invoke(false)
    )
    this.confirmProceedButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.confirmBackButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.startPanel.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.beginButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.storyNextButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.resultNextButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.claimNextButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.hideAll()
  }

  /** Story page (Next) first, then the instructions page (Begin). */
  private setStartPage(story: boolean): void {
    this.storyPage = story
    const lines = story ? STORY_LINES.concat(["", ""]) : START_LINES.concat([START_NOTE])
    lines.forEach((line, i) => (this.startTexts[i].text = line))
  }

  public showStart(): void {
    this.setStartPage(true)
    this.startPanel.setVisible(true)
    this.beginButton.hide()
    this.recenterButton.hide()
    this.storyNextButton.show()
  }

  /** The Recenter button beside "Play again". */
  public showRecenter(): void {
    this.recenterButton.show()
  }

  /** After the board has been moved, the button reports the next pinch. */
  public rearmRecenter(): void {
    this.recenterButton.rearm()
  }

  public showClaimNext(): void {
    this.claimNextButton.show()
  }

  public showResultNext(): void {
    this.resultNextButton.show()
  }

  /** `big` is for the two-line hint; the short notes keep the small plate. */
  public showToast(text: string, big: boolean = false): void {
    this.toastText.text = text
    this.toastPlate.setSize(big ? HINT_WIDTH_CM : TOAST_WIDTH_CM, big ? HINT_HEIGHT_CM : TOAST_HEIGHT_CM)
    this.toastPlate.setVisible(true)
  }

  public showConfirm(proceedLabel: string, backLabel: string): void {
    this.confirmProceedButton.setText(proceedLabel)
    this.confirmBackButton.setText(backLabel)
    this.confirmProceedButton.show()
    this.confirmBackButton.show()
  }

  public hideToast(): void {
    this.toastPlate.setVisible(false)
  }

  public hideAll(): void {
    this.startPanel.setVisible(false)
    this.beginButton.hide()
    this.storyNextButton.hide()
    this.claimNextButton.hide()
    this.resultNextButton.hide()
    this.recenterButton.hide()
    this.confirmProceedButton.hide()
    this.confirmBackButton.hide()
  }

  public getElementViews(): ElementView[] {
    return [
      this.startPanel.view(this.startTexts.map((t) => t.text).join("\n")),
      this.beginButton.view(),
      this.storyNextButton.view(),
      this.claimNextButton.view(),
      this.resultNextButton.view(),
      this.recenterButton.view(),
      this.confirmProceedButton.view(),
      this.confirmBackButton.view(),
      this.toastPlate.view(this.toastText.text)
    ]
  }
}
