/**
 * WarTableBrief
 * Expected behaviour copied by hand from devpost/design-brief.md. Deliberately
 * NOT imported from the game's rules or layout modules, so a wrong value in the
 * game makes a test fail.
 */

export type General = "rao" | "meera"

/**
 * The one fixed story every scenario plays (the game's debug flag is set to it): Rao is the traitor,
 * every round hides its A truth, Meera is right in round 1 and Rao in round 2, Rao, Meera, Rao speak
 * first, and every claim uses its first wording.
 */
export const FIXED_STORY = {
  traitor: "rao" as General,
  truths: ["A", "A", "A"] as ("A" | "B")[],
  right: ["meera", "rao"] as General[],
  first: ["rao", "meera", "rao"] as General[],
  wording: [
    {rao: 0, meera: 0},
    {rao: 0, meera: 0},
    {rao: 0, meera: 0}
  ]
}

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
export const PROMPT_LINE = "Look behind things, then choose."
export const QUESTION_LINE = "Three battles tested your trust.|Who betrayed your kingdom?"
export const EVIDENCE_TOAST = "Clue secured!"
export const HINT_LINE = "The board stays still.|Lean around it to find clues."
export const SABOTEUR_TOAST = "Saboteur found!|Bonus points!"
export const POINTS = {safeOrder: 100, evidence: 50, accusation: 300, saboteur: 100}
/** Hand-copied rank bands: under 400, 400-749, 750 and up (Master Strategist also needs a proven, correct accusation). */
export function rank(score: number): string {
  return score >= 750 ? "Master Strategist" : score >= 400 ? "Captain" : "Recruit"
}
/** Title of the score screen: a proven win, an unproven win, or a loss. */
export function endTitle(won: boolean, proven: boolean): string {
  return won ? (proven ? "Victory!" : "Lucky guess") : "Defeat."
}
export const RECAP_TITLES = ["The Hidden Soldier", "The Broken Bridge", "The Hill Ambush"]
/** Verdict page before the score, "title|body lines". */
export const VERDICT = {
  win: "Rao is caught.|The enemy paid him.|Your city stands.",
  lose: "Meera is jailed.|Rao opens the gates.|Your city falls."
}
/** What a general says in round 2 about being followed (trusted) or passed over (ignored): by name, never by role. */
export const REACTIONS = {
  rao: {trusted: "Good, sire!|Let us strike on.", ignored: "Another road, sire?|Mine was bolder."},
  meera: {trusted: "Thank you, my king.|I remain watchful.", ignored: "As you wish, sire.|I hope I'm wrong."}
}
/** Round 3 in the fixed story (snapped bridge): the general followed in round 2 first, keyed by whom it followed. */
export const ROUND3_REACTIONS = {
  rao: {rao: "That bridge was broken.|My river road won!", meera: "I missed the snapped post.|Forgive me, sire."},
  meera: {meera: "I misjudged the bridge.|Forgive me, sire.", rao: "Meera's bridge fell, sire.|Trust my sword."}
}
/** The reaction texts as "Name|line|line", in speaking order, after the given order last round. */
export function reactionsAfter(followed: General, round: number = 2): string[] {
  const other: General = followed === "rao" ? "meera" : "rao"
  const name = (g: General) => (g === "rao" ? "Rao" : "Meera")
  if (round === 3) {
    return [followed, other].map((g) => `${name(g)}|${ROUND3_REACTIONS[followed][g]}`)
  }
  return [`${name(followed)}|${REACTIONS[followed].trusted}`, `${name(other)}|${REACTIONS[other].ignored}`]
}
export const statusText = (soldiers: number, evidence: number, score: number) =>
  `Soldiers ${soldiers} \u00b7 Evidence ${evidence} \u00b7 Score ${score}`
const RANK_LINES: {[rank: string]: string} = {
  Recruit: "You are learning the art of war.",
  Captain: "You lead with skill and courage.",
  "Master Strategist": "You saw through the enemy's plan."
}
/** Score screen body after the title, lines joined with "|". */
export const finalText = (score: number) => `Score ${score}|Rank: ${rank(score)}|${RANK_LINES[rank(score)]}`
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
    recap: "An enemy hid behind the tent.|Rao lied about the camp.|Meera was right to wait.",
    enemies: true
  },
  {
    claims: ["Meera|The bridge is safe.|Use it.", "Rao|The river is safer.|Wade across."],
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
    claims: ["Rao|The hill is clear.|Go up.", "Meera|The valley is safe.|Go through it."],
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
