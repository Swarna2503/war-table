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
    resultGood: string;
    resultBad: string;
    /** Army z offset in cm for a good / bad order. */
    moveGoodDz: number;
    moveBadDz: number;
}

/** Rounds in a full game; used by the round label. */
export const TOTAL_ROUNDS = 3;

/** The start screen, which waits for Begin. */
export const START_LINES = ["One general is a traitor.", "Move left or right to find clues.", "Then choose who to trust."];
/** Smaller line under the start lines. */
export const START_NOTE = "Red soldiers are enemies.";
export const BEGIN_LABEL = "Begin";
export const NEXT_LABEL = "Next";
/** Shown in every round while both order banners are up. */
export const ORDER_PROMPT = "Check both sides. Then pick an order.";

export const ACCUSATION_QUESTION = "Who is the traitor?";
/** The general whose accusation wins. */
export const TRAITOR: GeneralId = "rao";
export const END_WIN_TITLE = "You win!";
export const END_LOSE_TITLE = "You lose.";
export const END_EXPLANATION = "Rao's man helped the enemy.";

export function roundLabel(roundNumber: number): string {
    return "Round " + roundNumber + " of " + TOTAL_ROUNDS;
}

export const ROUNDS: RoundRules[] = [
    {
        claims: [
            { general: "rao", sentence: "The enemy left. March in." },
            { general: "meera", sentence: "It's too quiet. Wait here." },
        ],
        orders: { rao: "March in", meera: "Wait here" },
        falseClaim: "rao",
        correct: "meera",
        resultGood: "Safe! An enemy hid behind the tent.",
        resultBad: "Ambush! An enemy hid behind the tent.",
        moveGoodDz: 1,
        moveBadDz: -3,
    },
    {
        claims: [
            { general: "meera", sentence: "The bridge is safe. Use it." },
            { general: "rao", sentence: "Walk through the river instead." },
        ],
        orders: { rao: "Walk in river", meera: "Use bridge" },
        falseClaim: "meera",
        correct: "rao",
        resultGood: "Safe! The bridge was broken.",
        resultBad: "The broken bridge fell!",
        moveGoodDz: -5,
        moveBadDz: -3,
    },
    {
        claims: [
            { general: "rao", sentence: "My man holds the hill. Go up." },
            { general: "meera", sentence: "Go through the valley." },
        ],
        orders: { rao: "Go uphill", meera: "Use valley" },
        falseClaim: "rao",
        correct: "meera",
        resultGood: "Safe! Enemies waited on the hill.",
        resultBad: "Ambush! Enemies waited on the hill.",
        moveGoodDz: -5,
        moveBadDz: -3,
    },
];
