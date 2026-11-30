/**
 * WarTableRoundSets
 * Owns: the per-round terrain, occluders, clue parts and ambush spots (convex
 *   solids, WarTableRoot-local cm; see WarTableLayout for the frame).
 * Inputs: none (layout is an invariant, not an Inspector knob).
 * Must not: touch the scene or any Lens API, or hold rules or copy.
 *
 * Invariants to re-check with WarTableVisibility after any change:
 * - every clue part is hidden from the starting eye +-3 cm and obvious from at
 *   least one reveal eye 30 cm to the side (rounds 1 and 2: both sides;
 *   round 3: the right side);
 * - every vertex projected from the starting eye onto the banner plane stays
 *   under the counter plate (y' < 5.9). At occluder depth that means about
 *   y <= 10.0 at z = 11 and y <= 10.4 at z = 14;
 * - nothing sits at z > 9 with |x| > 13 (near corners are out of view).
 */
import { box, ColoredSolid, ColorKey, point, prism, PrismSolid, RoundSet, taper } from "./WarTableLayout";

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

/** Eight-sided footprint [x, z] centred on (cx, cz) with radii rx and rz. */
function octagon(cx: number, cz: number, rx: number, rz: number): number[][] {
    const k = 0.414;
    return [
        [cx - rx * k, cz - rz], [cx + rx * k, cz - rz], [cx + rx, cz - rz * k], [cx + rx, cz + rz * k],
        [cx + rx * k, cz + rz], [cx - rx * k, cz + rz], [cx - rx, cz + rz * k], [cx - rx, cz - rz * k],
    ];
}

/**
 * A soldier with the same legs, torso and head sizes as the army, standing on
 * y = base. `legs` is the leg height: 1.4 stands, 0.7 crouches.
 */
function figure(color: ColorKey, cx: number, base: number, cz: number, legs: number): ColoredSolid[] {
    const hip = base + legs;
    const legDepth = legs < 1.4 ? 1.3 : 0.9;
    return [
        block(color, cx - 0.72, cx - 0.12, base, hip, cz - legDepth / 2, cz + legDepth / 2),
        block(color, cx + 0.12, cx + 0.72, base, hip, cz - legDepth / 2, cz + legDepth / 2),
        block(color, cx - 0.9, cx + 0.9, hip, hip + 1.7, cz - 0.7, cz + 0.7),
        block(color, cx - 0.5, cx + 0.5, hip + 1.7, hip + 2.6, cz - 0.5, cz + 0.5),
    ];
}

/** Upright spear: a pale shaft from `base` with a white point ending at `top`. */
function spear(x: number, base: number, top: number, z: number): ColoredSolid[] {
    const neck = top - 0.9;
    return [
        block("plank", x - 0.16, x + 0.16, base, neck, z - 0.16, z + 0.16),
        slab("trim", z - 0.2, z + 0.2, [[x - 0.46, neck], [x + 0.46, neck], [x, top]]),
    ];
}

// ------------------------------------------------ Round 1: tent and camp ----

/** Pitched tent: ridge runs front to back, so the peaked gable faces the user. */
const TENT: ColoredSolid[] = [
    slab("tent", 12, 15.5, [[-4.5, 0], [4.5, 0], [4.15, 7.9], [0, 10.15], [-4.15, 7.9]]),
    // Roof edging on the front gable.
    slab("tentTrim", 15.5, 15.64, [[-4.3, 7.1], [-4.15, 7.9], [0, 10.15], [0, 9.3]]),
    slab("tentTrim", 15.5, 15.64, [[0, 9.3], [0, 10.15], [4.15, 7.9], [4.3, 7.1]]),
    // Door opening with one flap folded back.
    slab("tentShade", 15.5, 15.58, [[-1.9, 0], [1.9, 0], [0, 6.8]]),
    slab("tentTrim", 15.58, 15.7, [[0.6, 0], [2.9, 0], [0, 6.8]]),
];

const ROUND_1: RoundSet = {
    terrain: [],
    occluders: [{ id: "r1_tent", solids: TENT }],
    clueParts: [
        {
            // Crouching: shorter legs, same torso and head as the army, spear upright.
            id: "r1_campSoldier",
            bounds: box(1.31, 2.3, -13, 2.6, 4.6, 1.8),
            solids: figure("enemy", 1.7, 0, -13, 0.7)
                .concat(spear(0.47, 0, 4.6, -12.7), [block("enemy", 0.5, 0.82, 1.4, 1.9, -12.9, -12.5)]),
        },
        {
            id: "r1_campFire",
            bounds: box(-1.95, 1.4, -13, 2.6, 2.8, 2),
            solids: [
                block("wood", -3.2, -0.7, 0, 0.4, -13.25, -12.75),
                block("wood", -2.15, -1.75, 0, 0.4, -14, -12),
                slab("flame", -13.45, -12.55, [[-2.8, 0.4], [-1.0, 0.4], [-1.9, 2.8]]),
                slab("flame", -13.2, -12.4, [[-3.2, 0.4], [-2.4, 0.4], [-2.95, 1.8]]),
                slab("flame", -13.2, -12.4, [[-1.4, 0.4], [-0.7, 0.4], [-0.95, 1.9]]),
                slab("flameCore", -13.65, -12.2, [[-2.4, 0.4], [-1.4, 0.4], [-1.9, 1.8]]),
            ],
        },
    ],
    ambushSpots: [point(-7.6, 0, 14.8), point(7.6, 0, 14.8), point(10.8, 0, 14.8)],
};

// ------------------------------------------ Round 2: bridge over a river ----

/** Water running from the far edge to the near edge, clear of army and generals. */
const RIVER: ColoredSolid[] = [
    block("water", -9.5, 9.5, 0, 0.12, -16.5, 16.5),
    // Flow streaks.
    block("foam", -7.6, -7.0, 0.12, 0.17, -5.5, -1),
    block("foam", 5.8, 6.4, 0.12, 0.17, -4, 0.5),
    block("foam", -4.2, -3.6, 0.12, 0.17, 1.5, 6),
    block("foam", 3.0, 3.6, 0.12, 0.17, 3.5, 8),
    block("foam", -7.0, -6.4, 0.12, 0.17, 9, 13),
    block("foam", 6.6, 7.2, 0.12, 0.17, 10, 14),
];

/** One half of the flat deck from x0 to x1, with plank seams and low edge beams. */
function deck(x0: number, x1: number): ColoredSolid[] {
    const solids: ColoredSolid[] = [
        block("plank", x0, x1, 3.0, 3.6, -12.4, -9.6),
        block("wood", x0, x1, 3.6, 3.95, -12.4, -12.1),
        block("wood", x0, x1, 3.6, 3.95, -9.9, -9.6),
    ];
    for (let x = x0 + 1.8; x < x1 - 0.5; x += 1.8) {
        solids.push(block("wood", x - 0.1, x + 0.1, 3.6, 3.66, -12.1, -9.9));
    }
    return solids;
}

/** Flat bridge across the river. The middle span and its support are gone. */
const BRIDGE: ColoredSolid[] = deck(-13, -2.4).concat(deck(2.4, 13), [
    // Banks under both ends and the two sound supports.
    block("rock", -13, -9.5, 0, 3.0, -12.4, -9.6),
    block("rock", 9.5, 13, 0, 3.0, -12.4, -9.6),
    block("wood", -6.9, -5.7, 0, 3.0, -11.6, -10.4),
    block("wood", 5.7, 6.9, 0, 3.0, -11.6, -10.4),
]);

/** One tier of the pine: an eight-sided cone slice standing at x = 0, z = 12. */
function pineTier(color: ColorKey, y0: number, y1: number, r0: number, r1: number): ColoredSolid {
    return {
        solid: prism("y", y0, y1, octagon(0, 12, r0, r0 * 0.55), octagon(0, 12, r1, r1 * 0.55)),
        color: color,
    };
}

/** A broad pine on the near bank that stands between the user and the broken span. */
const PINE: ColoredSolid[] = [
    pineTier("grass", 0, 4.0, 4.0, 3.3),
    pineTier("grassTop", 4.0, 6.8, 3.8, 3.1),
    pineTier("grass", 6.8, 8.6, 3.55, 2.75),
    pineTier("grassTop", 8.6, 10.1, 2.9, 0.15),
];

const ROUND_2: RoundSet = {
    terrain: [
        { id: "r2_river", solids: RIVER },
        { id: "r2_bridge", solids: BRIDGE },
    ],
    occluders: [{ id: "r2_pine", solids: PINE }],
    clueParts: [
        {
            // Splintered ends of the deck on both sides of the gap.
            id: "r2_brokenEnds",
            bounds: box(0, 3.3, -11, 4.8, 0.6, 2.4),
            solids: [
                slab("freshWood", -12.2, -9.8, [[-2.4, 3.0], [-1.5, 3.45], [-2.4, 3.6]]),
                slab("freshWood", -12.2, -9.8, [[2.4, 3.0], [2.4, 3.6], [1.5, 3.45]]),
            ],
        },
        {
            // The missing span, hanging from nothing and resting in the water.
            id: "r2_fallenDeck",
            bounds: box(-0.85, 1.535, -10.95, 3.1, 2.83, 2.5),
            solids: [
                slab("plank", -12.2, -9.8, [[-2.4, 2.3], [0.3, 0.12], [0.7, 0.6], [-2.4, 2.95]]),
                slab("freshWood", -9.8, -9.7, [[-1.5, 1.75], [-1.1, 1.45], [-0.75, 1.9], [-1.15, 2.2]]),
            ],
        },
        {
            // Snapped support: a stump in the water and the post lying beside it.
            id: "r2_brokenSupport",
            bounds: box(0.9, 1.0, -10, 3.4, 2.0, 3.2),
            solids: [
                block("wood", 0.9, 2.1, 0, 1.2, -11.6, -10.4),
                slab("freshWood", -11.6, -10.4, [[0.9, 1.2], [1.5, 1.2], [1.05, 2.0]]),
                slab("freshWood", -11.6, -10.4, [[1.55, 1.2], [2.1, 1.2], [1.95, 1.75]]),
                slab("wood", -9.5, -8.5, [[-0.5, 0.12], [2.4, 0.9], [2.2, 1.65], [-0.7, 0.85]]),
                slab("freshWood", -8.5, -8.4, [[-0.5, 0.12], [-0.05, 0.25], [-0.25, 0.98], [-0.7, 0.85]]),
            ],
        },
    ],
    // On the deck, either side of the pine and clear of the counter.
    ambushSpots: [point(-11.7, 3.6, -11), point(-9.4, 3.6, -11), point(10.4, 3.6, -11)],
};

// -------------------------------------------- Round 3: rock on the hill ----

/** Height of the hill's flat top; everything on the hill stands on it. */
const HILL_TOP = 1.4;

/** Eight-sided footprint, [x, z]. */
const HILL_BASE: number[][] = [
    [-7.5, -16], [7.5, -16], [11, -12.5], [11, 11], [7.5, 15], [-7.5, 15], [-11, 11], [-11, -12.5],
];
const HILL_MID: number[][] = taper(HILL_BASE, 0.96, 0, 0);

const HILL: ColoredSolid[] = [
    { solid: prism("y", 0, 0.8, HILL_BASE, HILL_MID), color: "grass" },
    { solid: prism("y", 0.8, HILL_TOP, HILL_MID, taper(HILL_MID, 0.96, 0, 0)), color: "grassTop" },
    // The path up the hill, along its right side.
    block("trim", 8.5, 9.9, HILL_TOP, HILL_TOP + 0.08, -13, 12.5),
];

const ROCK_OUTLINE: number[][] = [
    [-7.0, HILL_TOP], [7.05, HILL_TOP], [7.2, 5.5], [6.85, 9.85], [3.0, 10.0], [-2.0, 9.8], [-5.6, 8.4], [-7.2, 4.8],
];

/** Boulder: full outline at the back, bevelled facets toward the user. */
const ROCK: ColoredSolid[] = [
    slab("rock", 11, 12.4, ROCK_OUTLINE),
    { solid: prism("z", 12.4, 13.5, ROCK_OUTLINE, taper(ROCK_OUTLINE, 0.65, -0.8, 4.4)), color: "rock" },
];

/** A red soldier crouching behind the rock with a spear held in front. */
function hider(id: string, cx: number, cz: number) {
    return {
        id: id,
        bounds: box(cx + 0.1, HILL_TOP + 2.05, cz + 0.2, 2.2, 4.1, 1.8),
        solids: figure("enemy", cx, HILL_TOP, cz, 0.7).concat(spear(cx + 0.55, HILL_TOP, HILL_TOP + 4.1, cz + 0.86)),
    };
}

const ROUND_3: RoundSet = {
    terrain: [{ id: "r3_hill", solids: HILL }],
    occluders: [{ id: "r3_rock", solids: ROCK }],
    clueParts: [
        {
            // Rao's man, all in yellow, standing and pointing at the path.
            id: "r3_scout",
            bounds: box(1.35, HILL_TOP + 2.15, -11, 3.8, 4.3, 1.4),
            solids: figure("rao", 0.4, HILL_TOP, -11, 1.4).concat([
                // Pointing arm, raised over the others toward the path.
                slab("rao", -10.9, -10.4, [[1.3, 3.8], [3.2, 5.0], [2.95, 5.45], [1.3, 4.4]]),
            ]),
        },
        hider("r3_enemy1", 2.9, -13.2),
        hider("r3_enemy2", 5.0, -12.2),
        hider("r3_enemy3", 7.1, -13.2),
    ],
    ambushSpots: [point(-5.8, 0.35, 14.8), point(0, 0.35, 14.8), point(5.8, 0.35, 14.8)],
};

/** Index = round index. */
export const ROUND_SETS: RoundSet[] = [ROUND_1, ROUND_2, ROUND_3];
