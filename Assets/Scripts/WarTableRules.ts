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
export const ORDER_PROMPT = "Look behind things, then choose.";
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
/** Round 1 only: shown when the investigation starts, for HINT_SECONDS. */
export const ROUND1_HINT = "The board stays still.\nLean around it to find clues.";
export const HINT_SECONDS = 4;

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
    const rank = rankFor(total, p.won && p.proven);
    return "Score " + total + "\nRank: " + rank + "\n" + RANK_LINES[rank];
}
export function recapTitle(roundNumber: number): string {
    return RECAP_TITLES[roundNumber - 1];
}
export const RECAP_TITLES = ["The Hidden Soldier", "The Broken Bridge", "The Hill Ambush"];

export const ACCUSATION_QUESTION = "Three battles tested your trust.\nWho betrayed your kingdom?";
// -------------------------------------------------------------- Roles ----
// The story is written once for two roles; each game maps them onto Rao and Meera.
// In the text, {traitor} and {loyal} become names and {paid} the traitor's "him"/"her".

export type Role = "traitor" | "loyal";
export type Cast = { [role in Role]: GeneralId };

export const GENERAL_TEXT: { [id in GeneralId]: { name: string; object: string } } = {
    rao: { name: "Rao", object: "him" },
    meera: { name: "Meera", object: "her" },
};

export function otherGeneral(general: GeneralId): GeneralId {
    return general === "rao" ? "meera" : "rao";
}

/** The forced general when given (debugging), else a 50/50 draw. */
export function pickTraitor(forced: GeneralId | null): GeneralId {
    return forced || (Math.random() < 0.5 ? "rao" : "meera");
}

/** The verdict page before the score: first sentence as title, the rest as two short lines. */
const VERDICT_WIN: Verdict = { title: "{traitor} is caught.", body: "The enemy paid {paid}.\nYour city stands." };
const VERDICT_LOSE: Verdict = { title: "{loyal} is jailed.", body: "{traitor} opens the gates.\nYour city falls." };

/** What a general says, from round 2, about being followed or ignored last round. Never about who was right. */
const REACTIONS: { [role in Role]: { trusted: string; ignored: string } } = {
    traitor: { trusted: "Your trust honors me, sire.", ignored: "You chose another, sire.\nI await orders." },
    loyal: { trusted: "Thank you, my king.\nI remain watchful.", ignored: "As you wish, sire.\nI hope I'm wrong." },
};

/** Round 3: the loyal general speaks first, then the traitor, each about how the bridge order (round 2) went. Keyed by who was followed. */
const ROUND3_REACTIONS: { [followed in Role]: { [speaker in Role]: string } } = {
    traitor: { loyal: "{traitor} was right.\nI missed the snapped post.", traitor: "Trust me again, sire.\nI won't fail you." },
    loyal: { loyal: "I misjudged the bridge.\nForgive me, sire.", traitor: "{loyal} nearly drowned\nyour army, sire." },
};

interface RoundScript {
    /** Speaking order. */
    claims: { role: Role; sentence: string }[];
    orders: { [role in Role]: string };
    falseClaim: Role;
    correct: Role;
    plans: { [role in Role]: MovePlan };
    badLead: string;
    recap: string;
}

const ROUND_SCRIPTS: RoundScript[] = [
    {
        claims: [
            { role: "traitor", sentence: "The enemy left the camp.\nMarch in." },
            { role: "loyal", sentence: "It is too quiet.\nWait here." },
        ],
        orders: { traitor: "March In", loyal: "Wait Here" },
        falseClaim: "traitor",
        correct: "loyal",
        plans: { traitor: "tent", loyal: "stay" },
        badLead: "Ambush!",
        recap: "An enemy hid behind the tent.\n{traitor}'s claim was false.\n{loyal} was right to wait.",
    },
    {
        // The loyal general makes an honest mistake; the traitor is right.
        claims: [
            { role: "loyal", sentence: "The bridge is safe.\nUse it." },
            { role: "traitor", sentence: "Walk through the river\ninstead." },
        ],
        orders: { traitor: "Cross River", loyal: "Use Bridge" },
        falseClaim: "loyal",
        correct: "traitor",
        plans: { traitor: "river", loyal: "bridge" },
        badLead: "The bridge falls!",
        recap: "A saboteur snapped the bridge.\n{loyal} missed it, honestly.\n{traitor}'s river route was safe.",
    },
    {
        claims: [
            { role: "traitor", sentence: "My man holds the hill.\nGo up." },
            { role: "loyal", sentence: "Go through the valley." },
        ],
        orders: { traitor: "Take Hill", loyal: "Take Valley" },
        falseClaim: "traitor",
        correct: "loyal",
        plans: { traitor: "hill", loyal: "valley" },
        badLead: "Ambush!",
        recap: "{traitor}'s man signaled the enemy.\nThey hid behind the rock.\n{traitor} planned the ambush.",
    },
];

export interface Verdict {
    title: string;
    body: string;
}

/** One game's story with the roles resolved to generals. */
export interface GameScript {
    /** The general whose accusation wins. */
    traitor: GeneralId;
    rounds: RoundRules[];
    verdictWin: Verdict;
    verdictLose: Verdict;
    /** Rounds 2 and 3 (roundIndex 1 and 2): the two reactions, in speaking order, after `followed` got last round's order. */
    reactions(roundIndex: number, followed: GeneralId): Claim[];
}

export function gameScript(traitor: GeneralId): GameScript {
    const cast: Cast = { traitor: traitor, loyal: otherGeneral(traitor) };
    const roleOf = (general: GeneralId): Role => (general === cast.traitor ? "traitor" : "loyal");
    const fill = (text: string): string =>
        text
            .split("{traitor}").join(GENERAL_TEXT[cast.traitor].name)
            .split("{loyal}").join(GENERAL_TEXT[cast.loyal].name)
            .split("{paid}").join(GENERAL_TEXT[cast.traitor].object);
    const byGeneral = <T>(values: { [role in Role]: T }): { rao: T; meera: T } => ({
        rao: values[roleOf("rao")],
        meera: values[roleOf("meera")],
    });
    const verdict = (v: Verdict): Verdict => ({ title: fill(v.title), body: fill(v.body) });
    return {
        traitor: traitor,
        rounds: ROUND_SCRIPTS.map((r) => ({
            claims: r.claims.map((c) => ({ general: cast[c.role], sentence: c.sentence })),
            orders: byGeneral(r.orders),
            falseClaim: cast[r.falseClaim],
            correct: cast[r.correct],
            plans: byGeneral(r.plans),
            badLead: r.badLead,
            recap: fill(r.recap),
        })),
        verdictWin: verdict(VERDICT_WIN),
        verdictLose: verdict(VERDICT_LOSE),
        reactions: (roundIndex: number, followed: GeneralId): Claim[] => {
            if (roundIndex === 2) {
                const lines = ROUND3_REACTIONS[roleOf(followed)];
                const order: Role[] = ["loyal", "traitor"];
                return order.map((role) => ({ general: cast[role], sentence: fill(lines[role]) }));
            }
            const ignored = otherGeneral(followed);
            return [
                { general: followed, sentence: REACTIONS[roleOf(followed)].trusted },
                { general: ignored, sentence: REACTIONS[roleOf(ignored)].ignored },
            ];
        },
    };
}

export function roundLabel(roundNumber: number): string {
    return "Round " + roundNumber + " of " + TOTAL_ROUNDS;
}
