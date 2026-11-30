import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {IKBodyInteractor} from "Leaf.lspkg/Interactors/interactor/ik/IKBodyInteractor"
import {HeadController} from "Leaf.lspkg/IKSolver/HeadController"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {textsUnder, UI_NAMES, visualsUnder, WarTableLens} from "./WarTableLens"

@component
export class WarTableProbeTMP extends Scenario {
  async run(): Promise<void> {
    const lens = new WarTableLens()
    const cam = lens.camera.getTransform()
    const startPos = cam.getWorldPosition()
    const startRot = cam.getWorldRotation()
    const v = (p: vec3) => `(${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`
    print(`PROBE start phase=${lens.snapshot().phase} cam=${v(startPos)} fwd=${v(cam.forward)} local=${v(lens.main.worldToLocal(startPos))}`)

    const dump = async () => {
      for (const name of UI_NAMES) {
        if (!lens.isShown(name)) continue
        const object = lens.object(name)!
        for (const text of textsUnder(object)) {
          const bb = text.getBoundingBox()
          const lr = text.layoutRect
          const ref = global.scene.createSceneObject("probeRef")
          ref.getTransform().setWorldPosition(new vec3(0, 0, 500))
          const t = ref.createComponent("Component.Text")
          t.font = text.font
          t.size = text.size
          const wrap = text.horizontalOverflow === HorizontalOverflow.Wrap
          const width = wrap ? lr.right - lr.left : 400
          t.layoutRect = Rect.create(-width / 2, width / 2, -100, 100)
          t.horizontalOverflow = wrap ? HorizontalOverflow.Wrap : HorizontalOverflow.Overflow
          t.verticalOverflow = VerticalOverflow.Overflow
          t.text = text.text
          await nextFrame()
          await nextFrame()
          const rb = t.getBoundingBox()
          print(`PROBE text ${name} "${text.text}" size=${text.size} bb=[${bb.left.toFixed(2)},${bb.right.toFixed(2)},${bb.bottom.toFixed(2)},${bb.top.toFixed(2)}] lr=[${lr.left.toFixed(2)},${lr.right.toFixed(2)},${lr.bottom.toFixed(2)},${lr.top.toFixed(2)}] cursor=${text.getCursorHeight().toFixed(3)} ref=[${rb.left.toFixed(2)},${rb.right.toFixed(2)},${rb.bottom.toFixed(2)},${rb.top.toFixed(2)}] refCursor=${t.getCursorHeight().toFixed(3)} wrap=${wrap}`)
          ref.destroy()
        }
        for (const visual of visualsUnder(object)) {
          const mn = visual.localAabbMin()
          const mx = visual.localAabbMax()
          print(`PROBE visual ${name}/${visual.getSceneObject().name} localAabb ${v(mn)} ${v(mx)} scale=${v(visual.getSceneObject().getTransform().getWorldScale())} tris=${visual.mesh.extractIndices().length / 3}`)
        }
      }
    }

    await waitUntil(() => lens.snapshot().phase === "claim1", 20000)
    await sleep(500)
    await dump()
    await waitUntil(() => lens.snapshot().phase === "investigation", 20000)
    await sleep(500)
    await dump()
    let tris = 0
    for (const visual of visualsUnder(lens.boardContent())) tris += visual.mesh.extractIndices().length / 3
    print(`PROBE board triangles=${tris} soldier=${JSON.stringify(lens.soldier("soldierL1"))} pieces=${lens.shownRoundPieces().join(",")}`)
    const normals = visualsUnder(lens.boardContent())[0].mesh.extractVerticesForAttribute("normal")
    print(`PROBE normals=${normals.length}`)

    const ik = new IKBodyInteractor()
    const rao = lens.interactable("raoBanner")
    const stamp = (label: string) => print(`PROBE ${label} t=${getTime().toFixed(2)} phase=${lens.snapshot().phase} cam=${v(cam.getWorldPosition())} fwd=${v(cam.forward)}`)
    rao.onHoverEnter.add(() => stamp("rao hover"))
    rao.onTriggerStart.add(() => stamp("rao triggerStart"))
    rao.onTriggerEnd.add(() => stamp("rao triggerEnd"))
    stamp("before pinch")
    await ik.trigger(rao, "right")
    stamp("after pinch")
    ;(ik as any)._headController = new HeadController()
    cam.setWorldPosition(startPos)
    cam.setWorldRotation(startRot)
    stamp("second pinch start")
    await ik.trigger(rao, "left")
    stamp("second pinch done")
    ;(ik as any)._headController = new HeadController()
    cam.setWorldPosition(startPos)
    cam.setWorldRotation(startRot)
    await sleep(300)
    stamp("camera restored")

    const meera = lens.interactable("meeraBanner")
    const hand = ik.right as any
    stamp("hidden aim start")
    hand._triggerInFlight = true
    await hand._indirectInteraction.convergeRayOnTarget(meera)
    const ray = hand._indirectInteraction._currentRay
    const to = meera.getSceneObject().getTransform().getWorldPosition().sub(ray.locus)
    const miss = to.sub(ray.direction.uniformScale(to.dot(ray.direction))).length
    stamp(`hidden aim done miss=${miss.toFixed(2)}`)
    await hand._hand.makeGesture("pinch", undefined, 150)
    hand._hand.setPinching(true)
    for (let i = 0; i < 3; i++) await nextFrame()
    const sik = hand._handInteractor
    print(`PROBE during hidden pinch trigger=${sik.currentTrigger} current=${sik.currentInteractable ? sik.currentInteractable.getSceneObject().name : "none"}`)
    hand._hand.setPinching(false)
    await nextFrame()
    await hand.finishTrigger()
    hand._triggerInFlight = false
    stamp("hidden pinch done")

    const direct = new DefaultLeafInteractor()
    direct.eventTimeoutMs = 1000
    await sleep(8000)
    await dump()
  }
}
