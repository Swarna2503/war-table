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

export const STORY_LINES = ["War stands at your gates.", "Rao and Meera command your armies.", "One secretly serves the enemy."]
export const START_LINES = ["Lean around objects to inspect.", "Pinch clues to collect evidence.", "Two clues help prove betrayal.", "Good orders and clues earn points."]
export const START_NOTE = "Red soldiers are enemies."
export const BEGIN_LABEL = "Begin"
export const NEXT_LABEL = "Next"
export const PROMPT_LINE = "Look behind things.|Then choose an order."
export const RECENTER_LINE = "Move back to the center."
/** How close to the starting eye counts as back in the center. */
export const RECENTER_TOLERANCE_CM = 8
export const QUESTION_LINE = "Three battles tested your trust.|Who betrayed your kingdom?"
export const EVIDENCE_TOAST = "Clue secured!"
export const PROOF_LINE = "Your evidence is incomplete.|Accuse without proof?"
export const ORDER_WARN_LINE = "No evidence found yet.|Give the order anyway?"
export const HINT_LINE = "See something suspicious?|Pinch it."
export const SABOTEUR_TOAST = "Saboteur found!|Bonus points!"
export const POINTS = {safeOrder: 100, evidence: 50, accusation: 300, saboteur: 100}
/** Best possible score: 3 safe orders, 3 clues, the saboteur and the right accusation. */
export const MAX_SCORE = 850
/** Hand-copied rank bands: under 400, 400-749, 750 and up. */
export function rank(score: number): string {
  return score >= 750 ? "Master Strategist" : score >= 400 ? "Captain" : "Recruit"
}
export const RECAP_TITLES = ["The Hidden Soldier", "The Broken Bridge", "The Hill Ambush"]
/** A correct accusation with fewer than 2 clues. */
export const UNPROVEN_ACCUSATION_POINTS = 100
/** Verdict page before the score, "title|body lines". */
export const VERDICT = {
  win: "Rao is caught.|The enemy paid him.|Your city stands.",
  lose: "Meera is jailed.|Rao opens the gates.|Your city falls."
}
/** What a general says in round 2 about being followed (trusted) or passed over (ignored). */
export const REACTIONS = {
  rao: {trusted: "Your trust honors me, sire.", ignored: "You chose another, sire.|I await orders."},
  meera: {trusted: "Thank you, my king.|I remain watchful.", ignored: "As you wish, sire.|I hope I'm wrong."}
}
/** Round 3: Meera first, then Rao, depending on whom round 2 followed. */
export const ROUND3_REACTIONS = {
  rao: {meera: "Rao was right.|I missed the snapped post.", rao: "Trust me again, sire.|I won't fail you."},
  meera: {meera: "I misjudged the bridge.|Forgive me, sire.", rao: "Meera nearly drowned|your army, sire."}
}
/** The reaction texts as "Name|line|line", in speaking order, after the given order last round. */
export function reactionsAfter(followed: General, round: number = 2): string[] {
  if (round === 3) {
    return [`Meera|${ROUND3_REACTIONS[followed].meera}`, `Rao|${ROUND3_REACTIONS[followed].rao}`]
  }
  const other: General = followed === "rao" ? "meera" : "rao"
  const name = (g: General) => (g === "rao" ? "Rao" : "Meera")
  return [`${name(followed)}|${REACTIONS[followed].trusted}`, `${name(other)}|${REACTIONS[other].ignored}`]
}
export const statusText = (soldiers: number, evidence: number, score: number) =>
  `Soldiers ${soldiers} \u00b7 Evidence ${evidence} \u00b7 Score ${score}`
/** Score screen text, lines joined with "|". */
const RANK_LINES: {[rank: string]: string} = {
  Recruit: "You are learning the art of war.",
  Captain: "You lead with skill and courage.",
  "Master Strategist": "You saw through the enemy's plan."
}
export const finalText = (score: number) => `Final score ${score}|Rank: ${rank(score)}|${RANK_LINES[rank(score)]}`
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
    claims: ["Rao|The enemy left the camp.|March in.", "Meera|It is too quiet.|Wait here."],
    banners: {rao: "Rao|March In", meera: "Meera|Wait Here"},
    correct: "meera",
    goodLine: "Your army is safe.",
    badLine: "Ambush! 3 soldiers lost.",
    clueParts: ["r1_campSoldier", "r1_campFire"],
    evidence: "r1_campSoldier",
    recap: "An enemy hid behind the tent.|Rao's claim was false.|Meera was right to wait.",
    enemies: true
  },
  {
    claims: ["Meera|The bridge is safe.|Use it.", "Rao|Walk through the river|instead."],
    banners: {rao: "Rao|Cross River", meera: "Meera|Use Bridge"},
    correct: "rao",
    goodLine: "Your army is safe.",
    badLine: "The bridge falls! 3 soldiers lost.",
    clueParts: ["r2_brokenEndLeft", "r2_brokenEndRight", "r2_fallenDeck", "r2_brokenSupport"],
    evidence: "r2_brokenSupport",
    bonus: "r2_saboteur",
    recap: "A saboteur snapped the bridge.|Meera missed it, honestly.|Rao's river route was safe.",
    enemies: false
  },
  {
    claims: ["Rao|My man holds the hill.|Go up.", "Meera|Go through the valley."],
    banners: {rao: "Rao|Take Hill", meera: "Meera|Take Valley"},
    correct: "meera",
    goodLine: "Your army is safe.",
    badLine: "Ambush! 3 soldiers lost.",
    clueParts: ["r3_scout", "r3_enemy1", "r3_enemy2", "r3_enemy3"],
    evidence: "r3_scout",
    recap: "Rao's man signaled the enemy.|They hid behind the rock.|Rao planned the ambush.",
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
