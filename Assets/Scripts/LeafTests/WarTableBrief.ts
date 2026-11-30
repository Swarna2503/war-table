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
}

export const OPENING_LINE = "One general is a traitor. Look closer."
export const PROMPT_LINE = "Look closer, then pinch"
export const QUESTION_LINE = "Who is the traitor?"
export const EXPLANATION_LINE = "Rao's scout was with the enemy."
export const PLAY_AGAIN_LABEL = "Play again"
export const START_SOLDIERS = 12
export const LOSS_PER_BAD_ORDER = 3
export const TRAITOR: General = "rao"

export const SECONDS = {
  opening: 3,
  roundLabel: 1,
  claim: 4,
  prompt: 3,
  movement: 3,
  result: 3
}
/** Allowed timing error for a phase observed frame by frame. */
export const SECONDS_TOLERANCE = 0.4

export const ROUNDS: BriefRound[] = [
  {
    claims: ["Rao|Enemy abandoned the camp. March in.", "Meera|It's too quiet. Hold back."],
    banners: {rao: "Rao|March in", meera: "Meera|Hold back"},
    correct: "meera",
    goodLine: "You waited. Soldiers safe.",
    badLine: "Ambush at the camp!",
    clueParts: ["r1_campSoldier", "r1_campFire", "r1_campSmoke"]
  },
  {
    claims: ["Meera|The bridge is sound; cross it.", "Rao|Wade the river instead."],
    banners: {rao: "Rao|Wade river", meera: "Meera|Cross bridge"},
    correct: "rao",
    goodLine: "Safely across the river.",
    badLine: "The bridge gave way!",
    clueParts: ["r2_postStump", "r2_postBrokenTop"]
  },
  {
    claims: ["Rao|My scout holds the hill; climb it.", "Meera|Take the valley road."],
    banners: {rao: "Rao|Climb hill", meera: "Meera|Take valley"},
    correct: "meera",
    goodLine: "The valley was clear.",
    badLine: "Trapped on the hill!",
    clueParts: ["r3_scout", "r3_campEnemy", "r3_flagPole", "r3_redFlag"]
  }
]

/** Tabletop from the brief: 50 cm wide, 35 cm deep, origin at the centre of its top. */
export const TABLE_HALF_WIDTH_CM = 25
export const TABLE_HALF_DEPTH_CM = 17.5
/** "About 7 cm of each near corner" may be out of view; 0.5 cm of slack. */
export const NEAR_CORNER_CLIP_CM = 7.5

/** Viewpoints in board-local cm: 80 cm back, 20 cm above the table; reveal 45 cm to either side. */
export const START_EYE = new vec3(0, 20, 80)
export const REVEAL_RIGHT_EYE = new vec3(45, 20, 80)
export const REVEAL_LEFT_EYE = new vec3(-45, 20, 80)
export const START_JITTER_CM = 3
export const CLEARLY_VISIBLE_FRACTION = 0.7
