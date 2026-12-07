/**
 * WarTableContracts
 * Owns: shared types, stable names and the ports between flow, board, army and UI.
 * Inputs: none.
 * Must not: hold state, game rules, geometry or scene access.
 */
import type { Collapse } from "./WarTableLayout";

/** Prefix for every log line of this experience. */
export const LOG_PREFIX = "[WarTable]";

export type GeneralId = "rao" | "meera";

/** Which of a round's two hidden truths is on the board. */
export type Truth = "A" | "B";

/** What happens to the army after a wrong order. */
export type BadEffect = "ambush" | "hunger" | "collapse" | "swept";

/** Everything drawn at random for one game. */
export interface Story {
    traitor: GeneralId;
    /** One per round. */
    truths: Truth[];
    /**
     * Which of rounds 1 and 2 (index 0 or 1) the traitor lies in; in the other one the loyal
     * general makes an honest mistake. In round 3 the traitor is always wrong.
     */
    lieRound: 0 | 1;
    /** Who speaks first, one per round. */
    first: GeneralId[];
    /** Which of the three wordings (0..2) each general uses, one per round. */
    wording: { rao: number; meera: number }[];
}

export type Phase =
    | "placing"
    | "opening"
    | "recenter"
    | "roundLabel"
    /** Rounds 2 and 3: the general followed last, then the other, react before the claims. */
    | "reaction1"
    | "reaction2"
    | "claim1"
    | "claim2"
    | "investigation"
    | "movement"
    | "result"
    | "accusation"
    /** What happened to the accused, before the score; Next leads to the score. */
    | "verdict"
    /** Final score and rank; Next leads to the recap. */
    | "end"
    /** One page per round, each with Next. */
    | "recap"
    /** Final score again, with Play again. */
    | "final";

/** How the army walks after an order; each is a route over this round's terrain. */
export type MovePlan = "stay" | "tent" | "river" | "bridge" | "valley" | "hill";

/** Read-only description of one UI element, reported by the UI modules. */
export interface ElementView {
    id: string;
    visible: boolean;
    text: string;
    worldCorners: vec3[];
    target: SceneObject | null;
}

export interface ClueVisibility {
    id: string;
    fraction: number;
}

export interface Snapshot {
    phase: Phase;
    /** 1-based; 0 before the first round. */
    round: number;
    soldierCount: number;
    /** Clues marked so far (0..3); the saboteur is not counted. */
    evidence: number;
    saboteurFound: boolean;
    score: number;
    visibleSoldierCount: number;
    elements: ElementView[];
    visibleClueParts: string[];
    lastChoice: GeneralId | null;
    /** Null until the first game starts. */
    traitor: GeneralId | null;
    won: boolean | null;
}

/** Plain point in WarTableRoot-local centimetres. A Lens vec3 satisfies it. */
export interface Vec3Like {
    x: number;
    y: number;
    z: number;
}

/** The only timed phases; every other step waits for a pinch. */
export interface FlowTimings {
    roundLabel: number;
    movement: number;
}

export interface FlowSettings {
    timings: FlowTimings;
    startingSoldiers: number;
    lossPerBadOrder: number;
    /** Debugging and tests: the parts of the story to fix; null draws everything at random. */
    forcedStory: () => Partial<Story> | null;
}

/** Subset of WarTableNarrationUI used by the flow. */
export interface NarrationView {
    showNarration(text: string): void;
    showRoundLabel(text: string): void;
    showClaim(general: GeneralId, sentence: string): void;
    hideMessage(): void;
    /** The top line: "Soldiers 12 · Evidence 0 · Score 0". */
    setStatus(soldiers: number, evidence: number, score: number): void;
    setStatusVisible(visible: boolean): void;
    hideAll(): void;
}

/** Subset of WarTablePromptUI used by the flow. */
export interface PromptView {
    showStart(): void;
    showClaimNext(): void;
    showResultNext(): void;
    /** A short note over the board; stays until hideToast. Survives hideAll. */
    showToast(text: string, big?: boolean): void;
    hideToast(): void;
    hideAll(): void;
}

/** Subset of WarTableOrdersUI used by the flow. */
export interface OrdersView {
    showOrders(raoOrder: string, meeraOrder: string): void;
    lockOrder(general: GeneralId): void;
    showAccusation(): void;
    /** Dims the accusation buttons until the proof is in; they still report pinches. */
    setAccusationEnabled(enabled: boolean): void;
    hideAll(): void;
}

/** Subset of WarTableEndUI used by the flow. */
export interface EndView {
    /** `withPlayAgain` adds the Play again button; Next comes from the prompt UI. */
    showEnd(title: string, body: string, withPlayAgain: boolean): void;
    hideAll(): void;
}

/** Where the user stands, as far as the flow needs to know. */
export interface ViewerPort {
    /**
     * Fades the board out, re-places it in front of the user's current head (calling
     * `onHidden` while it is invisible), then fades it in again.
     */
    recenterBoard(onHidden: () => void): void;
    /** True from recenterBoard until the fade-in has finished. */
    isRecentering(): boolean;
}

/** Round-specific terrain, occluders and clue on the board. */
export interface BoardPort {
    /** Takes in a new game's story: the traitor's colour for the spy (round 3) and each round's hidden truth. */
    setStory(story: Story): void;
    showRoundSet(roundIndex: number): void;
    hideRoundSet(): void;
    /** Shows or hides this round's big hiding pieces (tent, pine, boulder); the clue stays as it is. */
    setOccludersVisible(visible: boolean): void;
    /** The small tick above a round's evidence clue, once it is marked. */
    showEvidenceTick(roundIndex: number): void;
    /** The small tick above a round's saboteur, once he is found. */
    showSaboteurTick(roundIndex: number): void;
}

/** The current round's trap, as the army controller sees it. */
export interface HazardPort {
    /** How many red soldiers this round brings out after a bad order. */
    getAmbushCount(): number;
    /** The crossing that gives way under this round's lost soldiers, or null. */
    getCollapse(): Collapse | null;
    /** 0 = standing, 1 = fallen. */
    setCollapse(progress: number): void;
}

export interface MoveCommand {
    /** The route every living soldier walks. */
    plan: MovePlan;
    /** Number of soldiers that fall, fade and are removed. */
    losses: number;
    /** What the wrong order brings; null for a safe order. */
    effect: BadEffect | null;
    durationSeconds: number;
}

export interface ArmyPort {
    beginMove(command: MoveCommand): void;
    /** Jumps the running move to its final state. Safe to call when idle. */
    finishMove(): void;
    /** Living soldiers return home and enemies hide; fallen soldiers stay gone. */
    resetPositions(): void;
    /** New game: every soldier stands at home again and enemies hide. */
    restoreAll(): void;
}

/** One soldier piece built by the scene builder and driven by the army controller. */
export interface UnitHandle {
    id: string;
    object: SceneObject;
    /** Base (feet) position, local to the object's parent. */
    home: Vec3Like;
    /** Child that carries the meshes, so idle motion never fights the army's walk. */
    body?: SceneObject;
    /** 1 = opaque; below 1 the piece is alpha blended. */
    setAlpha(alpha: number): void;
}
