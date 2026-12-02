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
export const STORY_LINES = ["War stands at your gates.", "Rao and Meera command your armies.", "One secretly serves the enemy."];
export const START_LINES = ["Lean around objects to inspect.", "Pinch clues to collect evidence.", "Two clues help prove betrayal.", "Good orders and clues earn points."];
/** Smaller line under the start lines. */
export const START_NOTE = "Red soldiers are enemies.";
export const BEGIN_LABEL = "Begin";
export const NEXT_LABEL = "Next";
/** Shown in every round while both order banners are up. */
export const ORDER_PROMPT = "Look behind things.\nThen choose an order.";
/** Shown before round 2 or 3 while the user is away from the starting viewing position. */

export const RESULT_GOOD = "Your army is safe.";
/** "Ambush! 3 soldiers lost." */
export function lostLine(lead: string, lost: number): string {
    return lead + " " + lost + (lost === 1 ? " soldier" : " soldiers") + " lost.";
}

export const POINTS_SAFE_ORDER = 100;
export const POINTS_EVIDENCE = 50;
export const POINTS_ACCUSATION = 300;
/** A correct accusation made without 2 clues. */
export const POINTS_ACCUSATION_UNPROVEN = 100;
export const POINTS_SABOTEUR = 100;
export const EVIDENCE_FOUND = "Clue secured!";
export const SABOTEUR_FOUND = "Saboteur found!\nBonus points!";
/** Pieces of evidence the council needs before an accusation; the saboteur does not count. */
export const EVIDENCE_NEEDED = 2;
/** Warning when the user accuses with fewer than 2 clues. */
export const ACCUSE_WARNING = "Your evidence is incomplete.\nAccuse without proof?";
export const ACCUSE_ANYWAY = "Accuse anyway";
export const CHOOSE_AGAIN = "Choose again";
/** Warning when the user gives an order before pinching the round's clue. */
export const ORDER_WARNING = "No clue found this round.\nGive the order anyway?";
export const ORDER_ANYWAY = "Order";
export const LOOK_AGAIN = "Look again";

/** Rank needs proof: "Master Strategist" takes 750+ points AND a correct accusation with 2+ clues; otherwise it caps at "Captain". */
export function rankFor(score: number, provenWin: boolean = false): string {
    if (score >= 750 && provenWin) {
        return "Master Strategist";
    }
    return score >= 400 ? "Captain" : "Recruit";
}
/** Ending title: proven win, unproven win, or loss. */
export function endTitle(won: boolean, proven: boolean): string {
    return won ? (proven ? "Victory!" : "Lucky guess") : "Defeat.";
}
export interface ScoreParts {
    safeOrders: number;
    clues: number;
    saboteur: boolean;
    won: boolean;
    proven: boolean;
}
export function scoreTotal(p: ScoreParts): number {
    return p.safeOrders * POINTS_SAFE_ORDER + p.clues * POINTS_EVIDENCE + (p.saboteur ? POINTS_SABOTEUR : 0) + verdictPoints(p.won, p.proven);
}
export function verdictPoints(won: boolean, proven: boolean): number {
    return won ? (proven ? POINTS_ACCUSATION : POINTS_ACCUSATION_UNPROVEN) : 0;
}
/** The score screen: one short line per part, then the total and the rank line. */
export function scoreBreakdown(p: ScoreParts): string {
    const total = scoreTotal(p);
    const rank = rankFor(total, p.won && p.proven);
    const lines = ["Safe orders " + p.safeOrders + " x " + POINTS_SAFE_ORDER, "Clues " + p.clues + " x " + POINTS_EVIDENCE];
    if (p.saboteur) {
        lines.push("Saboteur +" + POINTS_SABOTEUR);
    }
    lines.push("Verdict +" + verdictPoints(p.won, p.proven));
    lines.push("Total " + total);
    lines.push("Rank: " + rank + "\n" + RANK_LINES[rank]);
    return lines.join("\n");
}
export function statusLine(soldiers: number, evidence: number, score: number): string {
    return "Soldiers " + soldiers + " \u00b7 Evidence " + evidence + " \u00b7 Score " + score;
}
export const RANK_LINES: { [rank: string]: string } = {
    Recruit: "You are learning the art of war.",
    Captain: "You lead with skill and courage.",
    "Master Strategist": "You saw through the enemy's plan.",
};
export function finalLines(p: ScoreParts): string {
    const total = scoreTotal(p);
    return "Final score " + total + "\nRank: " + rankFor(total, p.won && p.proven);
}
export function recapTitle(roundNumber: number): string {
    return RECAP_TITLES[roundNumber - 1];
}
export const RECAP_TITLES = ["The Hidden Soldier", "The Broken Bridge", "The Hill Ambush"];

export const ACCUSATION_QUESTION = "Three battles tested your trust.\nWho betrayed your kingdom?";
/** The general whose accusation wins. */
export const TRAITOR: GeneralId = "rao";
/** The verdict page before the score: first sentence as title, the rest as two short lines. */
export const VERDICT_WIN = { title: "Rao is caught.", body: "The enemy paid him.\nYour city stands." };
export const VERDICT_LOSE = { title: "Meera is jailed.", body: "Rao opens the gates.\nYour city falls." };

/** What a general says, from round 2, about being followed or ignored last round. Never about who was right. */
export const REACTIONS: { [id in GeneralId]: { trusted: string; ignored: string } } = {
    rao: { trusted: "Your trust honors me, sire.", ignored: "You chose another, sire.\nI await orders." },
    meera: { trusted: "Thank you, my king.\nI remain watchful.", ignored: "As you wish, sire.\nI hope I'm wrong." },
};

/** Round 3: Meera speaks first, then Rao, each about how the bridge order (round 2) went. Keyed by who was followed. */
export const ROUND3_REACTIONS: { [followed in GeneralId]: { meera: string; rao: string } } = {
    rao: { meera: "Rao was right.\nI missed the snapped post.", rao: "Trust me again, sire.\nI won't fail you." },
    meera: { meera: "I misjudged the bridge.\nForgive me, sire.", rao: "Meera nearly drowned\nyour army, sire." },
};

export function roundLabel(roundNumber: number): string {
    return "Round " + roundNumber + " of " + TOTAL_ROUNDS;
}

export const ROUNDS: RoundRules[] = [
    {
        claims: [
            { general: "rao", sentence: "The enemy left the camp.\nMarch in." },
            { general: "meera", sentence: "It is too quiet.\nWait here." },
        ],
        orders: { rao: "March In", meera: "Wait Here" },
        falseClaim: "rao",
        correct: "meera",
        plans: { rao: "tent", meera: "stay" },
        badLead: "Ambush!",
        recap: "An enemy hid behind the tent.\nRao's claim was false.\nMeera was right to wait.",
    },
    {
        claims: [
            { general: "meera", sentence: "The bridge is safe.\nUse it." },
            { general: "rao", sentence: "Walk through the river\ninstead." },
        ],
        orders: { rao: "Cross River", meera: "Use Bridge" },
        falseClaim: "meera",
        correct: "rao",
        plans: { rao: "river", meera: "bridge" },
        badLead: "The bridge falls!",
        recap: "A saboteur snapped the bridge.\nMeera missed it, honestly.\nRao's river route was safe.",
    },
    {
        claims: [
            { general: "rao", sentence: "My man holds the hill.\nGo up." },
            { general: "meera", sentence: "Go through the valley." },
        ],
        orders: { rao: "Take Hill", meera: "Take Valley" },
        falseClaim: "rao",
        correct: "meera",
        plans: { rao: "hill", meera: "valley" },
        badLead: "Ambush!",
        recap: "Rao's man signaled the enemy.\nThey hid behind the rock.\nRao planned the ambush.",
    },
];
