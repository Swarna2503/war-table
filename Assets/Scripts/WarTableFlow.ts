/**
 * WarTableFlow
 * Owns: the game state machine - sole owner of phase, round and soldier count, and the phase timer.
 *   The start screen, claims and results wait for a pinch; only the round label and movement are timed.
 *   Rounds 2 and 3 also wait until the user is back at the starting viewing position.
 * Inputs: none (plain class; ports and settings come through the constructor).
 * Must not: access the scene, build UI or geometry, or schedule engine events.
 */
import {
    ArmyPort,
    BoardPort,
    EndView,
    FlowSettings,
    GeneralId,
    LOG_PREFIX,
    NarrationView,
    OrdersView,
    Phase,
    PromptView,
    ViewerPort,
} from "./WarTableContracts";
import {
    ACCUSATION_QUESTION,
    ACCUSE_ANYWAY,
    ACCUSE_WARNING,
    CHOOSE_AGAIN,
    LOOK_AGAIN,
    ORDER_ANYWAY,
    ORDER_WARNING,
    POINTS_ACCUSATION_UNPROVEN,
    ROUND3_REACTIONS,
    endTitle,
    scoreBreakdown,
    ScoreParts,
    EVIDENCE_FOUND,
    EVIDENCE_NEEDED,
    finalLines,
    lostLine,
    ORDER_PROMPT,
    POINTS_ACCUSATION,
    POINTS_EVIDENCE,
    POINTS_SABOTEUR,
    POINTS_SAFE_ORDER,
    REACTIONS,
    recapTitle,
    RESULT_GOOD,
    roundLabel,
    RoundRules,
    ROUNDS,
    SABOTEUR_FOUND,
    TRAITOR,
    VERDICT_LOSE,
    VERDICT_WIN,
} from "./WarTableRules";

/** How long the proof message and "Evidence found" stay up. */
const NOTE_SECONDS = 1.6;

export class WarTableFlow {
    private phase: Phase = "placing";
    /** Index into ROUNDS; -1 before the first round. */
    private roundIndex: number = -1;
    private soldiers: number;
    private lastChoice: GeneralId | null = null;
    /** Null until the accusation of the current game. */
    private won: boolean | null = null;
    /** Clues marked this game, one flag per round. */
    private marked: boolean[] = [false, false, false];
    private score: number = 0;
    /** Safe orders given this game, and whether the accusation had 2+ clues behind it. */
    private safeOrders: number = 0;
    private proven: boolean = false;
    /** Whether the bonus saboteur of round 2 was found this game; he is not evidence. */
    private saboteurFound: boolean = false;
    /** The order or accusation waiting behind a warning. */
    private pendingOrder: GeneralId | null = null;
    private pendingAccused: GeneralId | null = null;
    /** 0-based page of the recap while in "recap". */
    private recapPage: number = 0;
    private toastRemaining: number = 0;

    /** Seconds left before timerNext runs; meaningful only while timerNext is set. */
    private timerRemaining: number = 0;
    private timerNext: (() => void) | null = null;
    /** Counts every phase entry, so views can re-place themselves even when the phase name repeats (recap pages). */
    private phaseSerial: number = 0;
    /** Runs once the board has been re-placed and faded in (movement, accusation). Null for a round start. */
    private afterRecenter: (() => void) | null = null;

    constructor(
        private readonly narration: NarrationView,
        private readonly orders: OrdersView,
        private readonly endScreen: EndView,
        private readonly board: BoardPort,
        private readonly army: ArmyPort,
        private readonly prompts: PromptView,
        private readonly viewer: ViewerPort,
        private readonly settings: FlowSettings
    ) {
        this.soldiers = settings.startingSoldiers;
    }

    /** Begins a game. Ignored unless the flow is still in "placing". */
    start(): void {
        if (this.phase !== "placing") {
            return;
        }
        this.newGame();
    }

    /** Leaves the start screen for round 1; returns whether it was accepted. */
    begin(): boolean {
        if (this.phase !== "opening") {
            return false;
        }
        this.enterRecenter(0);
        return true;
    }

    /** Moves on from the claim being shown; returns whether it was accepted. */
    nextClaim(): boolean {
        if (this.phase === "reaction1") {
            this.enterReaction(1);
            return true;
        }
        if (this.phase === "reaction2") {
            this.enterClaim(0);
            return true;
        }
        if (this.phase === "claim1") {
            this.enterClaim(1);
            return true;
        }
        if (this.phase === "claim2") {
            this.enterInvestigation();
            return true;
        }
        return false;
    }

    /** Moves on from a result, the score screen or a recap page; returns whether it was accepted. */
    nextResult(): boolean {
        if (this.phase === "result") {
            this.afterResult();
            return true;
        }
        if (this.phase === "verdict") {
            this.enterPhase("end");
            this.endScreen.showEnd(endTitle(!!this.won, this.proven), scoreBreakdown(this.scoreParts()), false);
            this.prompts.showResultNext();
            return true;
        }
        if (this.phase === "end") {
            this.enterRecap(0);
            return true;
        }
        if (this.phase === "recap") {
            if (this.recapPage + 1 < ROUNDS.length) {
                this.enterRecap(this.recapPage + 1);
            } else {
                this.enterFinal();
            }
            return true;
        }
        return false;
    }

    /** True while a round's board, with its clues, is up. */
    private boardUp(): boolean {
        return (
            this.roundIndex >= 0 &&
            (this.phase === "roundLabel" ||
                this.phase === "reaction1" ||
                this.phase === "reaction2" ||
                this.phase === "claim1" ||
                this.phase === "claim2" ||
                this.phase === "investigation" ||
                this.phase === "movement" ||
                this.phase === "result" ||
                this.phase === "orderWarn" ||
                this.phase === "accuseWarn" ||
                this.phase === "accusation")
        );
    }

    /**
     * Marks the clue on the board as evidence. Accepted once per round, while the
     * round's board is up; returns whether it was accepted.
     */
    markEvidence(): boolean {
        if (!this.boardUp() || this.marked[this.roundIndex]) {
            return false;
        }
        this.marked[this.roundIndex] = true;
        this.score += POINTS_EVIDENCE;
        print(`${LOG_PREFIX} evidence marked in round ${this.roundIndex + 1} (score ${this.score})`);
        this.refreshStatus();
        this.board.showEvidenceTick(this.roundIndex);
        this.prompts.showToast(EVIDENCE_FOUND);
        this.toastRemaining = NOTE_SECONDS;
        if (this.phase === "accusation") {
            this.orders.setAccusationEnabled(this.hasProof());
        }
        return true;
    }

    /**
     * Marks the bonus saboteur of round 2: points, but not one of the pieces of evidence
     * an accusation needs. Accepted once per game; returns whether it was accepted.
     */
    markSaboteur(): boolean {
        if (!this.boardUp() || this.roundIndex !== 1 || this.saboteurFound) {
            return false;
        }
        this.saboteurFound = true;
        this.score += POINTS_SABOTEUR;
        print(`${LOG_PREFIX} saboteur found (score ${this.score})`);
        this.refreshStatus();
        this.board.showSaboteurTick(this.roundIndex);
        this.prompts.showToast(SABOTEUR_FOUND, true);
        this.toastRemaining = NOTE_SECONDS;
        return true;
    }

    getSaboteurFound(): boolean {
        return this.saboteurFound;
    }

    /** Whether enough evidence is in to accuse: any two of the three clues. */
    hasProof(): boolean {
        return this.getEvidenceCount() >= EVIDENCE_NEEDED;
    }

    /** Restarts at the start screen. Accepted only on the end screen; returns whether it was. */
    playAgain(): boolean {
        if (this.phase !== "final") {
            return false;
        }
        print(`${LOG_PREFIX} play again`);
        this.newGame();
        // Same shared placement as every round start: fade, re-place at the current eye, fade in.
        this.viewer.recenterBoard(() => undefined);
        return true;
    }

    /**
     * Takes an accusation after the last round. With fewer than 2 clues it first shows a
     * warning (see confirmWarning); returns whether it was accepted.
     */
    accuse(general: GeneralId): boolean {
        if (this.phase !== "accusation") {
            return false;
        }
        if (!this.hasProof()) {
            this.enterPhase("accuseWarn");
            this.pendingAccused = general;
            this.orders.hideAll();
            this.narration.showNarration(ACCUSE_WARNING);
            this.prompts.showConfirm(ACCUSE_ANYWAY, CHOOSE_AGAIN);
            return true;
        }
        this.finishAccusation(general);
        return true;
    }

    /**
     * The warning's buttons: `proceed` is "Accuse anyway" / "Order", otherwise "Choose again" /
     * "Look again", which returns to the accusation or the investigation with everything available.
     */
    confirmWarning(proceed: boolean): boolean {
        if (this.phase === "accuseWarn" && this.pendingAccused) {
            const general = this.pendingAccused;
            this.pendingAccused = null;
            if (proceed) {
                this.finishAccusation(general);
            } else {
                this.enterAccusation();
            }
            return true;
        }
        if (this.phase === "orderWarn" && this.pendingOrder) {
            const general = this.pendingOrder;
            this.pendingOrder = null;
            if (proceed) {
                this.applyOrder(general);
            } else {
                this.enterInvestigation();
            }
            return true;
        }
        return false;
    }

    private finishAccusation(general: GeneralId): void {
        // Leave the accusation before any view call so a second pinch is rejected.
        this.enterPhase("verdict");
        const won = general === TRAITOR;
        this.lastChoice = general;
        this.won = won;
        this.proven = this.hasProof();
        if (won) {
            this.score += this.hasProof() ? POINTS_ACCUSATION : POINTS_ACCUSATION_UNPROVEN;
        }
        print(`${LOG_PREFIX} accused ${general}: ${won ? "win" : "loss"} (score ${this.score})`);
        this.orders.hideAll();
        this.narration.hideAll();
        this.prompts.hideToast();
        this.board.hideRoundSet();
        const verdict = won ? VERDICT_WIN : VERDICT_LOSE;
        this.endScreen.showEnd(verdict.title, verdict.body, false);
        this.prompts.showResultNext();
    }

    /** Starts a waiting round once the user is back, or advances the phase timer (one transition per call). */
    update(dt: number): void {
        if (this.toastRemaining > 0) {
            this.toastRemaining -= dt;
            if (this.toastRemaining <= 0) {
                this.prompts.hideToast();
            }
        }
        if (this.phase === "recenter") {
            if (!this.viewer.isRecentering()) {
                const next = this.afterRecenter;
                this.afterRecenter = null;
                if (next) {
                    next();
                } else {
                    this.beginRound(this.roundIndex);
                }
            }
            return;
        }
        if (this.timerNext === null) {
            return;
        }
        this.timerRemaining -= dt;
        if (this.timerRemaining > 0) {
            return;
        }
        const next = this.timerNext;
        this.clearTimer();
        next();
    }

    /**
     * Accepts an order only during the investigation; returns whether it was accepted.
     * Without this round's clue marked it first shows a warning (see confirmWarning).
     */
    chooseOrder(general: GeneralId): boolean {
        if (this.phase !== "investigation") {
            return false;
        }
        if (!this.marked[this.roundIndex]) {
            this.enterPhase("orderWarn");
            this.pendingOrder = general;
            this.orders.hideAll();
            this.narration.showNarration(ORDER_WARNING);
            this.prompts.showConfirm(ORDER_ANYWAY, LOOK_AGAIN);
            return true;
        }
        this.applyOrder(general);
        return true;
    }

    private applyOrder(general: GeneralId): void {
        const rules = this.currentRound();
        const good = general === rules.correct;
        const losses = good ? 0 : Math.min(this.settings.lossPerBadOrder, this.soldiers);

        this.lastChoice = general;
        print(`${LOG_PREFIX} order accepted: ${general} (${good ? "good" : "bad"}, losses ${losses})`);
        // The user may have leaned to find the clue: re-place the board in front of them, then animate.
        this.recenterThen("movement", () => {
            this.orders.lockOrder(general);
            const durationSeconds = this.settings.timings.movement;
            // The pine would hide the soldiers wading through the middle of the river.
            this.board.setOccludersVisible(rules.plans[general] !== "river");
            this.army.beginMove({
                plan: rules.plans[general],
                losses: losses,
                ambush: !good,
                durationSeconds: durationSeconds,
            });
            this.startTimer(durationSeconds, () => this.enterResult(good, losses));
        });
    }

    /** Fades the board out, re-places it at the current eye, fades in, then runs `next` (still in `phase`). */
    private recenterThen(phase: Phase, next: () => void): void {
        // Leaving the current phase first, so a second pinch is rejected.
        this.enterPhase("recenter");
        this.orders.hideAll();
        this.narration.hideMessage();
        this.afterRecenter = () => {
            this.enterPhase(phase);
            next();
        };
        this.viewer.recenterBoard(() => undefined);
    }

    getPhaseSerial(): number {
        return this.phaseSerial;
    }

    getPhase(): Phase {
        return this.phase;
    }

    /** 1-based; 0 before round 1. */
    getRoundNumber(): number {
        return this.roundIndex + 1;
    }

    getSoldierCount(): number {
        return this.soldiers;
    }

    getEvidenceCount(): number {
        return this.marked.filter((flag) => flag).length;
    }

    getScore(): number {
        return this.score;
    }

    getLastChoice(): GeneralId | null {
        return this.lastChoice;
    }

    /** Null until the accusation; then whether it named the traitor. */
    getWon(): boolean | null {
        return this.won;
    }

    /** Clears every trace of the previous game, then shows the start screen. */
    private newGame(): void {
        this.clearTimer();
        this.roundIndex = -1;
        this.soldiers = this.settings.startingSoldiers;
        this.lastChoice = null;
        this.won = null;
        this.marked = [false, false, false];
        this.score = 0;
        this.safeOrders = 0;
        this.proven = false;
        this.saboteurFound = false;
        this.pendingOrder = null;
        this.pendingAccused = null;
        this.recapPage = 0;
        this.toastRemaining = 0;
        this.prompts.hideToast();
        this.refreshStatus();
        this.endScreen.hideAll();
        this.narration.hideAll();
        this.orders.hideAll();
        this.board.hideRoundSet();
        this.army.restoreAll();
        this.enterOpening();
    }

    /** Untimed: waits for begin. */
    private enterOpening(): void {
        this.enterPhase("opening");
        this.narration.setStatusVisible(false);
        this.narration.hideMessage();
        this.board.hideRoundSet();
        this.prompts.showStart();
    }

    private beginRound(index: number): void {
        this.roundIndex = index;
        this.enterPhase("roundLabel");
        this.army.resetPositions();
        this.orders.hideAll();
        this.board.showRoundSet(index);
        this.narration.showRoundLabel(roundLabel(this.getRoundNumber()));
        this.startTimer(this.settings.timings.roundLabel, () =>
            this.lastChoice === null ? this.enterClaim(0) : this.enterReaction(0)
        );
    }

    /**
     * Start of every round (and Begin): the board fades out, is re-placed in front of the user's
     * head and fades in with this round's set. Untimed: update() watches for the end of the fade.
     */
    private enterRecenter(index: number): void {
        this.roundIndex = index;
        this.enterPhase("recenter");
        this.orders.hideAll();
        this.narration.hideMessage();
        this.viewer.recenterBoard(() => {
            this.army.resetPositions();
            this.board.showRoundSet(index);
        });
    }

    /**
     * Rounds 2 and 3, before the claims: the general followed last speaks first, then the
     * other. Neither says whether that order was right. Untimed: waits for nextClaim.
     */
    private enterReaction(index: 0 | 1): void {
        const trusted: GeneralId = this.lastChoice as GeneralId;
        let speaker: GeneralId = index === 0 ? trusted : trusted === "rao" ? "meera" : "rao";
        let line = index === 0 ? REACTIONS[speaker].trusted : REACTIONS[speaker].ignored;
        if (this.roundIndex === 2) {
            // Round 3 answers the bridge: Meera first, then Rao.
            speaker = index === 0 ? "meera" : "rao";
            line = ROUND3_REACTIONS[trusted][speaker];
        }
        this.enterPhase(index === 0 ? "reaction1" : "reaction2");
        this.narration.showClaim(speaker, line);
        this.prompts.showClaimNext();
    }

    /** claimIndex 0 is "claim1", 1 is "claim2". Untimed: waits for nextClaim. */
    private enterClaim(claimIndex: 0 | 1): void {
        const claim = this.currentRound().claims[claimIndex];
        this.enterPhase(claimIndex === 0 ? "claim1" : "claim2");
        this.narration.showClaim(claim.general, claim.sentence);
        this.prompts.showClaimNext();
    }

    /** Untimed: waits for chooseOrder. */
    private enterInvestigation(): void {
        const rules = this.currentRound();
        this.enterPhase("investigation");
        this.narration.showNarration(ORDER_PROMPT);
        this.orders.showOrders(rules.orders.rao, rules.orders.meera);
    }

    private enterResult(good: boolean, losses: number): void {
        const rules = this.currentRound();
        this.soldiers = Math.max(0, this.soldiers - losses);
        if (good) {
            this.safeOrders++;
            this.score += POINTS_SAFE_ORDER;
        }
        this.enterPhase("result");
        this.board.setOccludersVisible(true);
        this.army.finishMove();
        this.orders.hideAll();
        this.narration.showNarration(good ? RESULT_GOOD : lostLine(rules.badLead, losses));
        this.prompts.showResultNext();
    }

    private afterResult(): void {
        const nextIndex = this.roundIndex + 1;
        if (nextIndex >= ROUNDS.length) {
            this.recenterThen("accusation", () => this.enterAccusation());
        } else {
            this.enterRecenter(nextIndex);
        }
    }

    /** Untimed: waits for accuse. The last round's set and clue stay on the board. */
    private enterAccusation(): void {
        this.enterPhase("accusation");
        this.army.resetPositions();
        this.narration.showNarration(ACCUSATION_QUESTION);
        this.orders.showAccusation();
        this.orders.setAccusationEnabled(this.hasProof());
    }

    /** One page per round, each with Next. */
    private enterRecap(page: number): void {
        this.enterPhase("recap");
        this.recapPage = page;
        this.endScreen.showEnd(recapTitle(page + 1), ROUNDS[page].recap, false);
        this.prompts.showResultNext();
    }

    /** The score again, with Play again. */
    private enterFinal(): void {
        this.enterPhase("final");
        this.endScreen.showEnd(endTitle(!!this.won, this.proven), finalLines(this.scoreParts()), true);
    }

    private scoreParts(): ScoreParts {
        return {safeOrders: this.safeOrders, clues: this.getEvidenceCount(), saboteur: this.saboteurFound, won: !!this.won, proven: this.proven};
    }

    private refreshStatus(): void {
        this.narration.setStatus(this.soldiers, this.getEvidenceCount(), this.score);
    }

    private currentRound(): RoundRules {
        return ROUNDS[this.roundIndex];
    }

    /** The only place phase changes. Drops any pending timer and pinch prompt. */
    private enterPhase(to: Phase): void {
        this.clearTimer();
        this.prompts.hideAll();
        // Nothing may share the screen with a bubble, warning, result or panel: the note and the
        // top line (which belongs to the investigation and result screens) go with the old phase.
        this.prompts.hideToast();
        this.toastRemaining = 0;
        this.refreshStatus();
        this.narration.setStatusVisible(to === "investigation" || to === "result");
        const from = this.phase;
        this.phase = to;
        this.phaseSerial++;
        print(`${LOG_PREFIX} phase ${from} -> ${to} (round ${this.getRoundNumber()}, soldiers ${this.soldiers})`);
    }

    private startTimer(seconds: number, next: () => void): void {
        this.timerRemaining = seconds;
        this.timerNext = next;
    }

    private clearTimer(): void {
        this.timerRemaining = 0;
        this.timerNext = null;
    }
}
