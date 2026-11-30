/**
 * WarTableRoundSets
 * Owns: the per-round terrain, occluders and clue parts (convex solids,
 *   WarTableRoot-local cm; see WarTableLayout for the frame).
 * Inputs: none (layout is an invariant, not an Inspector knob).
 * Must not: touch the scene or any Lens API, or hold rules or copy.
 *
 * Invariants to re-check with WarTableVisibility after any change:
 * - every clue part is fully hidden from the starting eye +-3 cm and clearly
 *   visible (>= 0.7) from both reveal eyes;
 * - every vertex projected from the starting eye onto the banner plane stays
 *   under the counter plate (y' < 5.9). At occluder depth that means about
 *   y <= 9.55 at z = 8 and y <= 10.4 at z = 14;
 * - nothing sits at z > 9 with |x| > 13 (near corners are out of view).
 */
import { box, ColoredSolid, ColorKey, prism, PrismSolid, RoundSet, taper } from "./WarTableLayout";

/** Colour-tagged prism along z from an [x, y] profile. */
function slab(color: ColorKey, z0: number, z1: number, profile: number[][]): ColoredSolid {
    return { solid: prism("z", z0, z1, profile), color: color };
}

/** Colour-tagged axis-aligned box from its min and max corners. */
function block(color: ColorKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): ColoredSolid {
    return {
        solid: box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0),
        color: color,
    };
}

/** Cross board lying on the bridge ramp, starting at depth z. */
function rampBoard(z: number): ColoredSolid {
    // The ramp surface drops 1 cm per cm from (z 10.6, y 5.3).
    const top = (at: number) => 15.9 - at;
    return {
        solid: prism("x", -2, 2, [[z, top(z)], [z + 0.45, top(z + 0.45)], [z + 0.45, top(z + 0.45) + 0.12], [z, top(z) + 0.12]]),
        color: "wood",
    };
}

/** Eight-sided block (axis z) filling a w x h x d box: smoke puffs. */
function puff(cx: number, cy: number, cz: number, w: number, h: number, d: number): PrismSolid {
    const hw = w / 2;
    const hh = h / 2;
    const iw = w * 0.22;
    const ih = h * 0.22;
    return prism("z", cz - d / 2, cz + d / 2, [
        [cx - iw, cy - hh],
        [cx + iw, cy - hh],
        [cx + hw, cy - ih],
        [cx + hw, cy + ih],
        [cx + iw, cy + hh],
        [cx - iw, cy + hh],
        [cx - hw, cy + ih],
        [cx - hw, cy - ih],
    ]);
}

// ------------------------------------------------ Round 1: tent and camp ----

/** Pitched tent: ridge runs front to back, so the peaked gable faces the user. */
const TENT: ColoredSolid[] = [
    slab("tent", 8, 14, [[-6, 0], [6, 0], [5.3, 5.4], [0, 9.55], [-5.3, 5.4]]),
    // Roof edging on the front gable.
    slab("tentTrim", 14, 14.14, [[-5.45, 4.55], [-5.3, 5.4], [0, 9.55], [0, 8.7]]),
    slab("tentTrim", 14, 14.14, [[0, 8.7], [0, 9.55], [5.3, 5.4], [5.45, 4.55]]),
    // Door opening with one flap folded back.
    slab("tentShade", 14, 14.08, [[-2.3, 0], [2.3, 0], [0, 6.6]]),
    slab("tentTrim", 14.08, 14.2, [[0.7, 0], [3.5, 0], [0, 6.6]]),
    // Ridge pole tip.
    block("wood", -0.25, 0.25, 9.4, 10.1, 13.5, 14),
];

const ROUND_1: RoundSet = {
    terrain: [],
    occluders: [{ id: "r1_tent", solids: TENT }],
    clueParts: [
        {
            id: "r1_campSoldier",
            bounds: box(-1.7, 1.6, -9.5, 2.2, 3.2, 2),
            solids: [
                block("enemy", -2.6, -0.8, 0, 0.8, -10.4, -8.6),
                slab("enemy", -10.1, -8.9, [[-2.5, 0.8], [-1.3, 0.8], [-0.9, 2.2], [-2.1, 2.2]]),
                { solid: box(-1.3, 2.65, -9.5, 0.9, 0.9, 0.9), color: "enemy" },
                { solid: box(-1.3, 3.15, -9.5, 1.0, 0.1, 1.0), color: "enemy" },
            ],
        },
        {
            id: "r1_campFire",
            bounds: box(0.7, 0.7, -8.5, 2.2, 1.4, 2),
            solids: [
                { solid: box(0.7, 0.15, -8.5, 2.2, 0.3, 0.45), color: "wood" },
                { solid: box(0.7, 0.15, -8.5, 0.45, 0.3, 2.0), color: "wood" },
                slab("flame", -8.95, -8.05, [[0.05, 0.3], [1.35, 0.3], [0.7, 1.4]]),
                slab("flameCore", -9.05, -7.95, [[0.35, 0.3], [1.05, 0.3], [0.7, 1.0]]),
            ],
        },
        {
            id: "r1_campSmoke",
            bounds: box(0.7, 3.05, -8.5, 1.4, 2.9, 1.2),
            solids: [
                { solid: puff(0.55, 1.95, -8.5, 0.7, 0.7, 0.7), color: "smoke" },
                { solid: puff(0.85, 2.8, -8.5, 0.9, 0.9, 0.9), color: "smoke" },
                { solid: puff(0.7, 3.95, -8.5, 1.4, 1.1, 1.2), color: "smoke" },
            ],
        },
    ],
};

// ------------------------------------------ Round 2: bridge over a river ----

/**
 * Water crossing the table under the whole bridge; it narrows past the army and
 * the generals so they stay on dry ground.
 */
const RIVER: ColoredSolid[] = [
    block("water", -12.6, 12.6, 0, 0.12, -11.4, 9.2),
    block("water", -19.8, -12.6, 0, 0.12, -9.5, -1),
    block("water", 12.6, 19.8, 0, 0.12, -9.5, -1),
    block("water", -25, -19.8, 0, 0.12, -6.8, -1),
    block("water", 19.8, 25, 0, 0.12, -6.8, -1),
    // Flow streaks.
    block("foam", -11, -6.5, 0.12, 0.17, -3.2, -2.6),
    block("foam", 5, 10.5, 0.12, 0.17, -5.2, -4.6),
    block("foam", -9, -4.5, 0.12, 0.17, -8.4, -7.8),
    block("foam", 6.5, 11, 0.12, 0.17, -9.6, -9),
    block("foam", -11.5, -7.5, 0.12, 0.17, 4.6, 5.2),
    block("foam", 7, 11.5, 0.12, 0.17, 2.4, 3),
];

/**
 * Deck from the gatehouse back over the water. Its far span is a single narrow
 * beam that rests on the snapped post, so the post stays visible from both
 * sides. Side rails and the two sound posts carry the near span.
 */
const BRIDGE: ColoredSolid[] = [
    block("plank", -2, 2, 4.8, 5.3, -2, 8),
    block("plank", -0.7, 0.7, 4.8, 5.3, -10.5, -2),
    block("freshWood", -2, 2, 5.3, 5.36, -1.2, -0.7),
    block("freshWood", -2, 2, 5.3, 5.36, 2.3, 2.8),
    block("freshWood", -2, 2, 5.3, 5.36, 5.8, 6.3),
    block("wood", -2.1, -1.8, 6.1, 6.4, -2, 8),
    block("wood", 1.8, 2.1, 6.1, 6.4, -2, 8),
    block("wood", -2.1, -1.8, 5.3, 6.1, -2, -1.7),
    block("wood", 1.8, 2.1, 5.3, 6.1, -2, -1.7),
    block("wood", -2.1, -1.8, 5.3, 6.1, 2.9, 3.2),
    block("wood", 1.8, 2.1, 5.3, 6.1, 2.9, 3.2),
    // Sound posts, near enough to the user that they never cover the broken one.
    block("wood", -1.9, -1.1, 0, 4.8, 0.2, 1.2),
    block("wood", 1.1, 1.9, 0, 4.8, 0.2, 1.2),
    block("wood", -1.9, -1.1, 0, 4.8, 5, 6),
    block("wood", 1.1, 1.9, 0, 4.8, 5, 6),
];

/** Near end of the bridge: a stone gatehouse with a ramp up into its arch. */
const BRIDGE_GATE: ColoredSolid[] = [
    block("stone", -5.6, 5.6, 0, 8.8, 8, 10.6),
    // Battlements.
    block("stoneTrim", -5.6, -3.6, 8.8, 9.5, 8, 10.6),
    block("stoneTrim", -1, 1, 8.8, 9.5, 8, 10.6),
    block("stoneTrim", 3.6, 5.6, 8.8, 9.5, 8, 10.6),
    block("stoneTrim", -5.6, 5.6, 8.4, 8.8, 10.6, 10.75),
    // Painted passage the deck runs into (flush on the front wall).
    slab("arch", 10.6, 10.68, [[-2.2, 5.3], [2.2, 5.3], [2.2, 6.7], [1.3, 7.65], [0, 7.95], [-1.3, 7.65], [-2.2, 6.7]]),
    // Painted water arches either side of the ramp.
    slab("water", 10.6, 10.68, [[-5.0, 0], [-3.0, 0], [-3.0, 2.4], [-3.5, 3.2], [-4.0, 3.45], [-4.5, 3.2], [-5.0, 2.4]]),
    slab("water", 10.6, 10.68, [[3.0, 0], [5.0, 0], [5.0, 2.4], [4.5, 3.2], [4.0, 3.45], [3.5, 3.2], [3.0, 2.4]]),
    // Plank ramp from the near bank (x prisms use [z, y] profiles).
    { solid: prism("x", -2, 2, [[10.6, 4.7], [15.1, 0], [15.9, 0], [10.6, 5.3]]), color: "plank" },
    rampBoard(11.4),
    rampBoard(12.7),
    rampBoard(14),
    // Hand rails on posts.
    { solid: prism("x", -2.5, -2.1, [[10.6, 6.7], [15.6, 1.5], [15.6, 2], [10.6, 7.2]]), color: "wood" },
    { solid: prism("x", 2.1, 2.5, [[10.6, 6.7], [15.6, 1.5], [15.6, 2], [10.6, 7.2]]), color: "wood" },
    block("wood", -2.5, -2.1, 0, 4.7, 12.5, 12.9),
    block("wood", 2.1, 2.5, 0, 4.7, 12.5, 12.9),
    block("wood", -2.5, -2.1, 0, 1.8, 15.1, 15.6),
    block("wood", 2.1, 2.5, 0, 1.8, 15.1, 15.6),
];

const ROUND_2: RoundSet = {
    terrain: [
        { id: "r2_river", solids: RIVER },
        { id: "r2_bridge", solids: BRIDGE },
    ],
    occluders: [{ id: "r2_bridgeGate", solids: BRIDGE_GATE }],
    clueParts: [
        {
            // Lower half of the far post, still standing in the water.
            id: "r2_postStump",
            bounds: box(0, 1.25, -9.5, 2.4, 2.5, 1.8),
            solids: [
                block("wood", -1.2, 1.2, 0, 1.45, -10.4, -8.6),
                block("freshWood", -1.2, 1.2, 1.45, 1.6, -10.4, -8.6),
                slab("freshWood", -10.2, -8.6, [[-1.2, 1.6], [-0.4, 1.6], [-0.95, 2.45]]),
                slab("freshWood", -10.2, -8.6, [[0.3, 1.6], [1.2, 1.6], [0.7, 2.3]]),
            ],
        },
        {
            // Upper half, knocked sideways but still hanging under the beam.
            id: "r2_postBrokenTop",
            bounds: box(0.45, 3.475, -9.5, 3.1, 2.65, 1.8),
            solids: [
                slab("wood", -10.4, -8.6, [[-0.2, 3.05], [2.0, 3.05], [1.1, 4.8], [-1.1, 4.8]]),
                block("freshWood", -0.2, 2.0, 2.9, 3.05, -10.4, -8.6),
                slab("freshWood", -10.2, -8.6, [[-0.2, 2.9], [0.6, 2.9], [0.2, 2.2]]),
                slab("freshWood", -10.2, -8.6, [[1.2, 2.9], [2.0, 2.9], [1.9, 2.15]]),
            ],
        },
    ],
};

// -------------------------------------------- Round 3: rock on the hill ----

/** Height of the hill's flat top; everything on the hill stands on it. */
const HILL_TOP = 1.4;

/** Eight-sided footprint, [x, z]. */
const HILL_BASE: number[][] = [
    [-8.5, -12.4], [8.5, -12.4], [12.8, -8], [12.8, 10], [8.5, 15], [-8.5, 15], [-12.8, 10], [-12.8, -8],
];
const HILL_MID: number[][] = taper(HILL_BASE, 0.92, 0, 1);

const HILL: ColoredSolid[] = [
    { solid: prism("y", 0, 0.8, HILL_BASE, HILL_MID), color: "grass" },
    { solid: prism("y", 0.8, HILL_TOP, HILL_MID, taper(HILL_MID, 0.93, 0, 1)), color: "grassTop" },
];

const ROCK_OUTLINE: number[][] = [
    [-5.0, HILL_TOP], [5.0, HILL_TOP], [5.6, 4.2], [4.9, 8.3], [3.5, 9.55], [-1.8, 9.55], [-4.4, 8.4], [-5.5, 5.0],
];

/** Boulder: full outline at the back, bevelled facets toward the user. */
const ROCK: ColoredSolid[] = [
    slab("rock", 8, 10.2, ROCK_OUTLINE),
    { solid: prism("z", 10.2, 12.6, ROCK_OUTLINE, taper(ROCK_OUTLINE, 0.55, -0.8, 4.4)), color: "rock" },
    {
        solid: prism(
            "y",
            HILL_TOP,
            3.4,
            [[-7.6, 10.6], [-4.6, 10.4], [-3.8, 12.4], [-5.8, 13.4], [-7.8, 12.4]],
            taper([[-7.6, 10.6], [-4.6, 10.4], [-3.8, 12.4], [-5.8, 13.4], [-7.8, 12.4]], 0.45, -5.8, 11.6)
        ),
        color: "rock",
    },
    {
        solid: prism(
            "y",
            HILL_TOP,
            2.8,
            [[3.6, 11.4], [6.2, 10.6], [7.4, 12.2], [6, 13.6], [4, 13]],
            taper([[3.6, 11.4], [6.2, 10.6], [7.4, 12.2], [6, 13.6], [4, 13]], 0.45, 5.4, 12)
        ),
        color: "rock",
    },
];

const ROUND_3: RoundSet = {
    terrain: [{ id: "r3_hill", solids: HILL }],
    occluders: [{ id: "r3_rock", solids: ROCK }],
    clueParts: [
        {
            // Rao's scout: white like the army, with a broad yellow sash and belt.
            id: "r3_scout",
            bounds: box(-2.1, 3.35, -9.2, 2.2, 3.9, 1.8),
            solids: [
                block("ally", -2.75, -2.15, 1.4, 2.5, -9.65, -8.75),
                block("ally", -1.95, -1.35, 1.4, 2.5, -9.65, -8.75),
                block("ally", -2.95, -1.15, 2.5, 4.15, -9.9, -8.5),
                block("ally", -2.55, -1.55, 4.15, 5.05, -9.7, -8.7),
                block("rao", -3.05, -1.05, 2.5, 3.05, -10, -8.4),
                slab("rao", -8.5, -8.32, [[-2.95, 4.15], [-2.0, 4.15], [-1.15, 3.05], [-2.1, 3.05]]),
                // Yellow cap.
                block("rao", -2.6, -1.5, 5.05, 5.3, -9.75, -8.65),
            ],
        },
        {
            id: "r3_campEnemy",
            bounds: box(0.45, 3.2, -9.2, 2.5, 3.6, 1.6),
            solids: [
                block("enemy", -0.55, 0.05, 1.4, 2.5, -9.65, -8.75),
                block("enemy", 0.25, 0.85, 1.4, 2.5, -9.65, -8.75),
                block("enemy", -0.75, 1.05, 2.5, 4.15, -9.9, -8.5),
                block("enemy", -0.35, 0.65, 4.15, 5.0, -9.7, -8.7),
                // Arm reaching out to the flag pole.
                block("enemy", 1.05, 1.7, 3.0, 3.5, -9.1, -8.6),
            ],
        },
        {
            id: "r3_flagPole",
            bounds: box(1.9, 3.7, -8.8, 0.4, 4.6, 0.4),
            solids: [block("trim", 1.7, 2.1, 1.4, 6.0, -9.0, -8.6)],
        },
        {
            id: "r3_redFlag",
            bounds: box(2.85, 5.1, -8.8, 1.5, 1.8, 0.3),
            solids: [slab("enemy", -8.95, -8.65, [[2.1, 4.2], [3.6, 4.45], [3.6, 5.75], [2.1, 6.0]])],
        },
    ],
};

/** Index = round index. */
export const ROUND_SETS: RoundSet[] = [ROUND_1, ROUND_2, ROUND_3];
