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
    END_EXPLANATION,
    END_LOSE_TITLE,
    END_WIN_TITLE,
    ORDER_PROMPT,
    RECENTER_PROMPT,
    roundLabel,
    RoundRules,
    ROUNDS,
    TRAITOR,
} from "./WarTableRules";

export class WarTableFlow {
    private phase: Phase = "placing";
    /** Index into ROUNDS; -1 before the first round. */
    private roundIndex: number = -1;
    private soldiers: number;
    private lastChoice: GeneralId | null = null;
    /** Null until the accusation of the current game. */
    private won: boolean | null = null;

    /** Seconds left before timerNext runs; meaningful only while timerNext is set. */
    private timerRemaining: number = 0;
    private timerNext: (() => void) | null = null;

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
        this.beginRound(0);
        return true;
    }

    /** Moves on from the claim being shown; returns whether it was accepted. */
    nextClaim(): boolean {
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

    /** Moves on from the result being shown; returns whether it was accepted. */
    nextResult(): boolean {
        if (this.phase !== "result") {
            return false;
        }
        this.afterResult();
        return true;
    }

    /** Restarts at the start screen. Accepted only on the end screen; returns whether it was. */
    playAgain(): boolean {
        if (this.phase !== "end") {
            return false;
        }
        print(`${LOG_PREFIX} play again`);
        this.newGame();
        return true;
    }

    /** Accepts one accusation after the last round; returns whether it was accepted. */
    accuse(general: GeneralId): boolean {
        if (this.phase !== "accusation") {
            return false;
        }
        // Leave "accusation" before any view call so a second pinch is rejected.
        this.enterPhase("end");
        const won = general === TRAITOR;
        this.lastChoice = general;
        this.won = won;
        print(`${LOG_PREFIX} accused ${general}: ${won ? "win" : "loss"}`);
        this.orders.hideAll();
        this.narration.hideAll();
        this.board.hideRoundSet();
        this.endScreen.showEnd(won ? END_WIN_TITLE : END_LOSE_TITLE, END_EXPLANATION);
        return true;
    }

    /** Starts a waiting round once the user is back, or advances the phase timer (one transition per call). */
    update(dt: number): void {
        if (this.phase === "recenter") {
            if (this.viewer.isAtStartView()) {
                this.beginRound(this.roundIndex);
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

    /** Accepts an order only during the investigation; returns whether it was accepted. */
    chooseOrder(general: GeneralId): boolean {
        if (this.phase !== "investigation") {
            return false;
        }
        const rules = this.currentRound();
        const good = general === rules.correct;
        const losses = good ? 0 : Math.min(this.settings.lossPerBadOrder, this.soldiers);

        // Leave "investigation" before any view call so a second pinch is rejected.
        this.enterPhase("movement");
        this.narration.hideMessage();
        this.lastChoice = general;
        print(`${LOG_PREFIX} order accepted: ${general} (${good ? "good" : "bad"}, losses ${losses})`);

        const durationSeconds = this.settings.timings.movement;
        this.orders.lockOrder(general);
        this.army.beginMove({
            dz: good ? rules.moveGoodDz : rules.moveBadDz,
            losses: losses,
            ambush: !good,
            durationSeconds: durationSeconds,
        });
        this.startTimer(durationSeconds, () => this.enterResult(good, losses));
        return true;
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
        this.narration.setSoldierCount(this.soldiers);
        this.narration.setCounterVisible(false);
        this.narration.hideMessage();
        this.board.hideRoundSet();
        this.prompts.showStart();
    }

    private beginRound(index: number): void {
        this.roundIndex = index;
        this.enterPhase("roundLabel");
        this.army.resetPositions();
        this.orders.hideAll();
        this.narration.setCounterVisible(false);
        this.board.showRoundSet(index);
        this.narration.showRoundLabel(roundLabel(this.getRoundNumber()));
        this.startTimer(this.settings.timings.roundLabel, () => this.enterClaim(0));
    }

    /** Keeps this round's board hidden until the user is back. Untimed: update() watches for that. */
    private enterRecenter(index: number): void {
        this.roundIndex = index;
        this.enterPhase("recenter");
        this.army.resetPositions();
        this.orders.hideAll();
        this.narration.setCounterVisible(false);
        this.board.hideRoundSet();
        this.narration.showNarration(RECENTER_PROMPT);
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
        this.narration.setSoldierCount(this.soldiers);
        this.narration.setCounterVisible(true);
        this.orders.showOrders(rules.orders.rao, rules.orders.meera);
    }

    private enterResult(good: boolean, losses: number): void {
        const rules = this.currentRound();
        this.soldiers = Math.max(0, this.soldiers - losses);
        this.enterPhase("result");
        this.army.finishMove();
        this.orders.hideAll();
        this.narration.setSoldierCount(this.soldiers);
        this.narration.setCounterVisible(true);
        this.narration.showNarration(good ? rules.resultGood : rules.resultBad);
        this.prompts.showResultNext();
    }

    private afterResult(): void {
        const nextIndex = this.roundIndex + 1;
        if (nextIndex >= ROUNDS.length) {
            this.enterAccusation();
        } else if (this.viewer.isAtStartView()) {
            this.beginRound(nextIndex);
        } else {
            this.enterRecenter(nextIndex);
        }
    }

    /** Untimed: waits for accuse. The last round's set and clue stay on the board. */
    private enterAccusation(): void {
        this.enterPhase("accusation");
        this.army.resetPositions();
        this.narration.setCounterVisible(false);
        this.narration.showNarration(ACCUSATION_QUESTION);
        this.orders.showAccusation();
    }

    private currentRound(): RoundRules {
        return ROUNDS[this.roundIndex];
    }

    /** The only place phase changes. Drops any pending timer and pinch prompt. */
    private enterPhase(to: Phase): void {
        this.clearTimer();
        this.prompts.hideAll();
        const from = this.phase;
        this.phase = to;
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
