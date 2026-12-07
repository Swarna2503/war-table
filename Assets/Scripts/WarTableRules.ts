/**
 * WarTableRules
 * Owns: pure game data - spoken copy, the per-game story draw, rounds, orders,
 *   correct answers, army move plans, the accusation and the end screen.
 * Inputs: none.
 * Must not: touch the scene, UI or timing.
 *
 * ROUND_SCRIPTS[i] pairs with WarTableRoundSets.ROUND_SETS[i]; the flow picks
 * both up by index, and the story's truth for that round picks the variant.
 */
import { BadEffect, GeneralId, MovePlan, Story, Truth } from "./WarTableContracts";

export interface Claim {
    general: GeneralId;
    sentence: string;
}

export interface RoundRules {
    /** What is really hidden on the board this round. */
    truth: Truth;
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
    /** What happens to the army after the wrong order. */
    badEffect: BadEffect;
    /** Soldiers the wrong order costs; null means the lens's lossPerBadOrder. */
    badLosses: number | null;
    /** The result line after the wrong order. */
    badLine(lost: number): string;
    /** The recap page: what the hidden clue showed and who was right. */
    recapTitle: string;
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
/** Soldiers lost to hunger by waiting at a cold, empty camp. */
export const HUNGER_LOSSES = 2;
function soldiers(count: number): string {
    return count + (count === 1 ? " soldier" : " soldiers");
}
const BAD_LINES: { [effect in BadEffect]: (lost: number) => string } = {
    ambush: (n) => "Ambush! " + soldiers(n) + " lost.",
    hunger: (n) => "Your army waited for nothing.\n" + soldiers(n) + " lost to hunger.",
    collapse: (n) => "The bridge falls! " + soldiers(n) + " lost.",
    swept: (n) => "The rapids swept " + soldiers(n) + " away.",
};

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
export const ACCUSATION_QUESTION = "Three battles tested your trust.\nWho betrayed your kingdom?";
// ---------------------------------------------------------------- Story ----
// Each game draws a Story: the traitor, what is hidden in every round, which of rounds
// 1 and 2 the traitor lies in, who speaks first and how each claim is worded. The traitor
// is wrong in that round and in round 3; the loyal general is wrong once, in the other of
// rounds 1 and 2. In the text, {traitor}, {loyal}, {right}, {wrong} become names and
// {paid} the traitor's "him"/"her".

export const GENERAL_TEXT: { [id in GeneralId]: { name: string; object: string } } = {
    rao: { name: "Rao", object: "him" },
    meera: { name: "Meera", object: "her" },
};

export function otherGeneral(general: GeneralId): GeneralId {
    return general === "rao" ? "meera" : "rao";
}

/** Wordings per claim. */
export const WORDINGS = 3;

function coin(): boolean {
    return Math.random() < 0.5;
}

/** A fresh random story; any part given in `forced` (debugging, tests) is used as it is. */
export function drawStory(forced: Partial<Story> | null): Story {
    const general = (): GeneralId => (coin() ? "rao" : "meera");
    const truth = (): Truth => (coin() ? "A" : "B");
    const wording = () => ({ rao: Math.floor(Math.random() * WORDINGS), meera: Math.floor(Math.random() * WORDINGS) });
    const drawn: Story = {
        traitor: general(),
        truths: [truth(), truth(), truth()],
        lieRound: coin() ? 0 : 1,
        first: [general(), general(), general()],
        wording: [wording(), wording(), wording()],
    };
    return Object.assign(drawn, forced || {});
}

/** One of the two orders a round offers: its banner, route and spoken claim. */
interface Stance {
    banner: string;
    plan: MovePlan;
    /** Same meaning, three ways; two lines of at most seven words. */
    claims: string[];
}

/** A round under one truth. */
interface Outcome {
    /** Index into the round's stances: the order that is right. */
    correct: 0 | 1;
    badEffect: BadEffect;
    badLosses: number | null;
    recapTitle: string;
    /** The recap's first and last lines; the middle one says why the other general was wrong. */
    found: string;
    close: string;
    /** About the wrong general: when they are the traitor, and when they are loyal (an honest mistake). */
    lied: string;
    mistaken: string;
}

interface RoundScript {
    stances: [Stance, Stance];
    truths: { [truth in Truth]: Outcome };
}

const MARCH: Stance = {
    banner: "March In",
    plan: "tent",
    claims: ["The enemy left the camp.\nMarch in.", "Their camp stands empty.\nAdvance now.", "They have fled the camp.\nGo forward."],
};
const WAIT: Stance = {
    banner: "Wait Here",
    plan: "stay",
    claims: ["It is too quiet.\nWait here.", "Something feels wrong.\nHold here.", "Do not trust the calm.\nStay back."],
};
const BRIDGE: Stance = {
    banner: "Use Bridge",
    plan: "bridge",
    claims: ["The bridge is safe.\nUse it.", "The bridge will hold.\nCross on it.", "Trust the old bridge.\nMarch over it."],
};
const RIVER: Stance = {
    banner: "Cross River",
    plan: "river",
    claims: ["The river is safer.\nWade across.", "Walk through the river.\nAvoid the bridge.", "Cross in the water.\nLeave the bridge."],
};
const HILL: Stance = {
    banner: "Take Hill",
    plan: "hill",
    claims: ["The hill is clear.\nGo up.", "High ground is safe.\nTake the hill.", "No danger up there.\nClimb the hill."],
};
const VALLEY: Stance = {
    banner: "Take Valley",
    plan: "valley",
    claims: ["The valley is safe.\nGo through it.", "The low road is clear.\nTake the valley.", "No danger down there.\nUse the valley."],
};

const ROUND_SCRIPTS: RoundScript[] = [
    {
        stances: [MARCH, WAIT],
        truths: {
            // A: an enemy crouches by a fire behind the tent.
            A: {
                correct: 1, badEffect: "ambush", badLosses: null, recapTitle: "The Hidden Soldier",
                found: "An enemy hid behind the tent.", close: "{right} was right to wait.",
                lied: "{wrong} lied about the camp.", mistaken: "{wrong} was honestly wrong.",
            },
            // B: a cold abandoned camp and a dropped spear.
            B: {
                correct: 0, badEffect: "hunger", badLosses: HUNGER_LOSSES, recapTitle: "The Cold Camp",
                found: "The camp was cold and empty.", close: "{right} was right to march.",
                lied: "{wrong} lied about the camp.", mistaken: "{wrong} was honestly wrong.",
            },
        },
    },
    {
        stances: [BRIDGE, RIVER],
        truths: {
            // A: the bridge's support is snapped.
            A: {
                correct: 1, badEffect: "collapse", badLosses: null, recapTitle: "The Broken Bridge",
                found: "A saboteur snapped the bridge.", close: "{right}'s river route was safe.",
                lied: "{wrong} lied about the bridge.", mistaken: "{wrong} missed it, honestly.",
            },
            // B: the bridge is sound; a sunken cart lies in white rapids.
            B: {
                correct: 0, badEffect: "swept", badLosses: null, recapTitle: "The Wild River",
                found: "A cart sank in wild rapids.", close: "{right}'s bridge route was safe.",
                lied: "{wrong} lied about the river.", mistaken: "{wrong} missed it, honestly.",
            },
        },
    },
    {
        stances: [HILL, VALLEY],
        truths: {
            // A: the traitor's spy and the enemy wait on the hill.
            A: {
                correct: 1, badEffect: "ambush", badLosses: null, recapTitle: "The Hill Ambush",
                found: "{traitor}'s man signaled the enemy.", close: "{traitor} planned the ambush.",
                lied: "They hid behind the rock.", mistaken: "They hid behind the rock.",
            },
            // B: the traitor's spy sends the enemy down into the valley.
            B: {
                correct: 0, badEffect: "ambush", badLosses: null, recapTitle: "The Valley Trap",
                found: "{traitor}'s man signaled the enemy.", close: "{traitor} planned the ambush.",
                lied: "They headed for the valley.", mistaken: "They headed for the valley.",
            },
        },
    },
];

export interface Verdict {
    title: string;
    body: string;
}

/** The verdict page before the score: first sentence as title, the rest as two short lines. */
const VERDICT_WIN: Verdict = { title: "{traitor} is caught.", body: "The enemy paid {paid}.\nYour city stands." };
const VERDICT_LOSE: Verdict = { title: "{loyal} is jailed.", body: "{traitor} opens the gates.\nYour city falls." };

// ------------------------------------------------------------ Reactions ----
// Reactions belong to the names (Rao bold, Meera careful), never to the roles.

type Lines = { [id in GeneralId]: string };

/** Round 2: about being followed or ignored in round 1, never about who was right. */
const TRUSTED: Lines = { rao: "Good, sire!\nLet us strike on.", meera: "Thank you, my king.\nI remain watchful." };
const IGNORED: Lines = { rao: "Another road, sire?\nMine was bolder.", meera: "As you wish, sire.\nI hope I'm wrong." };

/**
 * Round 3: about what really happened at the river. `followed*` speaks for the general whose order
 * was given, `other*` for the one passed over; "Right"/"Wrong" says how the given order turned out.
 * {followed} and {other} are their names.
 */
const AFTER_RIVER: { [truth in Truth]: { followedRight: Lines; otherWrong: Lines; followedWrong: Lines; otherRight: Lines } } = {
    A: {
        followedRight: { rao: "That bridge was broken.\nMy river road won!", meera: "That bridge was broken.\nThe river was safer." },
        otherWrong: { rao: "I missed the snapped post.\nNever again, sire.", meera: "I missed the snapped post.\nForgive me, sire." },
        followedWrong: { rao: "That post was snapped!\nI'll make it right.", meera: "I misjudged the bridge.\nForgive me, sire." },
        otherRight: { rao: "{followed}'s bridge fell, sire.\nTrust my sword.", meera: "{followed}'s bridge fell, sire.\nPlease weigh my words." },
    },
    B: {
        followedRight: { rao: "The bridge held firm!\nOnward, my king.", meera: "The bridge held firm.\nCare served us, sire." },
        otherWrong: { rao: "I missed those rapids.\nNever again, sire.", meera: "I missed those rapids.\nForgive me, sire." },
        followedWrong: { rao: "Those rapids beat us!\nI'll make it right.", meera: "I misjudged the river.\nForgive me, sire." },
        otherRight: { rao: "{followed} nearly drowned\nyour army, sire!", meera: "{followed}'s river was wild.\nPlease take care, sire." },
    },
};

/** One game's story, with every line written out for the generals. */
export interface GameScript {
    story: Story;
    /** The general whose accusation wins. */
    traitor: GeneralId;
    rounds: RoundRules[];
    verdictWin: Verdict;
    verdictLose: Verdict;
    /** Rounds 2 and 3 (roundIndex 1 and 2): the two reactions, followed general first, after `followed` got last round's order. */
    reactions(roundIndex: number, followed: GeneralId): Claim[];
}

function fill(text: string, names: { [key: string]: string }): string {
    return Object.keys(names).reduce((out, key) => out.split("{" + key + "}").join(names[key]), text);
}

function roundRules(story: Story, index: number): RoundRules {
    const script = ROUND_SCRIPTS[index];
    const truth = story.truths[index];
    const outcome = script.truths[truth];
    // The traitor is wrong in the lie round and in round 3; the loyal general in the remaining one.
    const wrong = index === 2 || index === story.lieRound ? story.traitor : otherGeneral(story.traitor);
    const right = otherGeneral(wrong);
    const stanceOf = (general: GeneralId): Stance => script.stances[general === right ? outcome.correct : 1 - outcome.correct];
    const names = {
        traitor: GENERAL_TEXT[story.traitor].name,
        right: GENERAL_TEXT[right].name,
        wrong: GENERAL_TEXT[wrong].name,
    };
    const claim = (general: GeneralId): Claim => ({ general: general, sentence: stanceOf(general).claims[story.wording[index][general]] });
    const first = story.first[index];
    return {
        truth: truth,
        claims: [claim(first), claim(otherGeneral(first))],
        orders: { rao: stanceOf("rao").banner, meera: stanceOf("meera").banner },
        falseClaim: wrong,
        correct: right,
        plans: { rao: stanceOf("rao").plan, meera: stanceOf("meera").plan },
        badEffect: outcome.badEffect,
        badLosses: outcome.badLosses,
        badLine: BAD_LINES[outcome.badEffect],
        recapTitle: outcome.recapTitle,
        recap: fill([outcome.found, wrong === story.traitor ? outcome.lied : outcome.mistaken, outcome.close].join("\n"), names),
    };
}

export function gameScript(story: Story): GameScript {
    const traitor = story.traitor;
    const names = {
        traitor: GENERAL_TEXT[traitor].name,
        loyal: GENERAL_TEXT[otherGeneral(traitor)].name,
        paid: GENERAL_TEXT[traitor].object,
    };
    const verdict = (v: Verdict): Verdict => ({ title: fill(v.title, names), body: fill(v.body, names) });
    const rounds = ROUND_SCRIPTS.map((_, i) => roundRules(story, i));
    return {
        story: story,
        traitor: traitor,
        rounds: rounds,
        verdictWin: verdict(VERDICT_WIN),
        verdictLose: verdict(VERDICT_LOSE),
        reactions: (roundIndex: number, followed: GeneralId): Claim[] => {
            const other = otherGeneral(followed);
            if (roundIndex !== 2) {
                return [
                    { general: followed, sentence: TRUSTED[followed] },
                    { general: other, sentence: IGNORED[other] },
                ];
            }
            const lines = AFTER_RIVER[rounds[1].truth];
            const good = rounds[1].correct === followed;
            const said = { followed: GENERAL_TEXT[followed].name };
            return [
                { general: followed, sentence: fill((good ? lines.followedRight : lines.followedWrong)[followed], said) },
                { general: other, sentence: fill((good ? lines.otherWrong : lines.otherRight)[other], said) },
            ];
        },
    };
}

export function roundLabel(roundNumber: number): string {
    return "Round " + roundNumber + " of " + TOTAL_ROUNDS;
}
