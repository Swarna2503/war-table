/**
 * WarTableBrief
 * Expected behaviour copied by hand from devpost/design-brief.md. Deliberately
 * NOT imported from the game's rules or layout modules, so a wrong value in the
 * game makes a test fail.
 */

export type General = "rao" | "meera"

export interface BriefRound {
  /** "Name|Sentence", in speaking order. */
  claims: string[]
  /** Banner text "Name|Order". */
  banners: {rao: string; meera: string}
  correct: General
  goodLine: string
  badLine: string
  /** Scene object names of the clue pieces for this round. */
  clueParts: string[]
  /** The clue part a pinch marks as evidence. */
  evidence: string
  /** Round 2 only: the bonus saboteur. Worth points, not evidence. */
  bonus?: string
  /** Recap page, lines joined with "|". */
  recap: string
  /** True when a bad order brings out red soldiers. */
  enemies: boolean
}

export const STORY_LINES = ["The enemy marches on your city.", "Your generals, Rao and Meera, disagree on every move.", "One of them is secretly working for the enemy."]
export const START_LINES = ["Move to look behind things.", "Pinch clues to collect evidence.", "Find 2 clues to accuse the traitor."]
export const START_NOTE = "Red soldiers are enemies."
export const BEGIN_LABEL = "Begin"
export const NEXT_LABEL = "Next"
export const PROMPT_LINE = "Check both sides.|Then pick an order."
export const RECENTER_LINE = "Move back to the center."
/** How close to the starting eye counts as back in the center. */
export const RECENTER_TOLERANCE_CM = 8
export const QUESTION_LINE = "Who is the traitor?"
export const EVIDENCE_TOAST = "Evidence found"
export const PROOF_LINE = "The council needs 2|pieces of evidence."
export const HINT_LINE = "See something suspicious?|Pinch it."
export const SABOTEUR_TOAST = "Saboteur found!"
export const POINTS = {safeOrder: 100, evidence: 50, accusation: 300, saboteur: 100}
/** Best possible score: 3 safe orders, 3 clues, the saboteur and the right accusation. */
export const MAX_SCORE = 850
/** Hand-copied rank bands: under 400, 400-749, 750 and up. */
export function rank(score: number): string {
  return score >= 750 ? "Master Strategist" : score >= 400 ? "Captain" : "Recruit"
}
/** Small labels under the general figures. */
export const GENERAL_LABELS = {rao: "Bold veteran", meera: "Careful strategist"}
/** Verdict page before the score, "title|body lines". */
export const VERDICT = {
  win: "Rao is caught.|He was paid by the enemy.|Your city is safe.",
  lose: "Meera is jailed.|Rao opens the gates.|Your city falls."
}
/** What a general says in rounds 2 and 3 about being followed (trusted) or passed over (ignored). */
export const REACTIONS = {
  rao: {trusted: "You chose me, my king!|I am ready for more!", ignored: "You passed me by, sire?|I am still yours!"},
  meera: {trusted: "Thank you, my king.|I will stay careful.", ignored: "As you wish, my king.|I will keep watching."}
}
/** The reaction texts as "Name|line|line", in speaking order, after the given order last round. */
export function reactionsAfter(followed: General): string[] {
  const other: General = followed === "rao" ? "meera" : "rao"
  const name = (g: General) => (g === "rao" ? "Rao" : "Meera")
  return [`${name(followed)}|${REACTIONS[followed].trusted}`, `${name(other)}|${REACTIONS[other].ignored}`]
}
export const statusText = (soldiers: number, evidence: number, score: number) =>
  `Soldiers ${soldiers} \u00b7 Evidence ${evidence} \u00b7 Score ${score}`
/** Score screen text, lines joined with "|". */
export const finalText = (score: number) => `Final score ${score}|Rank: ${rank(score)}`
export const PLAY_AGAIN_LABEL = "Play again"
export const START_SOLDIERS = 12
export const LOSS_PER_BAD_ORDER = 3
export const TRAITOR: General = "rao"

/** The only timed steps; everything else waits for a pinch. */
export const SECONDS = {
  roundLabel: 1,
  movement: 3
}
/** Allowed timing error for a phase observed frame by frame. */
export const SECONDS_TOLERANCE = 0.4

export const ROUNDS: BriefRound[] = [
  {
    claims: ["Rao|The enemy left.|March in.", "Meera|It's too quiet.|Wait here."],
    banners: {rao: "Rao|March in", meera: "Meera|Wait here"},
    correct: "meera",
    goodLine: "Your army is safe.",
    badLine: "Ambush! 3 soldiers lost.",
    clueParts: ["r1_campSoldier", "r1_campFire"],
    evidence: "r1_campSoldier",
    recap: "An enemy hid behind the tent.|Rao said the enemy had left.|That was a lie.",
    enemies: true
  },
  {
    claims: ["Meera|The bridge is safe.|Use it.", "Rao|Walk through the|river instead."],
    banners: {rao: "Rao|Walk in river", meera: "Meera|Use bridge"},
    correct: "rao",
    goodLine: "Your army is safe.",
    badLine: "The bridge fell! 3 soldiers lost.",
    clueParts: ["r2_brokenEndLeft", "r2_brokenEndRight", "r2_fallenDeck", "r2_brokenSupport"],
    evidence: "r2_brokenSupport",
    bonus: "r2_saboteur",
    recap: "A support snapped. Meera was|mistaken: the river was safe.|A saboteur hid under the bridge.",
    enemies: false
  },
  {
    claims: ["Rao|My man holds the hill.|Go up.", "Meera|Go through|the valley."],
    banners: {rao: "Rao|Go uphill", meera: "Meera|Use valley"},
    correct: "meera",
    goodLine: "Your army is safe.",
    badLine: "Ambush! 3 soldiers lost.",
    clueParts: ["r3_scout", "r3_enemy1", "r3_enemy2", "r3_enemy3"],
    evidence: "r3_scout",
    recap: "Rao's man pointed red soldiers|up the hill. Rao planned the|ambush: he is the traitor.",
    enemies: true
  }
]

/** Tabletop from the brief: 50 cm wide, 35 cm deep, origin at the centre of its top. */
export const TABLE_HALF_WIDTH_CM = 25
export const TABLE_HALF_DEPTH_CM = 17.5
/** "About 7 cm of each near corner" may be out of view; 0.5 cm of slack. */
export const NEAR_CORNER_CLIP_CM = 7.5

/** Viewpoints in board-local cm: 80 cm back, 20 cm above the table; a 30 cm move to either side. */
export const START_EYE = new vec3(0, 20, 80)
export const REVEAL_RIGHT_EYE = new vec3(30, 20, 80)
export const REVEAL_LEFT_EYE = new vec3(-30, 20, 80)
/** The start zone: any eye within this distance of the starting eye counts as the starting view. */
export const START_JITTER_CM = 8
/** "Hidden or unnoticeable": at most this fraction of a clue piece shows from the start. */
export const UNNOTICEABLE_FRACTION = 0.001
/** "Obvious": at least this fraction of every clue piece shows from at least one side. */
export const OBVIOUS_FRACTION = 0.65
/** Round 3, "clearly visible together": this much of every figure from each side. */
export const TOGETHER_FRACTION = 0.9
/** Where a moved user looks: the back half of the board. */
export const LOOK_AT = new vec3(0, 2, -8)
