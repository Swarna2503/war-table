// UIKitHelpers.ts - project-local composition helpers for the War Table UI modules.
// Written against UIKit 4.0.0 / InteractionKit 4.0.0 (Lens Studio 5.25). Non-component module.
// Surfaces are fixed in place: no Frame, no follow, no grab, no icons.
// Additive display: every text colour is light; plates are never relied on for visibility.

import {TargetingMode} from "InteractionKit.lspkg/Core/Interactor/Interactor"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleTypes"
import {ElementView} from "./WarTableContracts"

export const TEXT_LIGHT = new vec4(0.96, 0.97, 0.94, 1)
export const RAO_YELLOW = new vec4(1.0, 0.84, 0.2, 1)
export const MEERA_BLUE = new vec4(0.58, 0.82, 1.0, 1)
const PLATE_FILL = new vec4(0.24, 0.31, 0.42, 0.85)
const PLATE_CORNER_CM = 1.0

/** Depth steps (cm) between stacked transparent layers. */
const CONTENT_Z = 0.1
const BUTTON_RING_Z = 0.1
const BUTTON_LABEL_Z = 0.25

/** A serialized-unset colour input can arrive empty; fall back to the designed colour. */
export function resolveColor(value: vec4 | null | undefined, fallback: vec4): vec4 {
  return value && value.a > 0 && value.r + value.g + value.b > 0.6 ? value : fallback
}

/** A serialized-unset numeric input arrives as 0; fall back to the designed value. */
export function resolveSize(value: number, fallback: number): number {
  return value > 0 ? value : fallback
}

export interface TextOptions {
  /** true wraps onto further lines; false keeps authored lines and shrinks to the width. */
  wrap?: boolean
}

function configureText(
  text: Text,
  width: number,
  height: number,
  size: number,
  color: vec4,
  options?: TextOptions
): void {
  text.text = ""
  text.size = size
  text.textFill.color = color
  text.horizontalAlignment = HorizontalAlignment.Center
  text.verticalAlignment = VerticalAlignment.Center
  text.layoutRect = Rect.create(-width / 2, width / 2, -height / 2, height / 2)
  text.horizontalOverflow = options && options.wrap ? HorizontalOverflow.Wrap : HorizontalOverflow.Shrink
  text.verticalOverflow = VerticalOverflow.Shrink
  text.depthTest = true
}

function addRoundedRect(
  host: SceneObject,
  width: number,
  height: number,
  fill: vec4,
  corner: number = PLATE_CORNER_CM
): RoundedRectangle {
  const rect = host.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rect.size = new vec2(width, height)
  rect.cornerRadius = corner
  rect.blendMode = RoundedRectBlendMode.Normal
  rect.backgroundColor = fill
  rect.initialize()
  return rect
}

function rectOnTop(rect: RoundedRectangle, order: number): void {
  rect.renderMeshVisual.renderOrder = order
  rect.renderMeshVisual.mainPass.depthTest = false
}

function textOnTop(text: Text, order: number): void {
  text.depthTest = false
  text.setRenderOrder(order)
}

/** World corners of a width x height rect centred on host: top-left, top-right, bottom-right, bottom-left. */
function rectWorldCorners(host: SceneObject, width: number, height: number): vec3[] {
  const world = host.getTransform().getWorldTransform()
  const x = width / 2
  const y = height / 2
  return [new vec3(-x, y, 0), new vec3(x, y, 0), new vec3(x, -y, 0), new vec3(-x, -y, 0)].map((corner) =>
    world.multiplyPoint(corner)
  )
}

/** A non-interactive panel: one host carrying the backing and the content, so one toggle hides it. */
export class Plate {
  public readonly host: SceneObject
  private readonly background: RoundedRectangle
  private readonly texts: Text[] = []
  private tail: SceneObject | null = null
  private readonly tailRects: RoundedRectangle[] = []

  public constructor(
    root: SceneObject,
    private readonly id: string,
    private width: number,
    private height: number
  ) {
    this.host = createChildSceneObjectWithParentLayer(id, root)
    new CanvasController(this.host).ensure(new vec2(width, height))
    this.background = addRoundedRect(this.host, width, height, PLATE_FILL)
  }

  /** Resizes the backing (for example one line versus two lines). Text boxes are not changed. */
  public setSize(width: number, height: number): void {
    this.width = width
    this.height = height
    this.background.size = new vec2(width, height)
  }

  public setVisible(visible: boolean): void {
    this.host.enabled = visible
  }

  /** Adds one centred text filling a width x height box in front of the backing. */
  public addText(width: number, height: number, size: number, color: vec4, options?: TextOptions): Text {
    const object = createChildSceneObjectWithParentLayer(this.id + "Text", this.host)
    object.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const text = object.createComponent("Component.Text")
    configureText(text, width, height, size, color, options)
    this.texts.push(text)
    return text
  }

  /**
   * Adds a speech-bubble tail under the bottom edge: a stack of narrowing steps, so the plate's own
   * fill is never doubled. `length` is its total reach below the plate; move it with setTailX.
   */
  public addTail(length: number, baseWidth: number): void {
    const tail = createChildSceneObjectWithParentLayer(this.id + "Tail", this.host)
    const steps = Math.max(4, Math.round(length / 0.6))
    const stepHeight = length / steps
    for (let i = 0; i < steps; i++) {
      const step = createChildSceneObjectWithParentLayer(this.id + "TailStep" + i, tail)
      step.getTransform().setLocalPosition(new vec3(0, -this.height / 2 - stepHeight * (i + 0.5), CONTENT_Z * 0.5))
      const width = Math.max(0.4, baseWidth * (1 - i / steps))
      this.tailRects.push(addRoundedRect(step, width, stepHeight, PLATE_FILL, 0.1))
    }
    this.tail = tail
  }

  /** Slides the tail sideways along the bottom edge (cm from the plate's centre). */
  public setTailX(x: number): void {
    if (this.tail) {
      this.tail.getTransform().setLocalPosition(new vec3(x, 0, 0))
    }
  }

  /** Draws over the board, for surfaces that can sit behind the table in depth. */
  public drawOnTop(order: number): void {
    rectOnTop(this.background, order)
    this.tailRects.forEach((rect) => rectOnTop(rect, order))
    this.texts.forEach((text) => textOnTop(text, order + 2))
  }

  /** Adds a vertically centred Flex column of texts, one per row, in front of the backing. */
  public addTextColumn(
    width: number,
    rows: {height: number; size: number; color: vec4; wrap?: boolean}[],
    gap: number = 0
  ): Text[] {
    const column = createChildSceneObjectWithParentLayer(this.id + "Column", this.host)
    column.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const layout = column.createComponent(FlexLayout.getTypeName()) as FlexLayout
    layout.direction = FlexDirection.Column
    layout.width = width
    layout.height = this.height
    layout.justifyContent = FlexJustify.Center
    layout.alignItems = FlexAlign.Center
    layout.rowGap = gap

    const texts = rows.map((row, index) => {
      const object = createChildSceneObjectWithParentLayer(this.id + "Row" + index, column)
      const item = object.createComponent(FlexItem.getTypeName()) as FlexItem
      item.overrideWidth = width
      item.overrideHeight = row.height
      item.flexShrink = 0
      const text = object.createComponent("Component.Text")
      configureText(text, width, row.height, row.size, row.color, {wrap: row.wrap})
      this.texts.push(text)
      return text
    })

    layout.refreshChildren()
    layout.forceLayout()
    return texts
  }

  public view(text: string): ElementView {
    return {
      id: this.id,
      visible: this.host.isEnabledInHierarchy,
      text: text,
      worldCorners: rectWorldCorners(this.host, this.width, this.height),
      target: null
    }
  }
}

/**
 * A UIKit button targeted by distance (indirect) or direct pinch, never poke, with its own
 * highlight ring so hover and the locked choice read clearly. Fires once per show().
 */
export class PinchButton {
  public readonly host: SceneObject
  private readonly button: Button
  private readonly ring: RoundedRectangle
  private readonly label: Text
  private hovered: boolean = false
  private locked: boolean = false
  private fired: boolean = false
  private dimmed: boolean = false

  public constructor(
    root: SceneObject,
    private readonly id: string,
    private readonly width: number,
    private readonly height: number,
    textSize: number,
    private readonly color: vec4,
    onPinch: () => void
  ) {
    this.host = createChildSceneObjectWithParentLayer(id, root)
    const button = this.host.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: "Primary"})
    button.size = new vec3(width, height, 1)
    button.initialize()
    button.interactable.targetingMode = TargetingMode.Direct | TargetingMode.Indirect
    this.button = button

    const ringObject = createChildSceneObjectWithParentLayer(id + "Highlight", this.host)
    ringObject.getTransform().setLocalPosition(new vec3(0, 0, button.contentZOffset + BUTTON_RING_Z))
    this.ring = ringObject.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    this.ring.size = new vec2(width, height)
    this.ring.cornerRadius = PLATE_CORNER_CM
    this.ring.blendMode = RoundedRectBlendMode.Normal
    this.ring.backgroundColor = new vec4(color.r, color.g, color.b, 0)
    this.ring.border = true
    this.ring.borderType = "Color"
    this.ring.borderSize = 0.15
    this.ring.borderColor = color
    this.ring.initialize()

    const labelObject = createChildSceneObjectWithParentLayer(id + "Label", this.host)
    labelObject.getTransform().setLocalPosition(new vec3(0, 0, button.contentZOffset + BUTTON_LABEL_Z))
    this.label = labelObject.createComponent("Component.Text")
    // Full button height so two lines are never shrunk vertically.
    configureText(this.label, width - 1.2, height, textSize, color)

    button.onHoverEnter.add(() => {
      this.hovered = true
      this.paint()
    })
    button.onHoverExit.add(() => {
      this.hovered = false
      this.paint()
    })
    button.onTriggerUp.add(() => {
      if (!this.host.isEnabledInHierarchy || this.locked || this.fired) {
        return
      }
      this.fired = true
      onPinch()
    })
    this.paint()
  }

  /** Draws over the board, for buttons that can sit behind the table in depth. */
  public drawOnTop(order: number): void {
    this.button.renderOrder = order
    this.button.depthTest = false
    rectOnTop(this.ring, order + 1)
    textOnTop(this.label, order + 2)
  }

  public setText(text: string): void {
    this.label.text = text
  }

  /** Shows the button fresh: unlocked, not highlighted, able to fire once. */
  public show(): void {
    this.hovered = false
    this.locked = false
    this.fired = false
    this.dimmed = false
    this.label.textFill.color = this.color
    this.host.enabled = true
    this.paint()
  }

  public hide(): void {
    this.hovered = false
    this.host.enabled = false
  }

  /** Lets a button that reported a pinch report another one. */
  public rearm(): void {
    this.fired = false
  }

  /** A dimmed button looks unavailable but still reports pinches. */
  public setDimmed(dimmed: boolean): void {
    this.dimmed = dimmed
    const c = this.color
    this.label.textFill.color = dimmed ? new vec4(c.r, c.g, c.b, 0.35) : c
    this.paint()
  }

  /** Keeps the button visible and strongly highlighted; further pinches do nothing. */
  public lock(): void {
    this.locked = true
    this.host.enabled = true
    this.paint()
  }

  public view(): ElementView {
    return {
      id: this.id,
      visible: this.host.isEnabledInHierarchy,
      text: this.label.text,
      worldCorners: rectWorldCorners(this.host, this.width, this.height),
      target: this.host
    }
  }

  private paint(): void {
    const c = this.color
    const active = this.hovered || this.locked
    const fillAlpha = this.locked ? 0.32 : this.hovered ? 0.22 : 0
    this.ring.backgroundColor = new vec4(c.r, c.g, c.b, fillAlpha)
    this.ring.borderSize = this.locked ? 0.7 : this.hovered ? 0.5 : 0.15
    this.ring.borderColor = active ? new vec4(1, 1, 1, 1) : new vec4(c.r, c.g, c.b, this.dimmed ? 0.25 : 0.65)
  }
}
