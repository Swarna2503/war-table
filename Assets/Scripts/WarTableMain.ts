/**
 * WarTableMain (on WarTableRoot)
 * Owns: wiring between the scene builder, army, flow, placement and the three UI
 *   modules; the per-frame ticks; the read-only query surface used by tests.
 * Inputs: the UI modules, the scene builder, the camera, the nine UI surface
 *   roots, soldier counts and the six timings.
 * Must not: decide game rules, build geometry or create text and controls.
 */
import { ClueVisibility, LOG_PREFIX, Snapshot } from "./WarTableContracts";
import { ARMY_SLOTS, box, EYES, GENERALS, GENERAL_SIZE, Solid, UI_SLOTS } from "./WarTableLayout";
import { ROUND_SETS } from "./WarTableRoundSets";
import { computeClueVisibility } from "./WarTableVisibility";
import { WarTableSceneBuilder } from "./WarTableSceneBuilder";
import { WarTableArmyController } from "./WarTableArmyController";
import { WarTableFlow } from "./WarTableFlow";
import { PlacedSurface, WarTablePlacement } from "./WarTablePlacement";
import { WarTableNarrationUI } from "./WarTableNarrationUI";
import { WarTableOrdersUI } from "./WarTableOrdersUI";
import { WarTableEndUI } from "./WarTableEndUI";

/** Names of the authored viewpoints in WarTableLayout.EYES. */
export type EyeName = "start" | "revealRight" | "revealLeft";

@component
export class WarTableMain extends BaseScriptComponent {
    @input
    @hint("Narration, claim and soldier counter UI module")
    narrationUI: WarTableNarrationUI;

    @input
    @hint("Order and accusation banners UI module")
    ordersUI: WarTableOrdersUI;

    @input
    @hint("End screen and Play again UI module")
    endUI: WarTableEndUI;

    @input
    @hint("Builds the tabletop, figures and round pieces")
    sceneBuilder: WarTableSceneBuilder;

    @input
    @hint("Main scene camera, used once for placement and to turn the UI")
    mainCamera: Camera;

    @input
    @hint("UI surface: narration line")
    narrationRoot: SceneObject;

    @input
    @hint("UI surface: general's claim")
    claimRoot: SceneObject;

    @input
    @hint("UI surface: soldier counter")
    counterRoot: SceneObject;

    @input
    @hint("UI surface: Rao order banner (left)")
    raoOrderRoot: SceneObject;

    @input
    @hint("UI surface: Meera order banner (right)")
    meeraOrderRoot: SceneObject;

    @input
    @hint("UI surface: accuse Rao")
    accuseRaoRoot: SceneObject;

    @input
    @hint("UI surface: accuse Meera")
    accuseMeeraRoot: SceneObject;

    @input
    @hint("UI surface: end screen")
    endRoot: SceneObject;

    @input
    @hint("UI surface: Play again")
    playAgainRoot: SceneObject;

    @input
    @hint("Soldiers at the start of a game (at most 12)")
    startingSoldiers: number = 12;

    @input
    @hint("Soldiers lost to one bad order")
    lossPerBadOrder: number = 3;

    @input
    @hint("Seconds the opening line shows")
    openingSeconds: number = 3;

    @input
    @hint("Seconds the round label shows")
    roundLabelSeconds: number = 1;

    @input
    @hint("Seconds each claim shows")
    claimSeconds: number = 4;

    @input
    @hint("Seconds the round 1 prompt shows")
    round1PromptSeconds: number = 3;

    @input
    @hint("Seconds the soldiers move after an order")
    movementSeconds: number = 3;

    @input
    @hint("Seconds the result line shows")
    resultSeconds: number = 3;

    private army: WarTableArmyController;
    private flow: WarTableFlow;
    private placement: WarTablePlacement;
    private started: boolean = false;

    onAwake(): void {
        const missing = this.findMissingInputs();
        if (missing.length > 0) {
            print(LOG_PREFIX + " WarTableMain: required @input not wired: " + missing.join(", "));
            return;
        }
        this.createEvent("OnStartEvent").bind(() => this.onStart());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
        this.createEvent("LateUpdateEvent").bind(() => this.onLateUpdate());
    }

    // ------------------------------------------- Read-only query surface ----

    getSnapshot(): Snapshot {
        if (!this.started) {
            return {
                phase: "placing",
                round: 0,
                soldierCount: this.startingSoldiers,
                visibleSoldierCount: 0,
                elements: [],
                visibleClueParts: [],
                lastChoice: null,
                won: null,
            };
        }
        return {
            phase: this.flow.getPhase(),
            round: this.flow.getRoundNumber(),
            soldierCount: this.flow.getSoldierCount(),
            visibleSoldierCount: this.army.getVisibleCount(),
            elements: this.narrationUI
                .getElementViews()
                .concat(this.ordersUI.getElementViews(), this.endUI.getElementViews()),
            visibleClueParts: this.sceneBuilder.getEnabledCluePartIds(),
            lastChoice: this.flow.getLastChoice(),
            won: this.flow.getWon(),
        };
    }

    /**
     * Unblocked fraction (0..1) of each clue part on the board, seen from an eye
     * position in WarTableRoot-local cm. Empty while no round is shown.
     */
    queryClueVisibility(eyeLocal: vec3): ClueVisibility[] {
        if (!this.started || !this.placement.isPlaced()) {
            return [];
        }
        const roundIndex = this.sceneBuilder.getRoundIndex();
        if (roundIndex < 0 || roundIndex >= ROUND_SETS.length) {
            return [];
        }
        const generals: Solid[] = GENERALS.map((general) =>
            box(
                general.position.x,
                GENERAL_SIZE.y / 2,
                general.position.z,
                GENERAL_SIZE.x,
                GENERAL_SIZE.y,
                GENERAL_SIZE.z
            )
        );
        return computeClueVisibility(eyeLocal, ROUND_SETS[roundIndex], generals.concat(this.army.getLiveSolids()));
    }

    /** An authored viewpoint in WarTableRoot-local cm. */
    getEyeLocal(name: EyeName): vec3 {
        const eye = EYES[name];
        return new vec3(eye.x, eye.y, eye.z);
    }

    /** World position of an authored viewpoint (meaningful once placed). */
    getEyeWorld(name: EyeName): vec3 {
        return this.localToWorld(this.getEyeLocal(name));
    }

    /** World position of the authored starting eye (meaningful once placed). */
    getStartEyeWorld(): vec3 {
        return this.getEyeWorld("start");
    }

    /** World position of the reveal eye leaning to the user's right or left. */
    getRevealEyeWorld(side: "right" | "left"): vec3 {
        return this.getEyeWorld(side === "right" ? "revealRight" : "revealLeft");
    }

    localToWorld(local: vec3): vec3 {
        return this.getSceneObject().getTransform().getWorldTransform().multiplyPoint(local);
    }

    worldToLocal(world: vec3): vec3 {
        return this.getSceneObject().getTransform().getInvertedWorldTransform().multiplyPoint(world);
    }

    // ----------------------------------------------------------- Lifecycle ----

    private onStart(): void {
        this.sceneBuilder.build();
        this.sceneBuilder.setContentVisible(false);

        const allies = this.sceneBuilder.getAllyUnits();
        const soldiers = Math.max(0, Math.min(Math.round(this.startingSoldiers), ARMY_SLOTS.length));
        this.army = new WarTableArmyController(allies.slice(0, soldiers), this.sceneBuilder.getAmbushUnits());
        for (let i = soldiers; i < allies.length; i++) {
            allies[i].object.enabled = false;
        }

        this.narrationUI.hideAll();
        this.ordersUI.hideAll();
        this.endUI.hideAll();

        this.flow = new WarTableFlow(this.narrationUI, this.ordersUI, this.endUI, this.sceneBuilder, this.army, {
            timings: {
                opening: this.openingSeconds,
                roundLabel: this.roundLabelSeconds,
                claim: this.claimSeconds,
                round1Prompt: this.round1PromptSeconds,
                movement: this.movementSeconds,
                result: this.resultSeconds,
            },
            startingSoldiers: soldiers,
            lossPerBadOrder: this.lossPerBadOrder,
        });
        this.placement = new WarTablePlacement(this.getSceneObject(), this.mainCamera, this.uiSurfaces());
        // The flow rejects any pinch that does not match its current phase.
        this.ordersUI.onOrderPinched.add((event) => {
            this.flow.chooseOrder(event.general);
        });
        this.ordersUI.onAccusePinched.add((event) => {
            this.flow.accuse(event.general);
        });
        this.endUI.onPlayAgain.add(() => {
            this.flow.playAgain();
        });

        this.started = true;
        print(LOG_PREFIX + " ready, waiting for the camera to settle before placement");
    }

    private onUpdate(): void {
        if (!this.started) {
            return;
        }
        const dt = getDeltaTime();
        if (this.placement.isPlaced()) {
            this.flow.update(dt);
            this.army.update(dt);
            return;
        }
        if (this.placement.update(dt)) {
            this.sceneBuilder.setContentVisible(true);
            this.flow.start();
        }
    }

    private onLateUpdate(): void {
        if (this.started) {
            this.placement.faceUser();
        }
    }

    // ------------------------------------------------------------- Helpers ----

    private uiSurfaces(): PlacedSurface[] {
        return [
            { object: this.narrationRoot, local: UI_SLOTS.narration },
            { object: this.claimRoot, local: UI_SLOTS.claim },
            { object: this.counterRoot, local: UI_SLOTS.counter },
            { object: this.raoOrderRoot, local: UI_SLOTS.raoOrder },
            { object: this.meeraOrderRoot, local: UI_SLOTS.meeraOrder },
            { object: this.accuseRaoRoot, local: UI_SLOTS.accuseRao },
            { object: this.accuseMeeraRoot, local: UI_SLOTS.accuseMeera },
            { object: this.endRoot, local: UI_SLOTS.end },
            { object: this.playAgainRoot, local: UI_SLOTS.playAgain },
        ];
    }

    private findMissingInputs(): string[] {
        const required: [string, unknown][] = [
            ["narrationUI", this.narrationUI],
            ["ordersUI", this.ordersUI],
            ["endUI", this.endUI],
            ["sceneBuilder", this.sceneBuilder],
            ["mainCamera", this.mainCamera],
            ["narrationRoot", this.narrationRoot],
            ["claimRoot", this.claimRoot],
            ["counterRoot", this.counterRoot],
            ["raoOrderRoot", this.raoOrderRoot],
            ["meeraOrderRoot", this.meeraOrderRoot],
            ["accuseRaoRoot", this.accuseRaoRoot],
            ["accuseMeeraRoot", this.accuseMeeraRoot],
            ["endRoot", this.endRoot],
            ["playAgainRoot", this.playAgainRoot],
        ];
        return required.filter((entry) => !entry[1]).map((entry) => entry[0]);
    }
}
