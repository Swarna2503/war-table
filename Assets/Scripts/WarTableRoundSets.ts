/**
 * WarTableRoundSets
 * Owns: the per-round terrain, occluders, clue parts and ambush spots (convex
 *   solids, WarTableRoot-local cm; see WarTableLayout for the frame).
 * Inputs: none (layout is an invariant, not an Inspector knob).
 * Must not: touch the scene or any Lens API, or hold rules or copy.
 *
 * Each round has two variants (truths A and B) behind the same hiding piece.
 * Invariants to re-check with tools/check-detail-visibility after any change (it tests
 * the 8 cm start zone's cube corners, edges and faces), for both variants:
 * - every clue part is fully hidden from every eye within 8 cm of the starting eye
 *   (head height included) and obvious from at least one reveal eye 30 cm to the
 *   side (rounds 1 and 2: both sides; round 3: both sides, every figure >= 0.9).
 *   The boulder is the tightest fit: wider and the far figure is lost from 30 cm,
 *   narrower and the start-zone corners see it;
 * - every vertex projected from the starting eye onto the banner plane (z = -17.5)
 *   stays under the banners (bottom edge 11.4; the boulder's shoulders reach 11.6
 *   at |x'| >= 5.5, a 0.2 cm graze of their lower corners) and under the "Next"
 *   button (y' < 13 in the middle);
 * - nothing sits at z > 9 with |x| > 13 (near corners are out of view).
 */
import { box, CluePart, ColoredSolid, ColorKey, Piece, point, prism, RoundScene, RoundSet, Swing, taper } from "./WarTableLayout";
import type { Truth } from "./WarTableContracts";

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

/** Large pitched tent: ridge runs front to back, so the peaked gable faces the user. */
const TENT: ColoredSolid[] = [
    slab("tent", 12.5, 16.5, [[-5.6, 0], [5.6, 0], [5.2, 10.2], [0, 14], [-5.2, 10.2]]),
    // Roof edging on the front gable.
    slab("tentTrim", 16.5, 16.64, [[-5.4, 9.3], [-5.2, 10.2], [0, 14], [0, 13.1]]),
    slab("tentTrim", 16.5, 16.64, [[0, 13.1], [0, 14], [5.2, 10.2], [5.4, 9.3]]),
    // Door opening with one flap folded back.
    slab("tentShade", 16.5, 16.58, [[-2.3, 0], [2.3, 0], [0, 8.4]]),
    slab("tentTrim", 16.58, 16.7, [[0.7, 0], [3.5, 0], [0, 8.4]]),
];

/** Variant B: a cold, abandoned camp. Ash and burnt logs in a stone ring, and a spear dropped beside it. */
const COLD_CAMP: ColoredSolid[] = [
    // A pale ash heap and two burnt logs with grey ends crossed over it: no flame and no light.
    { solid: prism("y", 0, 0.55, octagon(-1.8, -13, 1.25, 1.0), octagon(-1.8, -13, 1.0, 0.8)), color: "stone" },
    { solid: prism("y", 0.55, 1.15, octagon(-1.8, -13, 0.85, 0.65), octagon(-1.8, -13, 0.3, 0.25)), color: "trim" },
    slab("woodDark", -13.25, -12.75, [[-3.1, 0.35], [-0.7, 1.15], [-0.85, 1.6], [-3.2, 0.8]]),
    slab("woodDark", -13.35, -12.65, [[-3.0, 1.25], [-0.75, 0.35], [-0.65, 0.8], [-2.9, 1.7]]),
    block("trim", -3.25, -3.05, 0.4, 0.8, -13.25, -12.75),
    block("trim", -0.75, -0.55, 0.4, 0.8, -13.35, -12.65),
    block("rock", -3.2, -2.8, 0, 0.7, -12.4, -12.0),
    block("rock", -0.9, -0.5, 0, 0.7, -12.35, -11.95),
    // The dropped spear: its head propped on a stone, with a broad white point and a long red pennant.
    block("rock", 2.1, 3.0, 0, 1.2, -12.9, -12.1),
    slab("freshWood", -12.65, -12.15, [[-0.5, 0], [3.0, 1.5], [2.8, 2.0], [-0.65, 0.5]]),
    slab("trim", -12.75, -12.05, [[2.7, 1.2], [3.5, 1.15], [4.05, 2.35], [2.6, 2.4]]),
    slab("enemy", -12.8, -12.0, [[1.2, 1.1], [2.5, 1.7], [2.3, 2.9], [1.5, 2.2]]),
];

const ROUND_1: RoundScene = {
    terrain: [],
    occluders: [{ id: "r1_tent", solids: TENT }],
    variants: { A: {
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
    evidenceId: "r1_campSoldier",
    tick: point(1.3, 7.0, -12),
    ambushSpots: [point(-7.6, 0, 14.8), point(7.6, 0, 14.8), point(10.8, 0, 14.8)],
    }, B: {
    clueParts: [
        {
            id: "r1_coldCamp",
            bounds: box(0.4, 1.45, -12.9, 7.4, 2.9, 2.1),
            solids: COLD_CAMP,
        },
    ],
    evidenceId: "r1_coldCamp",
    tick: point(0.6, 5.0, -12),
    // Marching in is safe and waiting only costs time: nobody comes out.
    ambushSpots: [],
    } },
};

// ------------------------------------------ Round 2: bridge over a river ----

/** Water running from the far edge to the near edge, clear of army and generals. */
const RIVER: ColoredSolid[] = [
    // One slab of water, cut into strips that shade from shallow banks to a deeper middle; the outline is unchanged.
    block("water", -9.5, -7.6, 0, 0.12, -16.5, 16.5),
    block("waterMid", -7.6, -4.4, 0, 0.12, -16.5, 16.5),
    block("waterDeep", -4.4, 4.4, 0, 0.12, -16.5, 16.5),
    block("waterMid", 4.4, 7.6, 0, 0.12, -16.5, 16.5),
    block("water", 7.6, 9.5, 0, 0.12, -16.5, 16.5),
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

/** The spans over the water hinge near the banks, drop into the river and sink. */
export const LEFT_SPAN: Swing = { pivot: point(-9.5, 3.0, -11), angleDeg: -12, dropCm: 2.4 };
export const RIGHT_SPAN: Swing = { pivot: point(9.5, 3.0, -11), angleDeg: 12, dropCm: 2.4 };

/** What stays standing: the banks and the deck that rests on them. */
const BRIDGE: ColoredSolid[] = deck(-13, -9.5).concat(deck(9.5, 13), [
    block("rock", -13, -9.5, 0, 3.0, -12.4, -9.6),
    block("rock", 9.5, 13, 0, 3.0, -12.4, -9.6),
]);

/** A sound support under one span; it topples toward the gap when the span goes. */
function support(id: string, x0: number, x1: number, angleDeg: number): Piece {
    return {
        id: id,
        solids: [block("wood", x0, x1, 0, 3.0, -11.6, -10.4)],
        swing: { pivot: point((x0 + x1) / 2, 0, -11), angleDeg: angleDeg, dropCm: 0 },
    };
}

/** Flat bridge across the river. The middle span and its support are gone. */
const BRIDGE_PIECES: Piece[] = [
    { id: "r2_bridge", solids: BRIDGE },
    { id: "r2_spanLeft", solids: deck(-9.5, -2.4), swing: LEFT_SPAN },
    { id: "r2_spanRight", solids: deck(2.4, 9.5), swing: RIGHT_SPAN },
    support("r2_supportLeft", -6.9, -5.7, -75),
    support("r2_supportRight", 5.7, 6.9, 75),
];

/** The pine stands a hair right of the middle, which hides the saboteur from the whole start zone. */
export const PINE_X = 0.32;

/** One tier of the pine: an eight-sided cone slice standing at x = PINE_X, z = 12.5. */
function pineTier(color: ColorKey, y0: number, y1: number, r0: number, r1: number): ColoredSolid {
    return {
        solid: prism("y", y0, y1, octagon(PINE_X, 12.5, r0, r0 * 0.6), octagon(PINE_X, 12.5, r1, r1 * 0.6)),
        color: color,
    };
}

/**
 * One tier of the pine cut into thin slices of alternating shade, so it reads as layered branches.
 * The slices are exact sections of the tier's cone: the pine's outline is unchanged.
 */
function pineLayers(y0: number, y1: number, r0: number, r1: number, first: ColorKey, second: ColorKey): ColoredSolid[] {
    const n = Math.max(1, Math.round((y1 - y0) / 1.2));
    const radius = (y: number) => r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    const slices: ColoredSolid[] = [];
    for (let i = 0; i < n; i++) {
        const a = y0 + ((y1 - y0) * i) / n;
        const b = y0 + ((y1 - y0) * (i + 1)) / n;
        slices.push(pineTier(i % 2 === 0 ? first : second, a, b, radius(a), radius(b)));
    }
    return slices;
}

/** A tall, broad pine on the near bank that stands between the user and the broken span. */
const PINE: ColoredSolid[] = [].concat(
    pineLayers(0, 5.0, 5.2, 5.0, "grass", "grassTop"),
    pineLayers(5.0, 8.6, 5.1, 4.9, "grassTop", "grass"),
    pineLayers(8.6, 11.6, 4.9, 4.4, "grass", "grassTop"),
    pineLayers(11.6, 14.0, 4.2, 0.2, "grassTop", "grass")
);

/** Where the red saboteur kneels: on Rao's (left) bank, behind the bush, well away from the broken span. */
const SABOTEUR_X = -17.5;
const SABOTEUR_Z = -13.5;

/**
 * A bush near the left bank, 7 cm in front of the saboteur. It hides him from the whole start zone;
 * from about 30 cm to the left the line of sight slips past its left side. Solid blocks (not occluders),
 * so it stays on the board while the army wades.
 */
const BUSH: ColoredSolid[] = [
    block("grass", -18.35, -14.95, 0, 4.8, -8.4, -5.6),
    block("grassTop", -17.95, -15.35, 4.8, 6.4, -8.0, -6.0),
];

/**
 * A red saboteur crouched behind the left-bank bush: 70% of a soldier (a soldier is 1.8 x 4 x 1.4, so
 * he is about 1.26 wide, 2.8 tall and 1 deep), in the soldiers' style - boots, belt, steel
 * shoulders, face and helmet - bent at the knees with his head forward and an axe at his left.
 */
function crouchedSaboteur(cx: number, cz: number): ColoredSolid[] {
    return [
        // Boots and bent legs, knees forward.
        block("boot", cx - 0.58, cx - 0.04, 0, 0.28, cz - 0.4, cz + 0.4),
        block("boot", cx + 0.04, cx + 0.58, 0, 0.28, cz - 0.4, cz + 0.4),
        block("enemy", cx - 0.58, cx - 0.04, 0.28, 0.95, cz + 0.05, cz + 0.45),
        block("enemy", cx + 0.04, cx + 0.58, 0.28, 0.95, cz + 0.05, cz + 0.45),
        // Seat, belt, tunic and steel shoulders.
        block("enemy", cx - 0.63, cx + 0.63, 0.7, 1.05, cz - 0.4, cz + 0.2),
        block("belt", cx - 0.63, cx + 0.63, 1.05, 1.2, cz - 0.4, cz + 0.25),
        block("enemy", cx - 0.63, cx + 0.63, 1.2, 1.95, cz - 0.4, cz + 0.3),
        block("steel", cx - 0.63, cx + 0.63, 1.95, 2.02, cz - 0.4, cz + 0.3),
        // Small round shield on the chest.
        block("steel", cx - 0.28, cx + 0.28, 1.3, 1.85, cz + 0.3, cz + 0.36),
        // Head forward: face and helmet.
        block("skin", cx - 0.36, cx + 0.36, 2.02, 2.4, cz - 0.1, cz + 0.5),
        block("steel", cx - 0.36, cx + 0.36, 2.4, 2.8, cz - 0.12, cz + 0.5),
        // Axe on his left: pale handle and a broad stone head.
        block("plank", cx - 1.05, cx - 0.85, 0.1, 2.0, cz - 0.1, cz + 0.1),
        slab("stone", cz - 0.15, cz + 0.15, [[cx - 1.05, 2.2], [cx - 1.65, 2.3], [cx - 1.65, 1.6], [cx - 1.05, 1.7]]),
    ];
}

/** Variant B: the middle of a sound bridge, the same deck, rails and a standing support. */
function soundSpan(): ColoredSolid[] {
    const solids = deck(-2.4, 2.4);
    for (const z of [-12.25, -9.75]) {
        for (const x of [-1.8, 0, 1.8]) {
            solids.push(block("pole", x - 0.11, x + 0.11, 3.95, 4.95, z - 0.11, z + 0.11));
        }
        solids.push(block("rope", -2.4, 2.4, 4.62, 4.72, z - 0.05, z + 0.05));
        solids.push(block("rope", -2.4, 2.4, 4.3, 4.38, z - 0.05, z + 0.05));
    }
    solids.push(block("wood", -0.6, 0.6, 0, 3.0, -11.6, -10.4));
    return solids;
}

/** Eight-sided wheel standing in the x-y plane, with a pale hub and two spokes. */
function wheel(cx: number, cy: number, r: number, z: number): ColoredSolid[] {
    return [
        slab("plank", z - 0.2, z + 0.2, octagon(cx, cy, r, r)),
        slab("woodDark", z + 0.2, z + 0.25, octagon(cx, cy, r * 0.68, r * 0.68)),
        block("freshWood", cx - r * 0.66, cx + r * 0.66, cy - 0.12, cy + 0.12, z + 0.25, z + 0.3),
        block("freshWood", cx - 0.12, cx + 0.12, cy - r * 0.66, cy + r * 0.66, z + 0.25, z + 0.3),
        block("steel", cx - 0.22, cx + 0.22, cy - 0.22, cy + 0.22, z + 0.3, z + 0.4),
    ];
}

/** A cart sunk in the river: a tilted bed half under water, one wheel up and its shaft in the air. */
const CART: ColoredSolid[] = ([
    slab("plank", -9.45, -8.35, [[-1.6, 0.1], [1.5, 0.1], [1.5, 2.4], [-1.6, 1.3]]),
    slab("freshWood", -8.35, -8.25, [[-1.6, 1.0], [1.5, 2.1], [1.5, 2.4], [-1.6, 1.3]]),
    slab("freshWood", -9.5, -9.2, [[-1.65, 1.3], [1.55, 2.4], [1.55, 2.8], [-1.65, 1.7]]),
    // Shaft sticking up out of the water.
    slab("freshWood", -9.0, -8.7, [[-1.5, 1.0], [-2.6, 3.1], [-2.3, 3.3], [-1.2, 1.25]]),
] as ColoredSolid[]).concat(wheel(0.9, 2.15, 1.4, -8.05));

/** One breaking wave of the rapids: a pale blue base under a tall white crest. */
function wave(cx: number, cz: number, w: number, h: number): ColoredSolid[] {
    return [
        slab("foam", cz - 0.35, cz + 0.35, [[cx - w, 0.12], [cx + w, 0.12], [cx + w * 0.3, h]]),
        slab("trim", cz - 0.2, cz + 0.4, [[cx - w * 0.45, h * 0.4], [cx + w * 0.75, h * 0.35], [cx + w * 0.3, h + 0.15]]),
        block("trim", cx - w * 0.6, cx - w * 0.3, h * 0.9, h * 0.9 + 0.3, cz - 0.15, cz + 0.15),
    ];
}

/** White water below the cart, with two wet boulders. */
const RAPIDS: ColoredSolid[] = ([] as ColoredSolid[]).concat(
    wave(-2.35, -4.9, 0.85, 1.7),
    wave(-0.8, -4.4, 0.95, 1.2),
    wave(0.8, -4.2, 0.8, 1.0),
    wave(2.3, -4.8, 0.95, 1.8),
    wave(-1.7, -6.6, 0.85, 1.6),
    wave(0.2, -6.0, 0.95, 1.1),
    wave(1.9, -6.7, 0.85, 1.4),
    [
        { solid: prism("y", 0.1, 1.5, octagon(-3.0, -6.0, 0.6, 0.55), octagon(-3.0, -6.0, 0.3, 0.25)), color: "rock" },
        { solid: prism("y", 0.1, 1.2, octagon(3.15, -5.9, 0.5, 0.45), octagon(3.15, -5.9, 0.25, 0.2)), color: "stone" },
        { solid: prism("y", 0.12, 0.25, octagon(0.1, -5.6, 3.4, 2.2)), color: "trim" },
    ]
);

const SABOTEUR: CluePart = {
    id: "r2_saboteur",
    bounds: box(SABOTEUR_X - 0.5, 1.4, SABOTEUR_Z, 2.5, 2.8, 1.2),
    pinch: box(SABOTEUR_X - 0.2, 1.4, SABOTEUR_Z + 0.2, 2.6, 2.8, 2.4),
    solids: crouchedSaboteur(SABOTEUR_X, SABOTEUR_Z),
};

const ROUND_2: RoundScene = {
    terrain: [
        { id: "r2_river", solids: RIVER } as Piece,
        { id: "r2_bush", solids: BUSH } as Piece,
    ].concat(BRIDGE_PIECES),
    occluders: [{ id: "r2_pine", solids: PINE }],
    bonus: SABOTEUR,
    bonusTick: point(SABOTEUR_X + 0.1, 7.6, SABOTEUR_Z + 0.5),
    variants: { A: {
    clueParts: [
        {
            // Splintered end of the deck on the left of the gap.
            id: "r2_brokenEndLeft",
            bounds: box(-1.95, 3.3, -11, 0.9, 0.6, 2.4),
            solids: [slab("freshWood", -12.2, -9.8, [[-2.4, 3.0], [-1.5, 3.45], [-2.4, 3.6]])],
            swing: LEFT_SPAN,
        },
        {
            // Splintered end on the right.
            id: "r2_brokenEndRight",
            bounds: box(1.95, 3.3, -11, 0.9, 0.6, 2.4),
            solids: [slab("freshWood", -12.2, -9.8, [[2.4, 3.0], [2.4, 3.6], [1.5, 3.45]])],
            swing: RIGHT_SPAN,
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
            pinch: box(0.4, 1.5, -10, 3.0, 3.4, 4.2),
            solids: [
                block("wood", 0.9, 2.1, 0, 1.2, -11.6, -10.4),
                slab("freshWood", -11.6, -10.4, [[0.9, 1.2], [1.5, 1.2], [1.05, 2.0]]),
                slab("freshWood", -11.6, -10.4, [[1.55, 1.2], [2.1, 1.2], [1.95, 1.75]]),
                slab("wood", -9.5, -8.5, [[-0.5, 0.12], [2.4, 0.9], [2.2, 1.65], [-0.7, 0.85]]),
                slab("freshWood", -8.5, -8.4, [[-0.5, 0.12], [-0.05, 0.25], [-0.25, 0.98], [-0.7, 0.85]]),
            ],
        },
    ],
    evidenceId: "r2_brokenSupport",
    tick: point(0.9, 4.6, -10),
    ambushSpots: [],
    // Clear of the pine as far as the spans allow, so the fall is seen from the start.
    collapse: { riderX: [8.4, 6.2], deckY: 3.6, z: -11, endX: 13.8, left: LEFT_SPAN, right: RIGHT_SPAN },
    }, B: {
    clueParts: [
        {
            id: "r2_cart",
            bounds: box(-0.2, 1.8, -8.6, 5.1, 3.5, 2.0),
            pinch: box(0, 1.9, -6.8, 7.2, 4.0, 5.4),
            solids: CART,
        },
        { id: "r2_rapids", bounds: box(0.05, 1.05, -5.6, 7.5, 1.9, 4.4), solids: RAPIDS },
        { id: "r2_soundSpan", bounds: box(0, 2.5, -11, 4.8, 5.0, 2.8), solids: soundSpan() },
    ],
    evidenceId: "r2_cart",
    tick: point(0, 6.4, -7.5),
    ambushSpots: [],
    } },
};

// -------------------------------------------- Round 3: rock on the hill ----

/** Height of the hill's flat top; everything on the hill stands on it. */
export const HILL_TOP = 1.1;

/** Eight-sided footprint, [x, z]. */
const HILL_BASE: number[][] = [
    [-7.5, -16.5], [7.5, -16.5], [11, -13], [11, 11], [7.5, 15], [-7.5, 15], [-11, 11], [-11, -13],
];
const HILL_MID: number[][] = taper(HILL_BASE, 0.96, 0, 0);

const HILL: ColoredSolid[] = [
    { solid: prism("y", 0, 0.8, HILL_BASE, HILL_MID), color: "grass" },
    { solid: prism("y", 0.8, HILL_TOP, HILL_MID, taper(HILL_MID, 0.96, 0, 0)), color: "grassTop" },
    // The path up the hill, along its right side.
    block("trim", 8.5, 9.9, HILL_TOP, HILL_TOP + 0.08, -13, 12.5),
];

/** Wide and tall enough to hide everyone behind it from the whole start zone; the sides see past it. */
const ROCK_BASE: number[][] = [[-6.3, 0], [6.3, 0], [6.1, 10], [-6.1, 10]];
const ROCK_CROWN: number[][] = [[-6.1, 10], [6.1, 10], [6.4, 12], [4.6, 14.4], [-4.6, 14.4], [-6.4, 12]];

/** Both halves are convex; each is full size in the middle and bevelled to the front and back. */
const ROCK: ColoredSolid[] = [ROCK_BASE, ROCK_CROWN].reduce(
    (solids: ColoredSolid[], outline) =>
        solids.concat([
            { solid: prism("z", 14.2, 15.2, taper(outline, 0.8, 0, 0), outline), color: "rock" as ColorKey },
            slab("rock", 15.2, 16.0, outline),
            { solid: prism("z", 16.0, 16.9, outline, taper(outline, 0.8, 0, 0)), color: "rock" as ColorKey },
        ]),
    []
);

/** Depth of the row of figures hiding at the back of the hill. */
const HIDING_Z = -14;

/** A red soldier crouching behind the rock with a spear held in front. */
function hider(id: string, cx: number) {
    return {
        id: id,
        bounds: box(cx + 0.1, HILL_TOP + 2.05, HIDING_Z + 0.2, 2.2, 4.1, 1.8),
        solids: figure("enemy", cx, HILL_TOP, HIDING_Z, 0.7).concat(
            spear(cx + 0.55, HILL_TOP, HILL_TOP + 4.1, HIDING_Z + 0.86)
        ),
    };
}

/** The valley road along each side of the hill, which the army follows. */
const VALLEY_ROAD: ColoredSolid[] = [
    block("stone", -19.6, -12.6, 0, 0.06, -14, 10.5),
    block("stone", 12.6, 19.6, 0, 0.06, -14, 10.5),
];

/** Variant B: a red soldier striding toward the valley (+x), face and levelled spear turned that way. */
function valleyRunner(id: string, cx: number) {
    return {
        id: id,
        bounds: box(cx + 0.35, HILL_TOP + 2.0, HIDING_Z + 0.2, 2.6, 4.0, 2.0),
        solids: [
            // Legs apart in a stride, torso and head leaning the way he goes.
            slab("enemy", HIDING_Z - 0.45, HIDING_Z + 0.45, [[cx - 0.9, HILL_TOP], [cx - 0.35, HILL_TOP], [cx + 0.1, HILL_TOP + 1.2], [cx - 0.4, HILL_TOP + 1.2]]),
            slab("enemy", HIDING_Z - 0.45, HIDING_Z + 0.45, [[cx + 0.45, HILL_TOP], [cx + 1.0, HILL_TOP], [cx + 0.3, HILL_TOP + 1.2], [cx - 0.2, HILL_TOP + 1.2]]),
            slab("enemy", HIDING_Z - 0.7, HIDING_Z + 0.7, [[cx - 0.65, HILL_TOP + 1.15], [cx + 0.65, HILL_TOP + 1.15], [cx + 1.05, HILL_TOP + 2.85], [cx - 0.25, HILL_TOP + 2.85]]),
            slab("skin", HIDING_Z - 0.5, HIDING_Z + 0.5, [[cx - 0.05, HILL_TOP + 2.85], [cx + 1.0, HILL_TOP + 2.85], [cx + 1.2, HILL_TOP + 3.35], [cx + 0.15, HILL_TOP + 3.35]]),
            slab("steel", HIDING_Z - 0.52, HIDING_Z + 0.52, [[cx + 0.0, HILL_TOP + 3.35], [cx + 1.1, HILL_TOP + 3.35], [cx + 1.2, HILL_TOP + 3.75], [cx + 0.2, HILL_TOP + 3.75]]),
            // Spear levelled at the valley.
            slab("plank", HIDING_Z + 0.75, HIDING_Z + 0.97, [[cx - 0.7, HILL_TOP + 2.35], [cx + 1.1, HILL_TOP + 1.65], [cx + 1.18, HILL_TOP + 1.9], [cx - 0.62, HILL_TOP + 2.6]]),
            slab("trim", HIDING_Z + 0.72, HIDING_Z + 1.0, [[cx + 1.02, HILL_TOP + 1.4], [cx + 1.65, HILL_TOP + 1.45], [cx + 1.25, HILL_TOP + 2.15]]),
        ] as ColoredSolid[],
    };
}

const ROUND_3: RoundScene = {
    terrain: [
        { id: "r3_hill", solids: HILL },
        { id: "r3_valleyRoad", solids: VALLEY_ROAD },
    ],
    occluders: [{ id: "r3_rock", solids: ROCK }],
    variants: { A: {
    clueParts: [
        {
            // The traitor's man, all in the traitor's colour, standing and pointing the others toward the path.
            id: "r3_scout",
            traitorColors: true,
            bounds: box(-2.65, HILL_TOP + 2.15, HIDING_Z, 3.6, 4.3, 1.4),
            solids: figure("team", -3.55, HILL_TOP, HIDING_Z, 1.15).concat([
                // Pointing arm, raised over the others toward the path.
                slab("team", HIDING_Z + 0.1, HIDING_Z + 0.6, [[-2.65, 3.4], [-1.0, 4.6], [-1.25, 5.05], [-2.65, 4.0]]),
            ]),
        },
        hider("r3_enemy1", -1.2),
        hider("r3_enemy2", 1.15),
        hider("r3_enemy3", 3.5),
    ],
    evidenceId: "r3_scout",
    tick: point(-2.65, HILL_TOP + 7.4, HIDING_Z + 1),
    // Beside and in front of the rock, on the front of the hill.
    ambushSpots: [point(-8.4, HILL_TOP, 13), point(8.4, HILL_TOP, 13), point(0, HILL_TOP, 12.8)],
    }, B: {
    clueParts: [
        {
            // The traitor's man, standing at the other end and pointing down to the valley.
            id: "r3_signal",
            traitorColors: true,
            bounds: box(-2.9, HILL_TOP + 2.15, HIDING_Z, 3.2, 4.3, 1.4),
            solids: figure("team", -3.55, HILL_TOP, HIDING_Z, 1.15).concat([
                // Pointing arm, held out and sloping down toward the valley.
                slab("team", HIDING_Z + 0.1, HIDING_Z + 0.6, [[-2.65, 3.75], [-1.55, 2.85], [-1.3, 3.25], [-2.65, 4.35]]),
            ]),
        },
        valleyRunner("r3_runner1", -0.75),
        valleyRunner("r3_runner2", 1.45),
        valleyRunner("r3_runner3", 3.55),
    ],
    evidenceId: "r3_signal",
    tick: point(-2.9, HILL_TOP + 7.4, HIDING_Z + 1),
    // In the valleys beside the hill, on the roads the army takes.
    ambushSpots: [point(13.4, 0, -12.6), point(19.0, 0, -13.4), point(-13.4, 0, -12.6)],
    } },
};

/** Index = round index. */
export const ROUND_SCENES: RoundScene[] = [ROUND_1, ROUND_2, ROUND_3];

/** One round as it is on the board under `truth`. */
export function roundSet(roundIndex: number, truth: Truth): RoundSet {
    const scene = ROUND_SCENES[roundIndex];
    return Object.assign({}, scene, scene.variants[truth]);
}
