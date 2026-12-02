/**
 * WarTableAutoplay
 * DEBUG ONLY. Plays the game from inside the Lens (presses Begin, Next, banners, clues and the
 * accusation through the same flow calls the buttons make), moves the camera along scripted
 * offsets and logs, at every step: the board's position relative to the camera, whether it is
 * centred, the panels showing with their screen bounds (clipped / overlapping flagged), the status
 * line, score and phase. OFF unless AUTOPLAY.game in WarTableLayout is set; never ship it on.
 * Owns: the scripted games A-D and the log lines. Must not: be read by any game code.
 */
import { GeneralId, LOG_PREFIX, Phase, Snapshot } from "./WarTableContracts";
import { WarTableFlow } from "./WarTableFlow";

const TAG = LOG_PREFIX + " [AUTOPLAY]";
const SHOT_DWELL_SECONDS = 8;
const CENTRED_TOLERANCE = 0.08;

export interface AutoplayHost {
    flow: WarTableFlow;
    camera: Camera;
    boardRoot: SceneObject;
    snapshot(): Snapshot;
    pressClue(round: number): void;
    pressSaboteur(round: number): void;
    createEvent(name: string): any;
}

interface Rect {
    id: string;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
}

export class WarTableAutoplay {
    private readonly camera: Camera;
    private readonly flow: WarTableFlow;
    private basePosition: vec3 = vec3.zero();
    private baseRotation: quat = quat.quatIdentity();
    private posed = false;
    private offsetRight = 0;
    private offsetUp = 0;
    private yawDeg = 0;
    private pitchDeg = 0;
    private lastPhase: Phase = "placing";
    private shots = 0;

    constructor(private readonly host: AutoplayHost) {
        this.camera = host.camera;
        this.flow = host.flow;
        host.createEvent("UpdateEvent").bind(() => this.tick());
    }

    run(game: string): void {
        this.sleep(1.5).then(() => {
            const t = this.camera.getTransform();
            this.basePosition = t.getWorldPosition();
            this.baseRotation = t.getWorldRotation();
            print(`${TAG} game ${game} starts`);
            return this.play(game);
        }).then(
            () => print(`${TAG} game ${game} DONE`),
            (e) => print(`${TAG} game ${game} FAILED: ${e}`)
        );
    }

    // ---------------------------------------------------------------- Games ----

    private async play(game: string): Promise<void> {
        await this.waitPhase("opening");
        if (game === "D") {
            await this.dwell("D start screen: reset the preview camera now", 16);
        } else {
            await this.sleep(1.5);
            this.report("start screen settled");
            print(`${TAG} SHOT start screen`);
            await this.sleep(1);
        }
        const clues = game === "C";
        // B: lean 30 cm left, C: 30 cm right and 20 cm up, after pinching the clue and before choosing an order.
        // A: 30 cm right + turned 40 deg left; B: the same, head tilted down 20 deg and 20 cm up; C: lean right + up.
        const leanRight = game === "A" || game === "B" || game === "C" ? 30 : 0;
        const leanUp = game === "B" || game === "C" ? 20 : 0;
        this.yawDeg = game === "A" || game === "B" ? 40 : 0;
        this.pitchDeg = game === "B" ? -20 : 0;
        const moveBeforeNext = 0;
        const up = 0;
        const accused: GeneralId = game === "C" ? "meera" : "rao";
        this.flow.begin();
        for (let round = 1; round <= 3; round++) {
            await this.playRound(round, game, clues, leanRight, leanUp);
            if (game === "D" && round === 2) {
                // Round 2 was dwelt on inside playRound.
            }
            await this.shot("result round " + round);
            if (moveBeforeNext !== 0 || up !== 0) {
                this.moveBy(moveBeforeNext, up);
                this.log(`camera moved: total ${this.offsetRight} cm right, ${this.offsetUp} cm up`);
                await this.sleep(0.4);
            }
            this.flow.nextResult();
            if (round < 3) {
                await this.waitNotPhases(["result", "recenter"]);
                await this.sleep(0.3);
                this.log(`round ${round + 1} board after Next`);
                this.report("after Next into round " + (round + 1));
            }
        }
        await this.waitPhase("accusation");
        await this.shot("accusation");
        this.flow.accuse(accused);
        await this.sleep(0.5);
        await this.waitPhase("verdict");
        await this.shot("verdict");
        for (let i = 0; i < 6 && this.flow.getPhase() !== "final"; i++) {
            this.flow.nextResult();
            await this.sleep(1);
            if (this.flow.getPhase() === "end" || this.flow.getPhase() === "recap") {
                await this.shot("screen " + this.flow.getPhase());
            }
        }
        await this.waitPhase("final");
        await this.shot("final");
        if (game === "C") {
            this.log("Play again (camera currently " + this.offsetRight + " cm right)");
            this.flow.playAgain();
            await this.waitPhase("opening");
            await this.sleep(1.5);
            this.report("after Play again");
            await this.shot("start screen after Play again");
            this.flow.begin();
            await this.playRound(1, game, false, 0, 0);
            await this.shot("result round 1 of the second game");
        }
    }

    private async playRound(round: number, game: string, clues: boolean, leanRight: number, leanUp: number): Promise<void> {
        await this.waitPhases(["reaction1", "claim1"]);
        await this.sleep(0.5);
        await this.shot("round " + round + " start");
        for (let i = 0; i < 4 && this.flow.getPhase() !== "investigation"; i++) {
            this.report("speech " + this.flow.getPhase() + " round " + round);
            this.flow.nextClaim();
            await this.sleep(0.8);
        }
        await this.waitPhase("investigation");
        this.report("investigation round " + round);
        if ((leanRight !== 0 || leanUp !== 0) && (round === 1 || round === 3)) {
            // Relative to the board, which re-centres on the camera at every round start.
            this.moveBy(leanRight, leanUp);
            this.log(`LEAN: camera now ${this.offsetRight} cm right, ${this.offsetUp} cm up of the start`);
            await this.sleep(0.4);
        }
        if (clues) {
            const before = this.flow.getEvidenceCount();
            this.host.pressClue(round - 1);
            await this.sleep(0.3);
            this.log(`clue round ${round}: ${this.flow.getEvidenceCount() > before ? "found" : "NOT ACCEPTED (not visible from here?)"}`);
            if (round === 2) {
                const found = this.flow.getSaboteurFound();
                this.host.pressSaboteur(1);
                await this.sleep(0.3);
                this.log(`saboteur: ${!found && this.flow.getSaboteurFound() ? "found" : "NOT ACCEPTED (not visible from here?)"}`);
            }
            this.report("investigation after clue round " + round);
        }
        if (game === "D" && round === 2) {
            await this.dwell("D round 2 investigation: reset the preview camera now", 16);
        }
        await this.shot("investigation round " + round);
        const order: GeneralId = round === 2 ? "meera" : "rao";
        this.flow.chooseOrder(order);
        await this.sleep(0.5);
        if (leanRight !== 0 || leanUp !== 0) {
            await this.waitPhase("movement");
            await this.sleep(0.6);
            this.report("MOVEMENT after lean, round " + round);
            print(`${TAG} SHOT movement round ${round}`);
        }
        if (game === "E" && round === 1) {
            // Turn 30 degrees left while the army moves; the result must re-centre board and panel.
            await this.waitPhase("movement");
            await this.sleep(0.5);
            this.report("E movement, before the turn");
            this.yawDeg = 30;
            this.moveBy(0, 0);
            this.log("E: turned 30 deg left during the movement");
        }
        await this.waitPhase("result");
        await this.sleep(0.6);
    }

    // ------------------------------------------------------------- Camera ----

    /** Moves the user (head tracking is suspended so the pose holds) relative to where they started. */
    private moveBy(right: number, up: number): void {
        const tracking = this.camera.getSceneObject().getComponent("Component.DeviceTracking") as DeviceTracking;
        if (tracking) {
            tracking.enabled = false;
        }
        this.posed = true;
        this.offsetRight += right;
        this.offsetUp += up;
        this.applyPose();
    }

    private applyPose(): void {
        const t = this.camera.getTransform();
        const rightAxis = this.baseRotation.multiplyVec3(vec3.right());
        t.setWorldPosition(
            this.basePosition.add(rightAxis.uniformScale(this.offsetRight)).add(new vec3(0, this.offsetUp, 0))
        );
        t.setWorldRotation(
            this.baseRotation
                .multiply(quat.angleAxis(this.yawDeg * Math.PI / 180, vec3.up()))
                .multiply(quat.angleAxis(this.pitchDeg * Math.PI / 180, vec3.right()))
        );
    }

    private tick(): void {
        if (this.posed) {
            this.applyPose();
        }
        const phase = this.flow.getPhase();
        if (phase !== this.lastPhase) {
            this.lastPhase = phase;
            this.report("phase " + phase);
        }
    }

    // ------------------------------------------------------------ Reports ----

    private log(text: string): void {
        print(`${TAG} ${text}`);
    }

    private async shot(label: string): Promise<void> {
        this.shots++;
        this.report(label);
        print(`${TAG} SHOT ${this.shots} ${label}`);
        await this.sleep(0.7);
        this.report(label + " SETTLED");
        await this.sleep(SHOT_DWELL_SECONDS - 0.7);
    }

    private async dwell(label: string, seconds: number): Promise<void> {
        print(`${TAG} DWELL ${label} (${seconds} s)`);
        for (let s = 0; s < seconds; s++) {
            this.boardLine("dwell");
            await this.sleep(1);
        }
        this.report("after dwell");
    }

    /** Board and camera relation: where the board sits relative to the eye, and whether it is centred. */
    private boardLine(label: string): void {
        const cam = this.camera.getTransform();
        const eye = cam.getWorldPosition();
        const root = this.host.boardRoot.getTransform();
        const toRoot = root.getWorldPosition().sub(eye);
        const back = cam.forward;
        const flatBack = new vec3(back.x, 0, back.z).normalize();
        const flatRight = new vec3(flatBack.z, 0, -flatBack.x).uniformScale(-1);
        const ahead = -toRoot.dot(flatBack);
        const lateral = toRoot.dot(new vec3(-flatBack.z, 0, flatBack.x));
        const height = toRoot.y;
        const local = root.getInvertedWorldTransform().multiplyPoint(eye);
        const screen = this.camera.worldSpaceToScreenSpace(root.getWorldPosition());
        const centred = Math.abs(screen.x - 0.5) < CENTRED_TOLERANCE;
        void flatRight;
        const flags: string[] = [];
        if (Math.abs(ahead - 80) > 3) {
            flags.push("DISTANCE-NOT-80");
        }
        if (Math.abs(height + 20) > 3) {
            flags.push("HEIGHT-NOT-MINUS-20");
        }
        if (Math.abs(lateral) > 3) {
            flags.push("OFF-CENTRE-SIDEWAYS");
        }
        if (!centred) {
            flags.push("BOARD-ORIGIN-NOT-CENTRED-IN-VIEW");
        }
        this.log(
            `${label}: board origin ${ahead.toFixed(1)} cm ahead, ${height.toFixed(1)} cm vertical, ${lateral.toFixed(1)} cm sideways of the eye; ` +
                `eye in board-local (${local.x.toFixed(1)}, ${local.y.toFixed(1)}, ${local.z.toFixed(1)}); ` +
                `board origin on screen (${screen.x.toFixed(2)}, ${screen.y.toFixed(2)}) ${centred ? "centred" : "NOT centred"}` +
                (flags.length ? " FLAG " + flags.join(",") : "")
        );
    }

    private report(label: string): void {
        const snap = this.host.snapshot();
        this.boardLine(label);
        const rects: Rect[] = [];
        let status = "(not showing)";
        const shown: string[] = [];
        const story: string[] = [];
        for (let i = 0; i < snap.elements.length; i++) {
            const el = snap.elements[i];
            if (!el.visible) {
                continue;
            }
            const rect = this.screenRect(el.id, el.worldCorners);
            if (el.id === "statusLine") {
                status = el.text;
            }
            const clipped = rect.behind || rect.x0 < 0 || rect.x1 > 1 || rect.y0 < 0 || rect.y1 > 1;
            if (/claim|banner|accuse|endDialog|narration/i.test(el.id) && el.text) {
                story.push(`${el.id}="${el.text.split("\n").join(" / ")}"`);
            }
            shown.push(
                `${el.id} [x ${rect.x0.toFixed(2)}..${rect.x1.toFixed(2)}, y ${rect.y0.toFixed(2)}..${rect.y1.toFixed(2)}]` +
                    (rect.behind ? " BEHIND-CAMERA" : "") +
                    (clipped ? " FLAG-CLIPPED" : "")
            );
            rects.push(rect);
        }
        if (story.length) {
            this.log(`${label}: TEXT traitor ${snap.traitor}: ${story.join("; ")}`);
        }
        const overlaps: string[] = [];
        for (let i = 0; i < rects.length; i++) {
            for (let j = i + 1; j < rects.length; j++) {
                const a = rects[i];
                const b = rects[j];
                const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
                const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
                if (w > 0.002 && h > 0.002) {
                    overlaps.push(`${a.id}/${b.id}`);
                }
            }
        }
        this.log(
            `${label}: phase ${snap.phase}, round ${snap.round}, soldiers ${snap.soldierCount}, evidence ${snap.evidence}, ` +
                `saboteur ${snap.saboteurFound}, score ${snap.score}; status line "${status}"; ` +
                `panels: ${shown.length ? shown.join("; ") : "none"}` +
                (overlaps.length ? "; FLAG-OVERLAP " + overlaps.join(", ") : "")
        );
    }

    private screenRect(id: string, corners: vec3[]): Rect & { behind: boolean } {
        const inverse = this.camera.getTransform().getInvertedWorldTransform();
        let x0 = 9;
        let x1 = -9;
        let y0 = 9;
        let y1 = -9;
        let behind = false;
        for (let i = 0; i < corners.length; i++) {
            if (inverse.multiplyPoint(corners[i]).z > -1) {
                behind = true;
            }
            const p = this.camera.worldSpaceToScreenSpace(corners[i]);
            x0 = Math.min(x0, p.x);
            x1 = Math.max(x1, p.x);
            y0 = Math.min(y0, p.y);
            y1 = Math.max(y1, p.y);
        }
        return { id: id, x0: x0, x1: x1, y0: y0, y1: y1, behind: behind };
    }

    // ------------------------------------------------------------ Waiting ----

    private sleep(seconds: number): Promise<void> {
        return new Promise<void>((resolve) => {
            const event = this.host.createEvent("DelayedCallbackEvent");
            event.bind(() => resolve());
            event.reset(seconds);
        });
    }

    private async waitUntil(test: () => boolean, what: string, timeoutSeconds: number = 40): Promise<void> {
        let waited = 0;
        while (!test()) {
            await this.sleep(0.1);
            waited += 0.1;
            if (waited > timeoutSeconds) {
                throw new Error("timed out waiting for " + what + " (phase " + this.flow.getPhase() + ")");
            }
        }
    }

    private waitPhase(phase: Phase): Promise<void> {
        return this.waitUntil(() => this.flow.getPhase() === phase, phase);
    }

    private waitPhases(phases: Phase[]): Promise<void> {
        return this.waitUntil(() => phases.indexOf(this.flow.getPhase()) >= 0, phases.join("/"));
    }

    private waitNotPhases(phases: Phase[]): Promise<void> {
        return this.waitUntil(() => phases.indexOf(this.flow.getPhase()) < 0, "leaving " + phases.join("/"));
    }
}
