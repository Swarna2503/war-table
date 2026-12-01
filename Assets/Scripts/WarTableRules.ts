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
import { GeneralId, MovePlan } from "./WarTableContracts";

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
    /** Where the army walks for each general's order. */
    plans: { rao: MovePlan; meera: MovePlan };
    /** Opening words of the result after a bad order; the loss count follows. */
    badLead: string;
    /** What this round's clue shows, for the recap page. */
    recap: string;
}

/** Rounds in a full game; used by the round label. */
export const TOTAL_ROUNDS = 3;

/** The start screen, which waits for Begin. */
export const STORY_LINES = ["The enemy marches on your city.", "Your generals, Rao and Meera, disagree on every move.", "One of them is secretly working for the enemy."];
export const START_LINES = ["Move to look behind things.", "Pinch clues to collect evidence.", "Then choose who to trust."];
/** Smaller line under the start lines. */
export const START_NOTE = "Red soldiers are enemies.";
export const BEGIN_LABEL = "Begin";
export const NEXT_LABEL = "Next";
/** Shown in every round while both order banners are up. */
export const ORDER_PROMPT = "Check both sides.\nThen pick an order.";
/** Shown before round 2 or 3 while the user is away from the starting viewing position. */
export const RECENTER_PROMPT = "Move back to the center.";

export const RESULT_GOOD = "Your army is safe.";
/** "Ambush! 3 soldiers lost." */
export function lostLine(lead: string, lost: number): string {
    return lead + " " + lost + (lost === 1 ? " soldier" : " soldiers") + " lost.";
}

export const POINTS_SAFE_ORDER = 100;
export const POINTS_EVIDENCE = 50;
export const POINTS_ACCUSATION = 300;
export const EVIDENCE_FOUND = "Evidence found";
export const NEED_PROOF = "The council needs proof.";

export function rankFor(score: number): string {
    return score >= 650 ? "Master Strategist" : score >= 350 ? "Captain" : "Recruit";
}
export function statusLine(soldiers: number, evidence: number, score: number): string {
    return "Soldiers " + soldiers + " \u00b7 Evidence " + evidence + " \u00b7 Score " + score;
}
export function finalLines(score: number): string {
    return "Final score " + score + "\nRank: " + rankFor(score);
}
export function recapTitle(roundNumber: number): string {
    return "Recap " + roundNumber + " of " + TOTAL_ROUNDS;
}

export const ACCUSATION_QUESTION = "Who is the traitor?";
/** The general whose accusation wins. */
export const TRAITOR: GeneralId = "rao";
export const END_WIN_TITLE = "You win!";
export const END_LOSE_TITLE = "You lose.";

export function roundLabel(roundNumber: number): string {
    return "Round " + roundNumber + " of " + TOTAL_ROUNDS;
}

export const ROUNDS: RoundRules[] = [
    {
        claims: [
            { general: "rao", sentence: "The enemy left.\nMarch in." },
            { general: "meera", sentence: "It's too quiet.\nWait here." },
        ],
        orders: { rao: "March in", meera: "Wait here" },
        falseClaim: "rao",
        correct: "meera",
        plans: { rao: "tent", meera: "stay" },
        badLead: "Ambush!",
        recap: "An enemy hid behind the tent.\nRao said the enemy had left.\nThat was a lie.",
    },
    {
        claims: [
            { general: "meera", sentence: "The bridge is safe.\nUse it." },
            { general: "rao", sentence: "Walk through the\nriver instead." },
        ],
        orders: { rao: "Walk in river", meera: "Use bridge" },
        falseClaim: "meera",
        correct: "rao",
        plans: { rao: "river", meera: "bridge" },
        badLead: "The bridge fell!",
        recap: "A support snapped: the bridge\nwas broken. Meera was mistaken,\nthe river was the safe way.",
    },
    {
        claims: [
            { general: "rao", sentence: "My man holds the hill.\nGo up." },
            { general: "meera", sentence: "Go through\nthe valley." },
        ],
        orders: { rao: "Go uphill", meera: "Use valley" },
        falseClaim: "rao",
        correct: "meera",
        plans: { rao: "hill", meera: "valley" },
        badLead: "Ambush!",
        recap: "Rao's man pointed red soldiers\nup the hill. Rao planned the\nambush: he is the traitor.",
    },
];
