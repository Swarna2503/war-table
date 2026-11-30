/**
 * WarTableRules
 * Owns: pure game data - spoken copy, rounds, orders, correct answers, army move
 *   offsets, the accusation and the end screen.
 * Inputs: none.
 * Must not: touch the scene, UI or timing.
 *
 * ROUNDS[i] pairs with WarTableRoundSets.ROUND_SETS[i]; the flow picks both up
 * by index.
 */
import { GeneralId } from "./WarTableContracts";

export interface Claim {
    general: GeneralId;
    sentence: string;
}

export interface RoundRules {
    /** Speaking order. */
    claims: Claim[];
    /** Banner order text per general. */
    orders: { rao: string; meera: string };
    /** General whose claim is false. */
    falseClaim: GeneralId;
    /** General whose order loses no soldiers. */
    correct: GeneralId;
    /** Extra line shown alone after the claims, or null. */
    promptAfterClaims: string | null;
    resultGood: string;
    resultBad: string;
    /** Army z offset in cm for a good / bad order. */
    moveGoodDz: number;
    moveBadDz: number;
}

/** Rounds in a full game; used by the round label. */
export const TOTAL_ROUNDS = 3;

export const OPENING_LINE = "One general is a traitor. Look closer.";

export const ACCUSATION_QUESTION = "Who is the traitor?";
/** The general whose accusation wins. */
export const TRAITOR: GeneralId = "rao";
export const END_WIN_TITLE = "You win!";
export const END_LOSE_TITLE = "You lose.";
export const END_EXPLANATION = "Rao's scout was with the enemy.";

export function roundLabel(roundNumber: number): string {
    return "Round " + roundNumber + " of " + TOTAL_ROUNDS;
}

export const ROUNDS: RoundRules[] = [
    {
        claims: [
            { general: "rao", sentence: "Enemy abandoned the camp. March in." },
            { general: "meera", sentence: "It's too quiet. Hold back." },
        ],
        orders: { rao: "March in", meera: "Hold back" },
        falseClaim: "rao",
        correct: "meera",
        promptAfterClaims: "Look closer, then pinch",
        resultGood: "You waited. Soldiers safe.",
        resultBad: "Ambush at the camp!",
        moveGoodDz: 1,
        moveBadDz: -3,
    },
    {
        claims: [
            { general: "meera", sentence: "The bridge is sound; cross it." },
            { general: "rao", sentence: "Wade the river instead." },
        ],
        orders: { rao: "Wade river", meera: "Cross bridge" },
        falseClaim: "meera",
        correct: "rao",
        promptAfterClaims: null,
        resultGood: "Safely across the river.",
        resultBad: "The bridge gave way!",
        moveGoodDz: -5,
        moveBadDz: -3,
    },
    {
        claims: [
            { general: "rao", sentence: "My scout holds the hill; climb it." },
            { general: "meera", sentence: "Take the valley road." },
        ],
        orders: { rao: "Climb hill", meera: "Take valley" },
        falseClaim: "rao",
        correct: "meera",
        promptAfterClaims: null,
        resultGood: "The valley was clear.",
        resultBad: "Trapped on the hill!",
        moveGoodDz: -5,
        moveBadDz: -3,
    },
];
