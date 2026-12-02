/**
 * WarTableLens
 * Read-only access to the running lens: WarTableMain's query surface and the
 * live scene. Nothing here calls a flow or UI method.
 */
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {findSceneObjectByName} from "Leaf.lspkg/Utils/common/Utils"
import {Snapshot} from "../WarTableContracts"
import {WarTableMain} from "../WarTableMain"
import {ROUNDS} from "./WarTableBrief"

export const UI_NAMES = [
  "narrationPanel",
  "startPanel",
  "beginButton",
  "storyNextButton",
  "claimNextButton",
  "resultNextButton",
  "confirmProceedButton",
  "confirmBackButton",
  "roundLabel",
  "claimPanel",
  "statusLine",
  "raoBanner",
  "meeraBanner",
  "accuseRaoButton",
  "accuseMeeraButton",
  "endDialog",
  "playAgainButton"
]

export const ALLY_NAMES = [1, 2, 3, 4, 5, 6].reduce(
  (names: string[], i) => names.concat(["soldierL" + i, "soldierR" + i]),
  []
)
export const AMBUSH_NAMES = ["ambush1", "ambush2", "ambush3"]

export interface SoldierState {
  name: string
  enabled: boolean
  /** Y of the object's up axis: 1 standing, 0 flat. */
  upY: number
  alpha: number
  localPosition: vec3
}

export function forEachInSubtree(root: SceneObject, visit: (object: SceneObject) => void): void {
  visit(root)
  for (let i = 0; i < root.getChildrenCount(); i++) {
    forEachInSubtree(root.getChild(i), visit)
  }
}

export function textsUnder(root: SceneObject): Text[] {
  const texts: Text[] = []
  forEachInSubtree(root, (object) => {
    if (!object.isEnabledInHierarchy) return
    const found = object.getComponents("Component.Text") as Text[]
    for (const text of found) {
      if (text.enabled && text.text.length > 0) texts.push(text)
    }
  })
  return texts
}

export function visualsUnder(root: SceneObject): RenderMeshVisual[] {
  const visuals: RenderMeshVisual[] = []
  forEachInSubtree(root, (object) => {
    if (!object.isEnabledInHierarchy) return
    const found = object.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]
    for (const visual of found) {
      if (visual.enabled && !isNull(visual.mesh)) visuals.push(visual)
    }
  })
  return visuals
}

export class WarTableLens {
  readonly root: SceneObject
  readonly main: WarTableMain
  readonly camera: Camera
  private cache = new Map<string, SceneObject>()

  constructor() {
    const root = findSceneObjectByName("WarTableRoot")
    if (!root) throw new Error("WarTableRoot not found in the live scene")
    this.root = root
    this.main = root.getComponent(WarTableMain.getTypeName()) as WarTableMain
    if (!this.main) throw new Error("WarTableMain not found on WarTableRoot")
    const cameraObject = findSceneObjectByName("Camera Object")
    if (!cameraObject) throw new Error("Camera Object not found")
    this.camera = cameraObject.getComponent("Component.Camera") as Camera
  }

  snapshot(): Snapshot {
    return this.main.getSnapshot()
  }

  /** A named object under WarTableRoot, or null while it does not exist. */
  object(name: string): SceneObject | null {
    let found = this.cache.get(name)
    if (!found || isNull(found)) {
      found = findSceneObjectByName(name, this.root)
      if (!found) return null
      this.cache.set(name, found)
    }
    return found
  }

  isShown(name: string): boolean {
    const object = this.object(name)
    return object !== null && object.isEnabledInHierarchy
  }

  /** Live rendered text of a UI element, lines joined with "|". */
  liveText(name: string): string {
    const object = this.object(name)
    if (!object) return ""
    return textsUnder(object)
      .map((text) => text.text.split("\n").join("|"))
      .join("|")
  }

  /** The real SIK Interactable on a named button, enabled or not. */
  interactable(name: string): Interactable {
    const object = this.object(name)
    if (!object) throw new Error(`Scene object "${name}" not found`)
    const interactable = object.getComponent(Interactable.getTypeName()) as Interactable
    if (!interactable) throw new Error(`"${name}" has no SIK Interactable`)
    return interactable
  }

  soldier(name: string): SoldierState {
    const object = this.object(name)
    if (!object) {
      return {name, enabled: false, upY: 0, alpha: 0, localPosition: vec3.zero()}
    }
    let alpha = 0
    const visuals = object.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]
    for (const visual of visuals) {
      if (visual.enabled) alpha = Math.max(alpha, visual.mainMaterial.mainPass.baseColor.a)
    }
    const transform = object.getTransform()
    return {
      name,
      enabled: object.isEnabledInHierarchy,
      upY: transform.up.y,
      alpha,
      localPosition: transform.getLocalPosition()
    }
  }

  /** Soldier figures a viewer can see: enabled and not faded out. */
  visibleFigures(): SoldierState[] {
    return ALLY_NAMES.map((name) => this.soldier(name)).filter((s) => s.enabled && s.alpha > 0.05)
  }

  ambushCount(): number {
    return AMBUSH_NAMES.filter((name) => this.isShown(name)).length
  }

  /** Every clue piece of any round that is enabled in the live scene. */
  shownClueParts(): string[] {
    const shown: string[] = []
    for (const round of ROUNDS) {
      for (const name of round.clueParts) {
        if (this.isShown(name)) shown.push(name)
      }
    }
    return shown
  }

  /** Names of all enabled round pieces (terrain, occluders, clues): they start with r1_, r2_ or r3_. */
  shownRoundPieces(): string[] {
    const shown: string[] = []
    forEachInSubtree(this.root, (object) => {
      if (/^r\d_/.test(object.name) && object.isEnabledInHierarchy) shown.push(object.name)
    })
    return shown
  }

  /** The WarTableContent object holding every board mesh. */
  boardContent(): SceneObject {
    const content = this.object("WarTableContent")
    if (!content) throw new Error("WarTableContent not found")
    return content
  }
}
