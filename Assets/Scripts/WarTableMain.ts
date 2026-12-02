/**
 * WarTableMain (on WarTableRoot)
 * Owns: wiring between the scene builder, army, flow, placement, view following
 *   and the four UI modules; which surfaces sit in front of the user's view in
 *   each phase; the per-frame ticks; the read-only query surface used by tests.
 * Inputs: the UI modules, the scene builder, the camera, the nine UI surface
 *   roots, soldier counts and the two timings.
 * Must not: decide game rules, build geometry or create text and controls.
 */
import { ClueVisibility, GeneralId, LOG_PREFIX, Phase, Snapshot } from "./WarTableContracts";
import {
    ARMY_SLOTS,
    BOARD_SKYLINE,
    BUBBLE,
    ROUND_SKYLINE,
    box,
    EYES,
    GENERALS,
    GENERAL_SIZE,
    Solid,
    UI_SLOTS,
    UI_SCALE,
    AUTOPLAY,
    VIEW_EXTENTS,
    VIEW_SLOTS,
} from "./WarTableLayout";
import { ROUND_SETS } from "./WarTableRoundSets";
import { computeBonusVisibility, computeClueVisibility } from "./WarTableVisibility";
import { WarTableSceneBuilder } from "./WarTableSceneBuilder";
import { WarTableAutoplay } from "./WarTableAutoplay";
import { WarTableArmyController } from "./WarTableArmyController";
import { WarTableFlow } from "./WarTableFlow";
import { PlacedSurface, WarTablePlacement } from "./WarTablePlacement";
import { ViewMember, WarTableViewFollow } from "./WarTableViewFollow";
import { WarTableNarrationUI } from "./WarTableNarrationUI";
import { WarTableOrdersUI } from "./WarTableOrdersUI";
import { WarTableEndUI } from "./WarTableEndUI";
import { WarTablePromptUI } from "./WarTablePromptUI";
import { WarTableLiving } from "./WarTableLiving";
import { WarTableAudio } from "./WarTableAudio";
import { ROUNDS } from "./WarTableRules";

/** Seconds for the board to fade out, and again to fade in, around a re-placement. */
const RECENTER_FADE_SECONDS = 0.3;
/** The camera must hold still this long (at least) before the board is placed, and never be waited for longer than the maximum. */
const PLACEMENT_MIN_WAIT_SECONDS = 0.1;
const PLACEMENT_MAX_WAIT_SECONDS = 1.5;

/** A pinch marks evidence only when at least this much of the clue is in sight. */
const EVIDENCE_MIN_VISIBLE = 0.25;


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
    @hint("Seconds the round label shows")
    roundLabelSeconds: number = 1;

    @input
    @hint("Seconds the soldiers move after an order")
    movementSeconds: number = 3;

    private army: WarTableArmyController;
    private flow: WarTableFlow;
    private placement: WarTablePlacement;
    private viewFollow: WarTableViewFollow;
    /** Whose bubble the claim surfaces currently sit over. */
    private bubbleSpeaker: GeneralId = "rao";
    private viewPhase: Phase = "placing";
    private promptUI: WarTablePromptUI;
    private started: boolean = false;
    private living!: WarTableLiving;
    private audio!: WarTableAudio;
    /** The board re-placement at a round start: fade out, re-place, fade in. */
    private firstPlacementStarted = false;
    private viewSerial = -1;
    private fadeStage: "none" | "out" | "wait" | "in" = "none";
    private fadeTime: number = 0;
    private onBoardHidden: (() => void) | null = null;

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
                evidence: 0,
                saboteurFound: false,
                score: 0,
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
            evidence: this.flow.getEvidenceCount(),
            saboteurFound: this.flow.getSaboteurFound(),
            score: this.flow.getScore(),
            visibleSoldierCount: this.army.getVisibleCount(),
            elements: this.narrationUI
                .getElementViews()
                .concat(
                    this.ordersUI.getElementViews(),
                    this.endUI.getElementViews(),
                    this.promptUI.getElementViews()
                ),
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

    /** Unblocked fraction (0..1) of the round's saboteur from an eye position; 0 when there is none. */
    queryBonusVisibility(eyeLocal: vec3): number {
        const roundIndex = this.sceneBuilder.getRoundIndex();
        if (!this.started || !this.placement.isPlaced() || roundIndex < 0 || roundIndex >= ROUND_SETS.length) {
            return 0;
        }
        const generals: Solid[] = GENERALS.map((general) =>
            box(general.position.x, GENERAL_SIZE.y / 2, general.position.z, GENERAL_SIZE.x, GENERAL_SIZE.y, GENERAL_SIZE.z)
        );
        return computeBonusVisibility(eyeLocal, ROUND_SETS[roundIndex], generals.concat(this.army.getLiveSolids()));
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
        this.army = new WarTableArmyController(
            allies.slice(0, soldiers),
            this.sceneBuilder.getAmbushUnits(),
            this.sceneBuilder
        );
        for (let i = soldiers; i < allies.length; i++) {
            allies[i].object.enabled = false;
        }

        this.narrationUI.hideAll();
        this.ordersUI.hideAll();
        this.endUI.hideAll();
        this.promptUI = new WarTablePromptUI(this.getSceneObject());

        this.flow = new WarTableFlow(
            this.narrationUI,
            this.ordersUI,
            this.endUI,
            this.sceneBuilder,
            this.army,
            this.promptUI,
            {
                recenterBoard: (onHidden) => this.startRecenter(onHidden),
                isRecentering: () => this.fadeStage !== "none",
            },
            {
                timings: { roundLabel: this.roundLabelSeconds, movement: this.movementSeconds },
                startingSoldiers: soldiers,
                lossPerBadOrder: this.lossPerBadOrder,
            }
        );
        this.placement = new WarTablePlacement(this.getSceneObject(), this.mainCamera, this.tableSurfaces());
        this.viewFollow = new WarTableViewFollow(this.mainCamera, () =>
            this.skyline().map((p) => this.localToWorld(new vec3(p.x, p.y, p.z)))
        );
        // The flow rejects any pinch that does not match its current phase.
        this.ordersUI.onOrderPinched.add((event) => {
            this.flow.chooseOrder(event.general);
        });
        this.ordersUI.onAccusePinched.add((event) => {
            // Refused without proof: the buttons stay ready for the next pinch.
            if (!this.flow.accuse(event.general)) {
                this.ordersUI.rearmAccusation();
            }
        });
        // A clue counts only when it can really be seen from where the user stands.
        this.sceneBuilder.onEvidencePinched = (round) => {
            if (this.flow.getRoundNumber() - 1 === round && this.isClueSeen()) {
                this.flow.markEvidence();
            }
        };
        this.sceneBuilder.onSaboteurPinched = (round) => {
            if (this.flow.getRoundNumber() - 1 === round && this.isSaboteurSeen()) {
                this.flow.markSaboteur();
            }
        };
        this.endUI.onPlayAgain.add(() => {
            this.flow.playAgain();
        });
        this.promptUI.onBegin.add(() => {
            this.saveHomeNext = true;
            this.flow.begin();
        });
        this.promptUI.onConfirm.add((proceed) => {
            this.flow.confirmWarning(proceed);
        });
        this.promptUI.onRecenter.add(() => {
            // Any phase after Begin (the button is only shown then); the same fade and shared placement as every other recenter.
            const ph = this.flow.getPhase();
            if (ph !== "placing" && ph !== "opening" && ph !== "recenter" && this.fadeStage === "none") {
                this.restoreHomeNext = this.placement.hasHome();
                this.startRecenter(() => undefined);
            }
        });
        this.promptUI.onClaimNext.add(() => {
            this.flow.nextClaim();
        });
        this.promptUI.onResultNext.add(() => {
            this.flow.nextResult();
        });

        this.scaleUi();
        this.living = new WarTableLiving(this.sceneBuilder);
        this.audio = new WarTableAudio(this.getSceneObject());
        this.started = true;
        if (AUTOPLAY.game !== "") {
            new WarTableAutoplay({
                flow: this.flow,
                camera: this.mainCamera,
                boardRoot: this.getSceneObject(),
                snapshot: () => this.getSnapshot(),
                pressClue: (round) => this.sceneBuilder.onEvidencePinched && this.sceneBuilder.onEvidencePinched(round),
                pressSaboteur: (round) => this.sceneBuilder.onSaboteurPinched && this.sceneBuilder.onSaboteurPinched(round),
                createEvent: (name) => this.createEvent(name as any),
            }).run(AUTOPLAY.game);
        }
        print(LOG_PREFIX + " ready, waiting for the camera to settle before placement");
    }

    /** Draws every text panel, banner and button at UI_SCALE of its authored size (text included). */
    private scaleUi(): void {
        const roots: SceneObject[] = [
            this.narrationRoot, this.claimRoot, this.counterRoot, this.raoOrderRoot, this.meeraOrderRoot,
            this.accuseRaoRoot, this.accuseMeeraRoot, this.endRoot, this.playAgainRoot,
            this.promptUI.startRoot, this.promptUI.beginRoot, this.promptUI.storyNextRoot,
            this.promptUI.claimNextRoot, this.promptUI.resultNextRoot, this.promptUI.recenterRoot, this.promptUI.toastRoot,
            this.promptUI.confirmProceedRoot, this.promptUI.confirmBackRoot,
        ];
        roots.forEach((root) => {
            const transform = root.getTransform();
            transform.setLocalScale(transform.getLocalScale().uniformScale(UI_SCALE));
        });
    }

    /** Feeds the sound cues from the flow's state. */
    private updateAudio(dt: number): void {
        const phase = this.flow.getPhase();
        const round = ROUNDS[this.flow.getRoundNumber() - 1];
        const choice = this.flow.getLastChoice();
        this.audio.update(dt, {
            placed: this.placement.isPlaced(),
            phase: phase,
            evidence: this.flow.getEvidenceCount(),
            saboteurFound: this.flow.getSaboteurFound(),
            won: this.flow.getWon(),
            plan: round && choice ? round.plans[choice] : null,
            bad: !!round && !!choice && choice !== round.correct,
            movementSeconds: this.movementSeconds,
        });
    }

    private onUpdate(): void {
        if (!this.started) {
            return;
        }
        const dt = getDeltaTime();
        this.living.update(dt);
        this.updateAudio(dt);
        this.placement.sample();
        if (!this.firstPlacementStarted) {
            // The first placement goes through the same function as every other one.
            this.firstPlacementStarted = true;
            this.sceneBuilder.setFade(0);
            this.beginPlacement(() => {
                this.sceneBuilder.setContentVisible(true);
                this.flow.start();
            });
        }
        this.updateFade(dt);
        if (!this.placement.isPlaced()) {
            return;
        }
        this.flow.update(dt);
        this.army.update(dt);
    }

    private onLateUpdate(): void {
        if (this.started) {
            const dt = getDeltaTime();
            const ph = this.flow.getPhase();
            this.placement.followView(dt, this.fadeStage === "none" && ph !== "investigation" && ph !== "placing" && ph !== "recenter");
            this.placement.faceUser(dt);
            this.placeBubble();
            this.updateViewSurfaces(dt);
        }
    }

    /** Moves the claim bubble and its Next button over whoever speaks; they then stay put. */
    private placeBubble(): void {
        const speaker = this.narrationUI.getClaimGeneral();
        if (speaker === this.bubbleSpeaker || !this.placement.isPlaced()) {
            return;
        }
        this.bubbleSpeaker = speaker;
        this.placement.moveSurface(this.claimRoot, BUBBLE.slots[speaker].bubble);
        this.placement.moveSurface(this.promptUI.claimNextRoot, BUBBLE.slots[speaker].next);
    }

    /** What panels in front of the view must clear: the tall round pieces only while a round's set is up. */
    private skyline() {
        const phase = this.viewPhase;
        return phase === "result" || phase === "accusation" || phase === "accuseWarn" ? BOARD_SKYLINE.concat(ROUND_SKYLINE) : BOARD_SKYLINE;
    }

    /** True when the user can see enough of the round's evidence clue from the current eye. */
    private isClueSeen(): boolean {
        const round = this.sceneBuilder.getRoundIndex();
        if (round < 0) {
            return false;
        }
        const eye = this.worldToLocal(this.mainCamera.getTransform().getWorldPosition());
        const id = ROUND_SETS[round].evidenceId;
        const seen = this.queryClueVisibility(eye).filter((clue) => clue.id === id)[0];
        return seen !== undefined && seen.fraction >= EVIDENCE_MIN_VISIBLE;
    }

    /** True when the user can see enough of the round's saboteur from the current eye. */
    private isSaboteurSeen(): boolean {
        const eye = this.worldToLocal(this.mainCamera.getTransform().getWorldPosition());
        return this.queryBonusVisibility(eye) >= EVIDENCE_MIN_VISIBLE;
    }

    /**
     * The single way the board is placed (Begin, every round start, Play again, the first placement,
     * a camera reset on the start screen): the board fades out,
     * reads the camera pose at that moment, places itself and everything tied to it, and fades in.
     */
    /** Set by Begin: the next placement becomes the home placement. Set by the Recenter button: the next placement restores it. */
    private saveHomeNext = false;
    private restoreHomeNext = false;

    private startRecenter(onHidden: () => void): void {
        this.fadeStage = "out";
        this.fadeTime = 0;
        this.onBoardHidden = onHidden;
    }

    /** The same, from an already hidden board (nothing to fade out). */
    private beginPlacement(onHidden: () => void): void {
        this.fadeStage = "wait";
        this.fadeTime = 0;
        this.onBoardHidden = onHidden;
    }

    private updateFade(dt: number): void {
        if (this.fadeStage === "none") {
            return;
        }
        this.fadeTime += dt;
        if (this.fadeStage === "out") {
            const t = Math.min(1, this.fadeTime / RECENTER_FADE_SECONDS);
            this.sceneBuilder.setFade(1 - t);
            if (t >= 1) {
                // The board is gone: read the camera pose now (as at dc79c3c) and place it from that.
                this.placeBoardNow();
            }
        } else if (this.fadeStage === "wait") {
            // Only the very first placement waits: a preview reset applies its camera pose a moment after the lens starts.
            const waited = this.fadeTime;
            if ((this.placement.isSteady() && waited >= PLACEMENT_MIN_WAIT_SECONDS) || waited >= PLACEMENT_MAX_WAIT_SECONDS) {
                this.placeBoardNow();
            }
        } else {
            const t = Math.min(1, this.fadeTime / RECENTER_FADE_SECONDS);
            this.sceneBuilder.setFade(t);
            if (t >= 1) {
                this.fadeStage = "none";
            }
        }
    }

    /** Reads the camera pose now and places the board (and everything tied to it) from it, then fades in. */
    private placeBoardNow(): void {
        let moved: boolean;
        if (this.restoreHomeNext && this.placement.hasHome()) {
            moved = this.placement.restoreHome();
        } else {
            moved = this.placement.recenter();
            if (this.saveHomeNext && moved) {
                this.placement.saveHome();
            }
        }
        this.restoreHomeNext = false;
        this.saveHomeNext = false;
        if (!moved && !this.placement.isPlaced()) {
            return; // looking straight up or down on the very first placement: keep waiting for a readable heading
        }
        print(LOG_PREFIX + (moved ? " board placed in front of the head" : " board kept in place (steep view)"));
        // Everything tied to the board moved with it (the table surfaces); put the view panels back in front too.
        this.viewFollow.reanchor();
        if (this.onBoardHidden) {
            this.onBoardHidden();
            this.onBoardHidden = null;
        }
        this.fadeStage = "in";
        this.fadeTime = 0;
    }

    /** The start screen, the move-back message, results, the accusation and the end screen appear in front of the current view. */
    private updateViewSurfaces(dt: number): void {
        const phase = this.flow.getPhase();
        const serial = this.flow.getPhaseSerial();
        if (phase !== this.viewPhase || serial !== this.viewSerial) {
            this.viewPhase = phase;
            this.viewSerial = serial;
            // The narration line is borrowed from the table for results and the question.
            this.placement.restore(this.narrationRoot);
            this.viewFollow.show(this.viewMembers(phase), this.viewExtent(phase));
        }
        this.viewFollow.update(dt);
    }

    private viewExtent(phase: Phase) {
        switch (phase) {
            case "opening":
                return VIEW_EXTENTS.start;
            case "accusation":
            case "accuseWarn":
                return VIEW_EXTENTS.accusation;
            case "verdict":
            case "end":
            case "recap":
            case "final":
                return VIEW_EXTENTS.end;
            default:
                return VIEW_EXTENTS.result;
        }
    }

    /** Empty for every phase whose surfaces stay over the table. */
    private viewMembers(phase: Phase): ViewMember[] {
        switch (phase) {
            case "opening":
                return [
                    { object: this.promptUI.startRoot, offset: VIEW_SLOTS.start },
                    { object: this.promptUI.beginRoot, offset: VIEW_SLOTS.begin },
                    { object: this.promptUI.storyNextRoot, offset: VIEW_SLOTS.begin },
                ];
            case "result":
                return [
                    { object: this.narrationRoot, offset: VIEW_SLOTS.result },
                    { object: this.promptUI.resultNextRoot, offset: VIEW_SLOTS.resultNext },
                ];
            case "accusation":
                return [
                    { object: this.narrationRoot, offset: VIEW_SLOTS.question },
                    { object: this.accuseRaoRoot, offset: VIEW_SLOTS.accuseRao },
                    { object: this.accuseMeeraRoot, offset: VIEW_SLOTS.accuseMeera },
                ];
            case "accuseWarn":
                return [
                    { object: this.narrationRoot, offset: VIEW_SLOTS.question },
                    { object: this.promptUI.confirmProceedRoot, offset: VIEW_SLOTS.accuseRao },
                    { object: this.promptUI.confirmBackRoot, offset: VIEW_SLOTS.accuseMeera },
                ];
            case "verdict":
            case "end":
            case "recap":
                return [
                    { object: this.endRoot, offset: VIEW_SLOTS.end },
                    { object: this.promptUI.resultNextRoot, offset: VIEW_SLOTS.endNext },
                ];
            case "final":
                return [
                    { object: this.endRoot, offset: VIEW_SLOTS.end },
                    { object: this.playAgainRoot, offset: VIEW_SLOTS.playAgain },
                ];
            default:
                return [];
        }
    }

    private tableSurfaces(): PlacedSurface[] {
        return [
            { object: this.narrationRoot, local: UI_SLOTS.narration },
            { object: this.counterRoot, local: UI_SLOTS.status },
            { object: this.claimRoot, local: BUBBLE.slots.rao.bubble },
            { object: this.promptUI.claimNextRoot, local: BUBBLE.slots.rao.next },
            { object: this.promptUI.toastRoot, local: UI_SLOTS.toast },
            { object: this.promptUI.recenterRoot, local: UI_SLOTS.recenter },
            { object: this.raoOrderRoot, local: UI_SLOTS.raoOrder },
            { object: this.meeraOrderRoot, local: UI_SLOTS.meeraOrder },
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
