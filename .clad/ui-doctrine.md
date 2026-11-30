# War Table UI doctrine (shared by the three module authors)

## Versions (verified)
UIKit 4.0.0, InteractionKit 4.0.0, Lens Studio 5.25.0.26111423. Import roots: `UIKit.lspkg/Scripts/...`, `InteractionKit.lspkg/...`.

## Shared helper (already written, do NOT edit)
`/Users/swarna/lens-projects/my-lens/Assets/Scripts/UIKitHelpers.ts` - Read it first. It is project-local
(not the plugin snapshot) and already handles every UIKit trap: Button creation/initialize order, SIK targeting
(Direct|Indirect, no poke), hover and locked highlight, one-shot pinch latch per show(), Canvas, +Z separation,
FlexLayout column, rounded backing, text setup, ElementView. The checked-in plugin helper is NOT used.
Do not create UIKit components, RoundedRectangles, Canvas or FlexLayout yourself; use only `Plate`,
`PinchButton`, `resolveColor`, `resolveSize`, `TEXT_LIGHT`, `RAO_YELLOW`, `MEERA_BLUE` from "./UIKitHelpers".

## Shared types
`import {ElementView, GeneralId} from "./WarTableContracts"`. That file is owned by another step, authored
concurrently: never write it, do not wait for it. GeneralId = "rao" | "meera".

## Module rules
- `@component export class X extends BaseScriptComponent`. Passive view: no game rules, no timers, no phases.
- Roots are typed `@input` SceneObjects (authored in the scene by another step; they carry position and
  billboard rotation). Never move, rotate, scale, enable or disable a root; never create a root.
- Declare roots `@input @allowUndefined`. Build in `OnStartEvent` (bound in onAwake). If any root is missing,
  `print` one error naming it and do not build (fail closed).
- Calls can arrive before build: public methods only record state, then call a private `render()` that returns
  early until built. After building, call `render()` once. Initial state: everything hidden.
- Every element is hidden by disabling its own host (`plate.setVisible(false)` / `button.hide()`).
- `render()` must not call `button.show()` repeatedly in a way that resets the latch or lock on unrelated calls:
  only call show()/lock()/hide() when the state for the buttons changes (simplest: render is only invoked by
  methods that change this module's state, and each such method describes a full new state).
- Colours: general colours are Inspector inputs, guarded with resolveColor:
  `@input("vec4", "{1.0, 0.84, 0.2, 1.0}") @widget(new ColorWidget()) raoColor: vec4`
  `@input("vec4", "{0.58, 0.82, 1.0, 1.0}") @widget(new ColorWidget()) meeraColor: vec4`
  Everything else uses TEXT_LIGHT. No black or dark text.
- Text sizes are Inspector inputs (`@input bannerTextSize: number = 72`) always read through
  `resolveSize(this.bannerTextSize, 72)`.
- Events: `import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"`; private `Event` field plus the
  declared public `PublicApi` (readonly property or getter).
- `getElementViews()`: returns `[]` before build; afterwards one view per element (all elements, hidden ones
  included, `visible: false`), in the order listed in your brief, using `plate.view(currentText)` /
  `button.view()`.
- `hideAll()` hides every element of the module.
- No icons, images, audio, extra elements, hints, Frames, follow or grab behaviour. Only the listed strings
  that the module itself owns; all other copy arrives through method arguments.
- TypeScript only; no `requireAsset`; no `print` noise except the missing-input error.

## Required return
Your final reply: the file path, class name, public methods, events, @input names, and any deviation.
You cannot compile; the parent compiles all modules together.
