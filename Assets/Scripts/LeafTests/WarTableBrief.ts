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
  /** True when a bad order brings out red soldiers. */
  enemies: boolean
}

export const START_LINES = ["One general is a traitor.", "Move left or right to find clues.", "Then choose who to trust."]
export const START_NOTE = "Red soldiers are enemies."
export const BEGIN_LABEL = "Begin"
export const NEXT_LABEL = "Next"
export const PROMPT_LINE = "Check both sides.|Then pick an order."
export const RECENTER_LINE = "Move back to the center."
/** How close to the starting eye counts as back in the center. */
export const RECENTER_TOLERANCE_CM = 8
export const QUESTION_LINE = "Who is the traitor?"
export const EXPLANATION_LINE = "Rao's man helped the enemy."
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
    goodLine: "Safe! An enemy hid behind the tent.",
    badLine: "Ambush! An enemy hid behind the tent.",
    clueParts: ["r1_campSoldier", "r1_campFire"],
    enemies: true
  },
  {
    claims: ["Meera|The bridge is safe.|Use it.", "Rao|Walk through the|river instead."],
    banners: {rao: "Rao|Walk in river", meera: "Meera|Use bridge"},
    correct: "rao",
    goodLine: "Safe! The bridge was broken.",
    badLine: "The broken bridge fell!",
    clueParts: ["r2_brokenEndLeft", "r2_brokenEndRight", "r2_fallenDeck", "r2_brokenSupport"],
    enemies: false
  },
  {
    claims: ["Rao|My man holds the hill.|Go up.", "Meera|Go through|the valley."],
    banners: {rao: "Rao|Go uphill", meera: "Meera|Use valley"},
    correct: "meera",
    goodLine: "Safe! Enemies hid behind the rock.",
    badLine: "Ambush! Enemies hid behind the rock.",
    clueParts: ["r3_scout", "r3_enemy1", "r3_enemy2", "r3_enemy3"],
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
export const START_JITTER_CM = 3
/** "Hidden or unnoticeable": at most this fraction of a clue piece shows from the start. */
export const UNNOTICEABLE_FRACTION = 0.01
/** "Obvious": at least this fraction of every clue piece shows from at least one side. */
export const OBVIOUS_FRACTION = 0.65
/** Round 3, "clearly visible together": this much of every figure from each side. */
export const TOGETHER_FRACTION = 0.9
/** Where a moved user looks: the back half of the board. */
export const LOOK_AT = new vec3(0, 2, -8)
