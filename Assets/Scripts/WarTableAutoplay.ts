/**
 * WarTableAutoplay
 * DEBUG ONLY. Plays the game from inside the Lens (presses Begin, Next, banners, clues and the
 * accusation through the same flow calls the buttons make), moves the camera along scripted
 * offsets and logs, at every step: the board's position relative to the camera, whether it is
 * centred, the panels showing with their screen bounds (clipped / overlapping flagged), the status
 * line, score and phase. OFF unless AUTOPLAY.game in WarTableLayout is set; never ship it on.
 * Game "V" plays four fixed stories that between them cover both truths of every round, and checks
 * (against its own hand-written copy of the expected text) that claims match banners and speakers,
 * that the hidden clue cannot be seen from the start zone and can from 30 cm to a side, and that
 * results, reactions and recaps are right.
 * Owns: the scripted games A-E and V and the log lines. Must not: be read by any game code.
 */
import { ClueVisibility, GeneralId, LOG_PREFIX, Phase, Snapshot, Story, Truth } from "./WarTableContracts";
import { DEBUG_STORY, EYES } from "./WarTableLayout";
import { WarTableFlow } from "./WarTableFlow";

const TAG = LOG_PREFIX + " [AUTOPLAY]";
const SHOT_DWELL_SECONDS = 8;
const CENTRED_TOLERANCE = 0.08;
const STORY_DWELL_SECONDS = 1.5;
const LOOK_BACK_DEG = 17;

export interface AutoplayHost {
    flow: WarTableFlow;
    camera: Camera;
    boardRoot: SceneObject;
    snapshot(): Snapshot;
    pressClue(round: number): void;
    pressSaboteur(round: number): void;
    clueVisibility(eye: vec3): ClueVisibility[];
    evidenceId(): string;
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
        if (game === "V") {
            await this.playStories();
            return;
        }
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

    // -------------------------------------------------------------- Stories ----

    private failures = 0;
    private passes = 0;

    private check(ok: boolean, what: string): void {
        if (ok) {
            this.passes++;
        } else {
            this.failures++;
        }
        this.log(`${ok ? "ok  " : "FAIL"} ${what}`);
    }

    private async playStories(): Promise<void> {
        try {
            for (let g = 0; g < STORY_GAMES.length; g++) {
                await this.playStory(g + 1, STORY_GAMES[g]);
                if (g + 1 < STORY_GAMES.length) {
                    this.flow.playAgain();
                    await this.waitPhase("opening");
                    await this.sleep(1.5);
                }
            }
        } finally {
            DEBUG_STORY.force = null;
            this.log(`STORY CHECKS: ${this.passes} passed, ${this.failures} failed`);
        }
    }

    private textOf(id: string): string {
        const element = this.host.snapshot().elements.filter((e) => e.id === id && e.visible)[0];
        return element ? element.text.split("\n").join("|") : "";
    }

    private async playStory(number: number, game: StoryGame): Promise<void> {
        const story = game.story;
        const name = (g: GeneralId) => (g === "rao" ? "Rao" : "Meera");
        const other = (g: GeneralId): GeneralId => (g === "rao" ? "meera" : "rao");
        DEBUG_STORY.force = story;
        this.log(`story game ${number}: ${JSON.stringify(story)} orders ${game.good ? "all right" : "all wrong"}`);
        this.flow.begin();
        let soldiers = 12;
        let followed: GeneralId = "rao";
        let lastGood = false;
        const timesWrong = { rao: 0, meera: 0 };
        for (let round = 1; round <= 3; round++) {
            const i = round - 1;
            const truth = story.truths[i];
            const tag = `game ${number} round ${round}${truth}`;
            const expected = EXPECTED[i][truth];
            const right: GeneralId = rightIn(story, i);
            const bannerOf = (g: GeneralId) => (g === right ? expected.right : expected.wrong);
            await this.waitPhases(["reaction1", "claim1"]);
            await this.sleep(0.6);
            if (round > 1) {
                const speakers = [followed, other(followed)];
                for (let k = 0; k < 2; k++) {
                    const said = this.textOf("claimPanel");
                    this.log(`${tag} reaction: ${said}`);
                    this.check(said.indexOf(name(speakers[k]) + "|") === 0, `${tag} reaction ${k + 1} is ${name(speakers[k])}'s`);
                    if (round === 3) {
                        const key = (k === 0 ? "followed " : "passed ") + ((k === 0) === lastGood ? "right" : "wrong");
                        const wanted = `${name(speakers[k])}|${RIVER_LINES[story.truths[1]][key][speakers[k]]}`;
                        this.check(said === wanted, `${tag} reaction ${k + 1} follows what happened (${key})`);
                    }
                    this.flow.nextClaim();
                    await this.sleep(0.8);
                }
            }
            const order = [story.first[i], other(story.first[i])];
            for (let k = 0; k < 2; k++) {
                const speaker = order[k];
                const wanted = `${name(speaker)}|${CLAIMS[bannerOf(speaker)][story.wording[i][speaker]]}`;
                const said = this.textOf("claimPanel");
                this.check(said === wanted, `${tag} claim ${k + 1} "${said}" matches ${name(speaker)}'s order ${bannerOf(speaker)}`);
                this.flow.nextClaim();
                await this.sleep(0.8);
            }
            await this.waitPhase("investigation");
            await this.sleep(0.5);
            for (const g of ["rao", "meera"] as GeneralId[]) {
                const banner = this.textOf(g + "Banner");
                this.check(banner === `${name(g)}|${bannerOf(g)}`, `${tag} banner "${banner}"`);
                // Counted from what is on screen against this round's hidden truth.
                if (banner !== `${name(g)}|${expected.right}`) {
                    timesWrong[g]++;
                }
            }
            const shown = this.host.snapshot().visibleClueParts.slice().sort().join(",");
            this.check(shown === expected.parts.slice().sort().join(","), `${tag} clue pieces on the board: ${shown}`);
            this.check(this.host.evidenceId() === expected.parts[0], `${tag} evidence is ${this.host.evidenceId()}`);
            this.checkSight(tag, expected.parts);
            const before = this.flow.getEvidenceCount();
            this.host.pressClue(i);
            this.check(this.flow.getEvidenceCount() === before, `${tag} a pinch from the start marks nothing`);
            // Lean 30 cm to the side (left past the pine, which shows the river best) and keep looking at the board.
            const lean = round === 2 ? -30 : 30;
            this.yawDeg = (LOOK_BACK_DEG * lean) / 30;
            this.moveBy(lean, 0);
            await this.sleep(0.5);
            this.host.pressClue(i);
            await this.sleep(0.3);
            this.check(this.flow.getEvidenceCount() === before + 1, `${tag} a pinch from 30 cm to the ${lean < 0 ? "left" : "right"} marks evidence`);
            // Game 2 hides all three B variants: it holds longer here for screenshots.
            await this.shot(`${tag} from the side`, number === 2 ? 20 : STORY_DWELL_SECONDS);
            this.yawDeg = 0;
            this.moveBy(-lean, 0);
            await this.sleep(0.4);
            followed = game.good ? right : other(right);
            lastGood = game.good;
            this.flow.chooseOrder(followed);
            await this.waitPhase("movement");
            await this.sleep(1.7);
            print(`${TAG} SHOT ${tag} movement`);
            await this.waitPhase("result");
            await this.sleep(0.8);
            const losses = game.good ? 0 : expected.losses;
            soldiers -= losses;
            const line = this.textOf("narrationPanel");
            this.check(line === (game.good ? "Your army is safe." : expected.bad), `${tag} result "${line}"`);
            const snap = this.host.snapshot();
            this.check(snap.soldierCount === soldiers && snap.visibleSoldierCount === soldiers, `${tag} ${snap.soldierCount} soldiers (${snap.visibleSoldierCount} figures), expected ${soldiers}`);
            await this.shot(`${tag} result`, STORY_DWELL_SECONDS);
            this.flow.nextResult();
            await this.sleep(0.3);
        }
        const loyal = other(story.traitor);
        this.check(timesWrong[story.traitor] === 2 && timesWrong[loyal] === 1,
            `game ${number} traitor ${name(story.traitor)} wrong ${timesWrong[story.traitor]} times, loyal ${name(loyal)} wrong ${timesWrong[loyal]}`);
        await this.waitPhase("accusation");
        await this.sleep(0.8);
        this.flow.accuse(story.traitor);
        await this.waitPhase("verdict");
        await this.sleep(0.5);
        const verdict = this.textOf("endDialog");
        this.check(verdict.indexOf(`${name(story.traitor)} is caught.`) === 0, `game ${number} verdict "${verdict}"`);
        this.flow.nextResult();
        await this.sleep(0.5);
        for (let page = 0; page < 3; page++) {
            this.flow.nextResult();
            await this.sleep(0.8);
            const truth = story.truths[page];
            const right: GeneralId = rightIn(story, page);
            const wanted = EXPECTED[page][truth].recap(name(story.traitor), name(right), name(other(right)), other(right) === story.traitor);
            const said = this.textOf("endDialog");
            this.check(said === wanted, `game ${number} recap ${page + 1}${truth}: "${said}"`);
            await this.shot(`game ${number} recap ${page + 1}`, STORY_DWELL_SECONDS);
        }
        this.flow.nextResult();
        await this.waitPhase("final");
        await this.sleep(0.5);
    }

    /** Every hidden piece: unseen from the whole start zone, recognisable from 30 cm to a side. */
    private checkSight(tag: string, parts: string[]): void {
        const worst: { [id: string]: number } = {};
        const best: { [id: string]: number } = {};
        for (const dx of [-8, 0, 8]) {
            for (const dy of [-8, 0, 8]) {
                for (const dz of [-8, 0, 8]) {
                    const eye = new vec3(EYES.start.x + dx, EYES.start.y + dy, EYES.start.z + dz);
                    for (const r of this.host.clueVisibility(eye)) {
                        worst[r.id] = Math.max(worst[r.id] || 0, r.fraction);
                    }
                }
            }
        }
        for (const side of [EYES.revealLeft, EYES.revealRight]) {
            for (const r of this.host.clueVisibility(new vec3(side.x, side.y, side.z))) {
                best[r.id] = Math.max(best[r.id] || 0, r.fraction);
            }
        }
        for (const id of parts) {
            this.check(worst[id] !== undefined && worst[id] <= 0.001, `${tag} ${id} hidden from the start zone (most seen ${(worst[id] || 0).toFixed(4)})`);
            // The two splintered deck ends are one clue; each side shows one of them well.
            const floor = id.indexOf("r2_brokenEnd") === 0 ? 0.4 : 0.65;
            this.check(best[id] >= floor, `${tag} ${id} seen from 30 cm to a side (${(best[id] || 0).toFixed(2)})`);
        }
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

    private async shot(label: string, dwellSeconds: number = SHOT_DWELL_SECONDS): Promise<void> {
        this.shots++;
        this.report(label);
        print(`${TAG} SHOT ${this.shots} ${label}`);
        await this.sleep(0.7);
        this.report(label + " SETTLED");
        await this.sleep(dwellSeconds - 0.7);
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

// ---------------------------------------------------------- Story games ----
// Fixed stories and the text they must produce, written by hand from the design brief.

interface StoryGame {
    story: Story;
    /** True: the right order every round; false: the wrong one every round. */
    good: boolean;
}

function words(w0: number, w1: number, w2: number): { rao: number; meera: number }[] {
    return [{ rao: w0, meera: w1 }, { rao: w1, meera: w2 }, { rao: w2, meera: w0 }];
}

/** The loyal general is right in the lie round and in round 3, the traitor in the other. */
function rightIn(story: Story, i: number): GeneralId {
    const loyal: GeneralId = story.traitor === "rao" ? "meera" : "rao";
    return i === 2 || i === story.lieRound ? loyal : story.traitor;
}

const STORY_GAMES: StoryGame[] = [
    { good: false, story: { traitor: "rao", truths: ["A", "A", "A"], lieRound: 0, first: ["rao", "meera", "rao"], wording: words(0, 1, 2) } },
    { good: false, story: { traitor: "meera", truths: ["B", "B", "B"], lieRound: 1, first: ["meera", "rao", "meera"], wording: words(1, 2, 0) } },
    { good: true, story: { traitor: "rao", truths: ["B", "A", "B"], lieRound: 1, first: ["meera", "meera", "meera"], wording: words(2, 0, 1) } },
    { good: true, story: { traitor: "meera", truths: ["A", "B", "A"], lieRound: 0, first: ["rao", "rao", "rao"], wording: words(2, 2, 2) } },
];

const CLAIMS: { [banner: string]: string[] } = {
    "March In": ["The enemy left the camp.|March in.", "Their camp stands empty.|Advance now.", "They have fled the camp.|Go forward."],
    "Wait Here": ["It is too quiet.|Wait here.", "Something feels wrong.|Hold here.", "Do not trust the calm.|Stay back."],
    "Use Bridge": ["The bridge is safe.|Use it.", "The bridge will hold.|Cross on it.", "Trust the old bridge.|March over it."],
    "Cross River": ["The river is safer.|Wade across.", "Walk through the river.|Avoid the bridge.", "Cross in the water.|Leave the bridge."],
    "Take Hill": ["The hill is clear.|Go up.", "High ground is safe.|Take the hill.", "No danger up there.|Climb the hill."],
    "Take Valley": ["The valley is safe.|Go through it.", "The low road is clear.|Take the valley.", "No danger down there.|Use the valley."],
};

interface Expected {
    right: string;
    wrong: string;
    /** First entry is the evidence. */
    parts: string[];
    losses: number;
    bad: string;
    recap(traitor: string, right: string, wrong: string, lied: boolean): string;
}

const EXPECTED: { [truth in Truth]: Expected }[] = [
    {
        A: {
            right: "Wait Here", wrong: "March In", parts: ["r1_campSoldier", "r1_campFire"], losses: 3, bad: "Ambush! 3 soldiers lost.",
            recap: (_, r, w, lied) => `The Hidden Soldier|An enemy hid behind the tent.|${w} ${lied ? "lied about the camp." : "was honestly wrong."}|${r} was right to wait.`,
        },
        B: {
            right: "March In", wrong: "Wait Here", parts: ["r1_coldCamp"], losses: 2, bad: "Your army waited for nothing.|2 soldiers lost to hunger.",
            recap: (_, r, w, lied) => `The Cold Camp|The camp was cold and empty.|${w} ${lied ? "lied about the camp." : "was honestly wrong."}|${r} was right to march.`,
        },
    },
    {
        A: {
            right: "Cross River", wrong: "Use Bridge", parts: ["r2_brokenSupport", "r2_brokenEndLeft", "r2_brokenEndRight", "r2_fallenDeck"], losses: 3,
            bad: "The bridge falls! 3 soldiers lost.",
            recap: (_, r, w, lied) => `The Broken Bridge|A saboteur snapped the bridge.|${w} ${lied ? "lied about the bridge." : "missed it, honestly."}|${r}'s river route was safe.`,
        },
        B: {
            right: "Use Bridge", wrong: "Cross River", parts: ["r2_cart", "r2_rapids", "r2_soundSpan"], losses: 3, bad: "The rapids swept 3 soldiers away.",
            recap: (_, r, w, lied) => `The Wild River|A cart sank in wild rapids.|${w} ${lied ? "lied about the river." : "missed it, honestly."}|${r}'s bridge route was safe.`,
        },
    },
    {
        A: {
            right: "Take Valley", wrong: "Take Hill", parts: ["r3_scout", "r3_enemy1", "r3_enemy2", "r3_enemy3"], losses: 3, bad: "Ambush! 3 soldiers lost.",
            recap: (t) => `The Hill Ambush|${t}'s man signaled the enemy.|They hid behind the rock.|${t} planned the ambush.`,
        },
        B: {
            right: "Take Hill", wrong: "Take Valley", parts: ["r3_signal", "r3_runner1", "r3_runner2", "r3_runner3"], losses: 3, bad: "Ambush! 3 soldiers lost.",
            recap: (t) => `The Valley Trap|${t}'s man signaled the enemy.|They headed for the valley.|${t} planned the ambush.`,
        },
    },
];

/** Round 3 reactions in full, by what the river held, whether the speaker had been right, whether they were followed. */
const RIVER_LINES: { [truth in Truth]: { [key: string]: { [id in GeneralId]: string } } } = {
    A: {
        "followed right": { rao: "That bridge was broken.|My river road won!", meera: "That bridge was broken.|The river was safer." },
        "passed wrong": { rao: "I missed the snapped post.|Never again, sire.", meera: "I missed the snapped post.|Forgive me, sire." },
        "followed wrong": { rao: "That post was snapped!|I'll make it right.", meera: "I misjudged the bridge.|Forgive me, sire." },
        "passed right": { rao: "Meera's bridge fell, sire.|Trust my sword.", meera: "Rao's bridge fell, sire.|Please weigh my words." },
    },
    B: {
        "followed right": { rao: "The bridge held firm!|Onward, my king.", meera: "The bridge held firm.|Care served us, sire." },
        "passed wrong": { rao: "I missed those rapids.|Never again, sire.", meera: "I missed those rapids.|Forgive me, sire." },
        "followed wrong": { rao: "Those rapids beat us!|I'll make it right.", meera: "I misjudged the river.|Forgive me, sire." },
        "passed right": { rao: "Meera nearly drowned|your army, sire!", meera: "Rao's river was wild.|Please take care, sire." },
    },
};
