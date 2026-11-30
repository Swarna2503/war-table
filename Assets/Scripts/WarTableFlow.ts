/**
 * WarTableFlow
 * Owns: the game state machine - sole owner of phase, round and soldier count, and the phase timer.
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
} from "./WarTableContracts";
import {
    ACCUSATION_QUESTION,
    END_EXPLANATION,
    END_LOSE_TITLE,
    END_WIN_TITLE,
    OPENING_LINES,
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

    /** Restarts at the opening. Accepted only on the end screen; returns whether it was. */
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

    /** Advances the phase timer. At most one timed transition happens per call. */
    update(dt: number): void {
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

    /** Clears every trace of the previous game, then shows the opening. */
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

    private enterOpening(): void {
        this.enterPhase("opening");
        this.narration.setSoldierCount(this.soldiers);
        this.narration.setCounterVisible(false);
        this.board.hideRoundSet();
        this.showOpeningLine(0);
    }

    /** Each opening line gets the full opening time; round 1 follows the last. */
    private showOpeningLine(index: number): void {
        this.narration.showNarration(OPENING_LINES[index]);
        this.startTimer(this.settings.timings.opening, () => {
            if (index + 1 < OPENING_LINES.length) {
                this.showOpeningLine(index + 1);
            } else {
                this.beginRound(0);
            }
        });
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

    /** claimIndex 0 is "claim1", 1 is "claim2". */
    private enterClaim(claimIndex: 0 | 1): void {
        const claim = this.currentRound().claims[claimIndex];
        this.enterPhase(claimIndex === 0 ? "claim1" : "claim2");
        this.narration.showClaim(claim.general, claim.sentence);
        this.startTimer(this.settings.timings.claim, () => {
            if (claimIndex === 0) {
                this.enterClaim(1);
            } else {
                this.afterClaims();
            }
        });
    }

    private afterClaims(): void {
        const prompt = this.currentRound().promptAfterClaims;
        if (prompt === null) {
            this.enterInvestigation();
            return;
        }
        this.enterPhase("prompt");
        this.narration.showNarration(prompt);
        this.startTimer(this.settings.timings.round1Prompt, () => this.enterInvestigation());
    }

    /** Untimed: waits for chooseOrder. */
    private enterInvestigation(): void {
        const rules = this.currentRound();
        this.enterPhase("investigation");
        this.narration.hideMessage();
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
        this.startTimer(this.settings.timings.result, () => this.afterResult());
    }

    private afterResult(): void {
        const nextIndex = this.roundIndex + 1;
        if (nextIndex < ROUNDS.length) {
            this.beginRound(nextIndex);
        } else {
            this.enterAccusation();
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

    /** The only place phase changes. Drops any pending timer so no callback goes stale. */
    private enterPhase(to: Phase): void {
        this.clearTimer();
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
