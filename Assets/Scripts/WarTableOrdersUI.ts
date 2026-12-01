/**
 * WarTableOrdersUI
 * Owns: the two order banners and the two accusation buttons (passive view, reports pinches).
 * Inputs: four scene-authored roots, the general colours and the label text sizes.
 * Must not: hold game rules, timers or phases, or move, rotate, scale or toggle a root.
 */

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {MEERA_BLUE, PinchButton, RAO_YELLOW, resolveColor, resolveSize} from "./UIKitHelpers"
import {ElementView, GeneralId} from "./WarTableContracts"
import {VIEW_FOLLOW} from "./WarTableLayout"

const BUTTON_WIDTH_CM = 17
const BUTTON_HEIGHT_CM = 8.6
const RAO_NAME = "Rao\nBold veteran"
const MEERA_NAME = "Meera\nCareful strategist"

type OrdersMode = "hidden" | "orders" | "accusation"

interface OrdersElements {
  raoBanner: PinchButton
  meeraBanner: PinchButton
  accuseRaoButton: PinchButton
  accuseMeeraButton: PinchButton
}

@component
export class WarTableOrdersUI extends BaseScriptComponent {
  @input
  @allowUndefined
  raoOrderRoot: SceneObject

  @input
  @allowUndefined
  meeraOrderRoot: SceneObject

  @input
  @allowUndefined
  accuseRaoRoot: SceneObject

  @input
  @allowUndefined
  accuseMeeraRoot: SceneObject

  @input("vec4", "{1.0, 0.84, 0.2, 1.0}")
  @widget(new ColorWidget())
  raoColor: vec4

  @input("vec4", "{0.58, 0.82, 1.0, 1.0}")
  @widget(new ColorWidget())
  meeraColor: vec4

  @input
  bannerTextSize: number = 110

  @input
  accuseTextSize: number = 125

  private readonly orderPinchedEvent = new Event<{general: GeneralId}>()
  public readonly onOrderPinched: PublicApi<{general: GeneralId}> = this.orderPinchedEvent.publicApi()

  private readonly accusePinchedEvent = new Event<{general: GeneralId}>()
  public readonly onAccusePinched: PublicApi<{general: GeneralId}> = this.accusePinchedEvent.publicApi()

  private elements: OrdersElements | null = null
  private mode: OrdersMode = "hidden"
  private raoOrder: string = ""
  private meeraOrder: string = ""
  private lockedGeneral: GeneralId | null = null
  /** One choice per showOrders() / showAccusation(), across both buttons of the pair. */
  private orderChosen: boolean = false
  private accusationChosen: boolean = false

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  /** Shows both banners fresh with new orders and hides the accusation buttons. */
  public showOrders(raoOrder: string, meeraOrder: string): void {
    this.mode = "orders"
    this.raoOrder = raoOrder
    this.meeraOrder = meeraOrder
    this.lockedGeneral = null
    this.orderChosen = false
    this.render()
  }

  /** Keeps the chosen banner visible and highlighted, and hides everything else. */
  public lockOrder(general: GeneralId): void {
    this.mode = "orders"
    this.lockedGeneral = general
    this.orderChosen = true
    this.render()
  }

  /** Shows both accusation buttons fresh and hides the banners. */
  public showAccusation(): void {
    this.mode = "accusation"
    this.accusationChosen = false
    this.render()
  }

  /** Dims both accusation buttons until the proof is in; they still report pinches. */
  public setAccusationEnabled(enabled: boolean): void {
    if (!this.elements) {
      return
    }
    this.elements.accuseRaoButton.setDimmed(!enabled)
    this.elements.accuseMeeraButton.setDimmed(!enabled)
  }

  /** After a pinch the game refused, the buttons report the next pinch. */
  public rearmAccusation(): void {
    this.accusationChosen = false
    if (this.elements) {
      this.elements.accuseRaoButton.rearm()
      this.elements.accuseMeeraButton.rearm()
    }
  }

  public hideAll(): void {
    this.mode = "hidden"
    this.render()
  }

  public getElementViews(): ElementView[] {
    const elements = this.elements
    if (!elements) {
      return []
    }
    return [
      elements.raoBanner.view(),
      elements.meeraBanner.view(),
      elements.accuseRaoButton.view(),
      elements.accuseMeeraButton.view()
    ]
  }

  private build(): void {
    const missing: string[] = []
    if (!this.raoOrderRoot) missing.push("raoOrderRoot")
    if (!this.meeraOrderRoot) missing.push("meeraOrderRoot")
    if (!this.accuseRaoRoot) missing.push("accuseRaoRoot")
    if (!this.accuseMeeraRoot) missing.push("accuseMeeraRoot")
    if (missing.length > 0) {
      print("[WarTable] WarTableOrdersUI error: missing input " + missing.join(", ") + "; UI not built.")
      return
    }

    const raoColor = resolveColor(this.raoColor, RAO_YELLOW)
    const meeraColor = resolveColor(this.meeraColor, MEERA_BLUE)
    const bannerSize = resolveSize(this.bannerTextSize, 110)
    const accuseSize = resolveSize(this.accuseTextSize, 125)
    const create = (root: SceneObject, id: string, textSize: number, color: vec4, onPinch: () => void) =>
      new PinchButton(root, id, BUTTON_WIDTH_CM, BUTTON_HEIGHT_CM, textSize, color, onPinch)

    this.elements = {
      raoBanner: create(this.raoOrderRoot, "raoBanner", bannerSize, raoColor, () => this.chooseOrder("rao")),
      meeraBanner: create(this.meeraOrderRoot, "meeraBanner", bannerSize, meeraColor, () =>
        this.chooseOrder("meera")
      ),
      accuseRaoButton: create(this.accuseRaoRoot, "accuseRaoButton", accuseSize, raoColor, () =>
        this.chooseAccused("rao")
      ),
      accuseMeeraButton: create(this.accuseMeeraRoot, "accuseMeeraButton", accuseSize, meeraColor, () =>
        this.chooseAccused("meera")
      )
    }
    this.elements.accuseRaoButton.setText(RAO_NAME)
    this.elements.accuseMeeraButton.setText(MEERA_NAME)
    // The accusation appears in front of the view, over the board.
    this.elements.accuseRaoButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.elements.accuseMeeraButton.drawOnTop(VIEW_FOLLOW.renderOrder)
    this.render()
  }

  /** Applies the recorded state. Called only by build() and by methods that set a full new state. */
  private render(): void {
    const elements = this.elements
    if (!elements) {
      return
    }
    const {raoBanner, meeraBanner, accuseRaoButton, accuseMeeraButton} = elements

    if (this.mode === "orders") {
      raoBanner.setText(RAO_NAME + "\n" + this.raoOrder)
      meeraBanner.setText(MEERA_NAME + "\n" + this.meeraOrder)
      if (this.lockedGeneral === null) {
        raoBanner.show()
        meeraBanner.show()
      } else {
        const chosen = this.lockedGeneral === "rao" ? raoBanner : meeraBanner
        const other = this.lockedGeneral === "rao" ? meeraBanner : raoBanner
        other.hide()
        chosen.lock()
      }
    } else {
      raoBanner.hide()
      meeraBanner.hide()
    }

    if (this.mode === "accusation") {
      accuseRaoButton.show()
      accuseMeeraButton.show()
    } else {
      accuseRaoButton.hide()
      accuseMeeraButton.hide()
    }
  }

  private chooseOrder(general: GeneralId): void {
    if (this.mode !== "orders" || this.orderChosen) {
      return
    }
    // Latch first: listeners call lockOrder() or hideAll() from inside invoke().
    this.orderChosen = true
    this.orderPinchedEvent.invoke({general: general})
  }

  private chooseAccused(general: GeneralId): void {
    if (this.mode !== "accusation" || this.accusationChosen) {
      return
    }
    this.accusationChosen = true
    this.accusePinchedEvent.invoke({general: general})
  }
}
