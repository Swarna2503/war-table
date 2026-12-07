/**
 * WarTableLayout
 * Owns: the single source of truth for the shared solid types and for the board,
 *   figure, army, UI and viewpoint positions. All values are WarTableRoot-local
 *   cm: origin = centre of the tabletop top surface, +X user's right, +Y up,
 *   +Z toward the user. The per-round solids live in WarTableRoundSets.
 * Inputs: none (layout is an invariant, not an Inspector knob).
 * Must not: touch the scene or any Lens API. The scene builder renders these
 *   solids and WarTableVisibility ray-tests the same ones.
 */
import type { GeneralId, MovePlan, Story, Vec3Like } from "./WarTableContracts";

/** Axis-aligned box. */
export interface BoxSolid {
    kind: "box";
    center: Vec3Like;
    size: Vec3Like;
}

/**
 * Convex polygon extruded along one axis from `from` to `to`.
 * axis "x": profile points are [z, y]. axis "y": [x, z]. axis "z": [x, y].
 * Profile winding may be either direction. An `endProfile` (the profile at
 * `to`) tapers the solid; make it with `taper` so every side face stays flat.
 */
export interface PrismSolid {
    kind: "prism";
    axis: "x" | "y" | "z";
    from: number;
    to: number;
    profile: number[][];
    endProfile?: number[][];
}

export type Solid = BoxSolid | PrismSolid;

/** Colours with a fixed value in FIXED_COLORS. */
export type FixedColorKey =
    | "tent"
    | "tentShade"
    | "tentTrim"
    | "wood"
    | "plank"
    | "freshWood"
    | "stone"
    | "water"
    | "foam"
    | "grass"
    | "grassTop"
    | "rock"
    | "flame"
    | "flameCore"
    | "skin"
    | "tick"
    | "trim"
    | "meadow"
    | "waterMid"
    | "waterDeep"
    | "boot"
    | "belt"
    | "steel"
    | "dirt"
    | "dirtLight"
    | "woodDark"
    | "shadowSoft"
    | "shadowDeep"
    | "tentStripe"
    | "rope"
    | "pole"
    | "ember";
/** "terrain", "ally", "enemy", "rao", "meera" are Inspector colours; "team" = owner's colour, "teamDark" a deeper shade of it. */
export type ColorKey = FixedColorKey | "terrain" | "ally" | "enemy" | "rao" | "meera" | "team" | "teamDark";

/** RGB 0..1. No dark values: the display is additive. */
export const FIXED_COLORS: Record<FixedColorKey, number[]> = {
    tent: [0.78, 0.66, 1.0],
    tentShade: [0.52, 0.4, 0.76],
    tentTrim: [1.0, 0.95, 0.78],
    wood: [0.78, 0.54, 0.32],
    plank: [0.94, 0.72, 0.46],
    freshWood: [1.0, 0.9, 0.62],
    stone: [0.74, 0.8, 0.88],
    water: [0.34, 0.7, 1.0],
    foam: [0.76, 0.92, 1.0],
    grass: [0.44, 0.7, 0.34],
    grassTop: [0.56, 0.84, 0.4],
    rock: [0.8, 0.74, 0.68],
    flame: [1.0, 0.55, 0.12],
    flameCore: [1.0, 0.88, 0.3],
    skin: [0.95, 0.76, 0.58],
    tick: [0.5, 1.0, 0.55],
    trim: [0.96, 0.94, 0.86],
    // Warm and never dark: the display is additive.
    meadow: [0.7, 0.8, 0.46],
    waterMid: [0.24, 0.56, 0.92],
    waterDeep: [0.16, 0.42, 0.82],
    boot: [0.66, 0.48, 0.3],
    belt: [0.8, 0.56, 0.28],
    steel: [0.82, 0.86, 0.92],
    dirt: [0.74, 0.58, 0.38],
    dirtLight: [0.86, 0.7, 0.48],
    woodDark: [0.58, 0.38, 0.22],
    shadowSoft: [0.72, 0.62, 0.42],
    shadowDeep: [0.6, 0.5, 0.34],
    tentStripe: [0.9, 0.78, 1.0],
    rope: [0.9, 0.8, 0.6],
    pole: [0.7, 0.5, 0.3],
    ember: [1.0, 0.7, 0.25],
};

export interface ColoredSolid {
    solid: Solid;
    color: ColorKey;
}

/** How a piece moves when a collapse reaches its end; angles turn about +Z. */
export interface Swing {
    pivot: Vec3Like;
    angleDeg: number;
    dropCm: number;
}

export interface Piece {
    id: string;
    solids: ColoredSolid[];
    /** Set on pieces that give way in the round's collapse. */
    swing?: Swing;
    /** Its "team" colour is the current traitor's. */
    traitorColors?: boolean;
}

/**
 * A crossing that gives way under the soldiers sent over it. Each side of the
 * gap mirrors the other.
 */
export interface Collapse {
    /** Distances from the middle where soldiers stand on a side, in filling order. */
    riderX: number[];
    deckY: number;
    z: number;
    /** Distance from the middle of each end of the crossing, where soldiers climb on. */
    endX: number;
    /** How the span under each side's soldiers moves. */
    left: Swing;
    right: Swing;
}

/** Where a point carried by a swinging piece is when the swing is `progress` (0..1) done. */
export function swingPoint(swing: Swing, progress: number, p: Vec3Like): Vec3Like {
    const angle = (swing.angleDeg * progress * Math.PI) / 180;
    const dx = p.x - swing.pivot.x;
    const dy = p.y - swing.pivot.y;
    return point(
        swing.pivot.x + dx * Math.cos(angle) - dy * Math.sin(angle),
        swing.pivot.y + dx * Math.sin(angle) + dy * Math.cos(angle) - swing.dropCm * progress,
        p.z
    );
}

/** A clue piece; every solid stays inside `bounds`. */
export interface CluePart extends Piece {
    bounds: BoxSolid;
    /** The box a pinch is accepted in, when it must differ from `bounds` plus the usual margin. */
    pinch?: BoxSolid;
}

/** What lies hidden behind a round's hiding piece under one of its two truths. */
export interface RoundVariant {
    clueParts: CluePart[];
    /** The clue part a pinch marks as evidence. */
    evidenceId: string;
    /** Centre of the small tick shown above the evidence clue once it is marked. */
    tick: Vec3Like;
    /** Feet positions where red soldiers appear after a bad order; empty for none. */
    ambushSpots: Vec3Like[];
    /** Set when a bad order brings the crossing down under the soldiers lost to it. */
    collapse?: Collapse;
}

/** Everything of one round that is the same under both truths. */
export interface RoundScene {
    /** Low ground features (river, bridge deck, hill). */
    terrain: Piece[];
    /** Large pieces that hide the clue from the starting view. */
    occluders: Piece[];
    /** An optional extra clue (the saboteur): hidden like the others, worth points, not evidence. */
    bonus?: CluePart;
    /** The same as `tick`, for the bonus clue. */
    bonusTick?: Vec3Like;
    variants: { A: RoundVariant; B: RoundVariant };
}

/** One round as it is on the board: the shared scene with one variant. */
export interface RoundSet extends RoundScene, RoundVariant {}

export interface ArmySlot {
    id: string;
    /** Base (feet) position. */
    position: Vec3Like;
}

export interface GeneralSlot {
    id: GeneralId;
    position: Vec3Like;
}

/** A thick straight stroke from (x0, y0) to (x1, y1), as a prism along z. */
function stroke(x0: number, y0: number, x1: number, y1: number, width: number, z0: number, z1: number): ColoredSolid {
    const length = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    const nx = (-(y1 - y0) / length) * (width / 2);
    const ny = ((x1 - x0) / length) * (width / 2);
    return {
        solid: prism("z", z0, z1, [
            [x0 - nx, y0 - ny],
            [x1 - nx, y1 - ny],
            [x1 + nx, y1 + ny],
            [x0 + nx, y0 + ny],
        ]),
        color: "tick",
    };
}

/** A small check mark about 3 cm wide, centred on the origin, readable from the front (+z). */
export const TICK: ColoredSolid[] = [
    stroke(-1.4, 0.1, -0.4, -0.9, 0.7, -0.15, 0.15),
    stroke(-0.4, -0.9, 1.5, 1.3, 0.7, -0.15, 0.15),
];

export function point(x: number, y: number, z: number): Vec3Like {
    return { x: x, y: y, z: z };
}

export function box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): BoxSolid {
    return { kind: "box", center: point(cx, cy, cz), size: point(sx, sy, sz) };
}

export function prism(
    axis: "x" | "y" | "z",
    from: number,
    to: number,
    profile: number[][],
    endProfile?: number[][]
): PrismSolid {
    return { kind: "prism", axis: axis, from: from, to: to, profile: profile, endProfile: endProfile };
}

/** `profile` scaled about the point (u, v); every edge stays parallel to its source. */
export function taper(profile: number[][], scale: number, u: number, v: number): number[][] {
    return profile.map((p) => [u + (p[0] - u) * scale, v + (p[1] - v) * scale]);
}

/** Planar face of a convex solid; vertices run counter-clockwise seen from outside. */
export interface Face {
    /** Unit outward normal. */
    normal: Vec3Like;
    vertices: Vec3Like[];
}

/** Outward faces of a solid, shared by mesh building and visibility tests. */
export function solidFaces(solid: Solid): Face[] {
    const lower: Vec3Like[] = [];
    const upper: Vec3Like[] = [];
    if (solid.kind === "box") {
        const c = solid.center;
        const hx = solid.size.x / 2;
        const hy = solid.size.y / 2;
        const hz = solid.size.z / 2;
        const corners = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
        for (let i = 0; i < corners.length; i++) {
            lower.push(point(c.x + corners[i][0], c.y + corners[i][1], c.z - hz));
            upper.push(point(c.x + corners[i][0], c.y + corners[i][1], c.z + hz));
        }
    } else {
        const end = solid.endProfile || solid.profile;
        for (let i = 0; i < solid.profile.length; i++) {
            lower.push(prismPoint(solid.axis, solid.from, solid.profile[i]));
            upper.push(prismPoint(solid.axis, solid.to, end[i]));
        }
    }
    const polygons: Vec3Like[][] = [lower, upper];
    for (let i = 0; i < lower.length; i++) {
        const j = (i + 1) % lower.length;
        polygons.push([lower[i], lower[j], upper[j], upper[i]]);
    }
    const middle = average(lower.concat(upper));
    return polygons.map((vertices) => orientedFace(vertices, middle));
}

function prismPoint(axis: "x" | "y" | "z", along: number, p: number[]): Vec3Like {
    if (axis === "x") {
        return point(along, p[1], p[0]);
    }
    return axis === "y" ? point(p[0], along, p[1]) : point(p[0], p[1], along);
}

function average(points: Vec3Like[]): Vec3Like {
    const sum = point(0, 0, 0);
    for (let i = 0; i < points.length; i++) {
        sum.x += points[i].x;
        sum.y += points[i].y;
        sum.z += points[i].z;
    }
    return point(sum.x / points.length, sum.y / points.length, sum.z / points.length);
}

function orientedFace(vertices: Vec3Like[], solidMiddle: Vec3Like): Face {
    // Newell's method gives a normal that follows the vertex winding.
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i];
        const b = vertices[(i + 1) % vertices.length];
        nx += (a.y - b.y) * (a.z + b.z);
        ny += (a.z - b.z) * (a.x + b.x);
        nz += (a.x - b.x) * (a.y + b.y);
    }
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    const faceMiddle = average(vertices);
    const outward =
        nx * (faceMiddle.x - solidMiddle.x) +
        ny * (faceMiddle.y - solidMiddle.y) +
        nz * (faceMiddle.z - solidMiddle.z);
    const sign = outward < 0 ? -1 : 1;
    return {
        normal: point((sign * nx) / length, (sign * ny) / length, (sign * nz) / length),
        vertices: sign < 0 ? vertices.slice().reverse() : vertices.slice(),
    };
}

// ---------------------------------------------------------------- Board ----

export const TABLETOP_NAME = "VirtualTabletopStandIn";
/** A wooden slab with a thin meadow on top; the top surface stays exactly at y = 0. */
export const TABLETOP: Piece = {
    id: TABLETOP_NAME,
    solids: [
        { solid: box(0, -0.51, 0, 50, 0.98, 35), color: "wood" },
        { solid: box(0, -0.01, 0, 50, 0.02, 35), color: "meadow" },
    ],
};

// -------------------------------------------------------------- Figures ----

/** Soldier solids relative to the feet; fits 1.8 x 4 x 1.4 (the shield stands 0.12 proud of the chest). */
export const SOLDIER_SIZE: Vec3Like = point(1.8, 4, 1.4);
export const SOLDIER_PARTS: ColoredSolid[] = [
    // Boots and legs.
    { solid: box(-0.42, 0.2, 0, 0.6, 0.4, 0.9), color: "boot" },
    { solid: box(0.42, 0.2, 0, 0.6, 0.4, 0.9), color: "boot" },
    { solid: box(-0.42, 0.9, 0, 0.6, 1.0, 0.9), color: "team" },
    { solid: box(0.42, 0.9, 0, 0.6, 1.0, 0.9), color: "team" },
    // Belt, tunic and steel shoulders.
    { solid: box(0, 1.55, 0, 1.8, 0.3, 1.4), color: "belt" },
    { solid: box(0, 2.3, 0, 1.8, 1.2, 1.4), color: "team" },
    { solid: box(0, 2.95, 0, 1.8, 0.1, 1.4), color: "steel" },
    // A small round shield on the chest, with a rim.
    { solid: prism("z", 0.7, 0.8, [[-0.5, 1.85], [0.5, 1.85], [0.6, 2.45], [0, 2.9], [-0.6, 2.45]]), color: "steel" },
    { solid: prism("z", 0.8, 0.82, [[-0.34, 1.98], [0.34, 1.98], [0.4, 2.4], [0, 2.7], [-0.4, 2.4]]), color: "team" },
    // Face and helmet.
    { solid: box(0, 3.3, 0, 1.0, 0.5, 1.0), color: "skin" },
    { solid: box(0, 3.75, 0, 1.0, 0.4, 1.0), color: "steel" },
];

/** A commander is 1.3 times a soldier, standing on a small round platform. */
const COMMANDER_SCALE = 1.3;
/** Height of the round platform under each commander. */
const PLATFORM = 1.0;

/** A solid scaled about the origin, then lifted by `dy` (boxes and z-axis prisms only). */
function scaledLifted(c: ColoredSolid, k: number, dy: number): ColoredSolid {
    const solid = c.solid;
    if (solid.kind === "box") {
        return { solid: box(solid.center.x * k, solid.center.y * k + dy, solid.center.z * k, solid.size.x * k, solid.size.y * k, solid.size.z * k), color: c.color };
    }
    const map = (profile: number[][]) => profile.map((p) => [p[0] * k, p[1] * k + dy]);
    return { solid: prism("z", solid.from * k, solid.to * k, map(solid.profile), solid.endProfile ? map(solid.endProfile) : undefined), color: c.color };
}

/** Where a soldier's neck is (top of the steel shoulders), in the soldier's own units. */
const SOLDIER_NECK = 3.05;
/** Commander height above the table at the neck. */
const NECK_Y = PLATFORM + SOLDIER_NECK * COMMANDER_SCALE;

/** A round platform: an eight-sided stand with a pale rim. */
function platform(): ColoredSolid[] {
    const ring = (r: number) => {
        const pts: number[][] = [];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
            pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        return pts;
    };
    return [
        { solid: prism("y", 0, PLATFORM - 0.15, ring(2.1)), color: "stone" },
        { solid: prism("y", PLATFORM - 0.15, PLATFORM, ring(1.85)), color: "trim" },
    ];
}

/** General solids relative to the table, platform included; fits 3.6 x 9 x 2.5. */
export const GENERAL_SIZE: Vec3Like = point(3.6, 9, 2.5);
/**
 * Everything but the head: platform, soldier-style boots, legs, belt, tunic, steel shoulders and chest shield
 * (the soldier's parts, 1.3 times larger), a deeper-shade cape down the back and the raised sword arm.
 */
export const GENERAL_BODY_PARTS: ColoredSolid[] = [].concat(
    platform(),
    // The soldier's body below the face (face and helmet are the head).
    SOLDIER_PARTS.slice(0, 9).map((c) => scaledLifted(c, COMMANDER_SCALE, PLATFORM)),
    [
        // A cape hanging from the shoulders down the back.
        { solid: prism("z", -1.3, -0.95, [[-1.3, PLATFORM + 1.0], [1.3, PLATFORM + 1.0], [1.05, NECK_Y], [-1.05, NECK_Y]]), color: "teamDark" },
        // Raised sword arm on the commander's right: upper arm, fist, guard and a long blade.
        { solid: box(1.4, NECK_Y - 0.5, 0, 0.5, 1.2, 0.6), color: "team" },
        { solid: box(1.5, NECK_Y + 0.5, 0.1, 0.55, 0.9, 0.55), color: "team" },
        { solid: box(1.55, NECK_Y + 1.05, 0.1, 0.5, 0.4, 0.5), color: "skin" },
        { solid: box(1.55, NECK_Y + 1.35, 0.1, 1.3, 0.22, 0.3), color: "belt" },
        { solid: box(1.55, NECK_Y + 2.35, 0.1, 0.3, 2.5, 0.12), color: "steel" },
        { solid: prism("z", 0.04, 0.16, [[1.4, NECK_Y + 3.6], [1.7, NECK_Y + 3.6], [1.55, NECK_Y + 4.0]]), color: "steel" },
    ]
);
/** Where the head turns, relative to the general's feet. */
export const GENERAL_HEAD_PIVOT: Vec3Like = point(0, NECK_Y, 0);
/** Face, steel helmet and a crest plume, relative to the pivot. */
export const GENERAL_HEAD_PARTS: ColoredSolid[] = [
    { solid: box(0, 0.33, 0, 1.3, 0.65, 1.3), color: "skin" },
    { solid: box(0, 0.92, 0, 1.3, 0.52, 1.3), color: "steel" },
    // The plume runs front to back over the helmet, tall and in the general's colour.
    { solid: prism("x", -0.2, 0.2, [[-0.8, 1.15], [0.8, 1.15], [0.55, 1.95], [-0.55, 1.75]]), color: "team" },
];

export const GENERALS: GeneralSlot[] = [
    { id: "rao", position: point(-22, 0, -9) },
    { id: "meera", position: point(22, 0, -9) },
];

/** White soldiers in FALL ORDER: sides alternate, rear row (nearest the user) first. */
export const ARMY_SLOTS: ArmySlot[] = [
    { id: "soldierL1", position: point(-15, 0, 8) },
    { id: "soldierR1", position: point(15, 0, 8) },
    { id: "soldierL2", position: point(-18.2, 0, 8) },
    { id: "soldierR2", position: point(18.2, 0, 8) },
    { id: "soldierL3", position: point(-15, 0, 4.25) },
    { id: "soldierR3", position: point(15, 0, 4.25) },
    { id: "soldierL4", position: point(-18.2, 0, 4.25) },
    { id: "soldierR4", position: point(18.2, 0, 4.25) },
    { id: "soldierL5", position: point(-15, 0, 0.5) },
    { id: "soldierR5", position: point(15, 0, 0.5) },
    { id: "soldierL6", position: point(-18.2, 0, 0.5) },
    { id: "soldierR6", position: point(18.2, 0, 0.5) },
];

/** Red soldiers that appear only after a bad order; each round moves them to its own spots. */
export const AMBUSH_SLOTS: ArmySlot[] = [
    { id: "ambush1", position: point(-17.5, 0, -7.5) },
    { id: "ambush2", position: point(-13.5, 0, -7.5) },
    { id: "ambush3", position: point(16.5, 0, -7.5) },
];

// ------------------------------------------------------------------- UI ----

/** Root positions of the upright UI surfaces that stay fixed over the table. */
export const UI_SLOTS = {
    /** The investigation stack, top to bottom with clear gaps: status line, order prompt, banners. */
    status: point(0, 28.3, -26),
    narration: point(0, 24.1, -26),
    raoOrder: point(-14, 17.2, -26),
    meeraOrder: point(14, 17.2, -26),
    /** "Evidence found", low in front of the far edge, clear of every clue. */
    toast: point(0, 7.9, -17.5),
};

/**
 * A claim or reaction is a speech bubble over the speaking general, with a tail pointing down at
 * the figure and its Next button just under the bubble, on the side toward the middle (the tail
 * is on the other side). The bubble is 24 cm wide and stays inside the +-16 degree view at 90 cm.
 * It is high enough that the button clears the top of the tent, pine and boulder (about 14.4 cm)
 * seen from the start and from 30 cm to either side, and far above every clue (all under 6 cm).
 */
export const BUBBLE = {
    widthCm: 24,
    heightCm: 10.4,
    /** Distance the tail reaches below the bubble's lower edge. */
    tailCm: 8.4,
    slots: {
        rao: { bubble: point(-12.6, 24.2, -10), next: point(-6.6, 16, -10), tailX: -9.4 },
        meera: { bubble: point(12.6, 24.2, -10), next: point(6.6, 16, -10), tailX: 9.4 },
    },
};

/** Size of the soldier / evidence / score status line. */
export const STATUS_FOLLOW = {
    widthCm: 34,
    heightCm: 2.6,
};

/**
 * Surfaces shown in front of the user's current view. Offsets are cm in the
 * plane facing the user: x right, y up, origin at the centre of the group.
 */
export const VIEW_SLOTS = {
    start: point(0, 2.8, 0),
    begin: point(0, -7.6, 0),
    result: point(0, 2.8, 0),
    resultNext: point(0, -3.4, 0),
    question: point(0, 4.8, 0),
    accuseRao: point(-14, -2.8, 0),
    accuseMeera: point(14, -2.8, 0),
    end: point(0, 4.7, 0),
    playAgain: point(0, -7.0, 0),
    endNext: point(0, -8.4, 0),
};

/** Half width and half height (cm) of each view group. */
export const VIEW_EXTENTS = {
    start: point(22, 9.8, 0),
    result: point(25, 5.6, 0),
    accusation: point(25, 7.1, 0),
    end: point(22, 11.2, 0),
};

/** Highest points of the generals; view groups stay above them. */
export const BOARD_SKYLINE: Vec3Like[] = [
    point(-23.5, 9.4, -10.5),
    point(23.5, 9.4, -10.5),
    point(-20.5, 9.4, -7.5),
    point(20.5, 9.4, -7.5),
];

/** The tall round pieces (tent, pine, rock); only while a round's set is on the board. */
export const ROUND_SKYLINE: Vec3Like[] = [
    point(-4.6, 14.4, 15.6),
    point(0, 14.4, 15.6),
    point(4.6, 14.4, 15.6),
    point(0, 14, 16.5),
    point(0, 14, 12.5),
];

/** Placement and following of the view surfaces. */
export const VIEW_FOLLOW = {
    distanceCm: 100,
    /** Clear space left between the board's skyline and the bottom of a group. */
    boardGapDeg: 1,
    /** A group is placed no higher than this fraction of the half view, so all of it shows and the status line keeps the top edge. */
    topFraction: 0.88,
    /** Following starts after this much head turn away from the group... */
    turnDeg: 15,
    /** ...and stops this close to centred and facing the user. */
    arriveDeg: 0.2,
    /** After the head comes back down, a group this much higher than needed follows it. */
    settleDeg: 5,
    /** Exponential approach rate per second while following. */
    rate: 5,
    /** A ray this close to a group counts as aiming at it. */
    aimMarginCm: 2,
    /** Above every board visual, so the table never hides a view surface. */
    renderOrder: 100,
};

// ------------------------------------------------------------ Viewpoints ----

export const EYES = {
    start: point(0, 20, 80),
    revealRight: point(30, 20, 80),
    revealLeft: point(-30, 20, 80),
};

/**
 * DEV TOOL (see WarTableAutoplay): set game to "A".."E" or "V" (four fixed stories, self-checking) to autoplay in the preview.
 * "" (the default) is off. Must be "" in anything submitted or shipped.
 */
export const AUTOPLAY = { game: "" };

/**
 * DEBUG ONLY (LEAF tests and autoplay set it while they run): the parts of the story to fix for every
 * game begun afterwards, for example { traitor: "rao", truths: ["B", "B", "B"] }. null (ship this)
 * draws everything at random.
 */
export const DEBUG_STORY: { force: Partial<Story> | null } = { force: null };

/** Every text panel, banner and button is drawn at this fraction of its authored size. */
export const UI_SCALE = 0.75;

/** One-time placement from the settled camera pose, and UI turning limits. */
export const PLACEMENT = {
    distanceCm: 80,
    dropCm: 20,
    stableFrames: 10,
    positionToleranceCm: 0.5,
    headingToleranceDeg: 1,
    uiYawClampDeg: 80,
    /** Smoothing rate per second of the surfaces that turn toward the user. */
    uiYawRate: 6,
};

// ------------------------------------------------------------- Army routes ----

/** Height of the water's surface; wading soldiers sink to WADE_Y, below the tabletop. */
export const WADE_Y = -1.0;
export const RIVER_HALF_WIDTH = 9.5;
/** Height of the hill top (see WarTableRoundSets). */
export const HILL_HEIGHT = 1.1;

/** The bridge's line and deck height, and how far from the middle its ends are (see WarTableRoundSets). */
const BRIDGE_Z = -11;
const BRIDGE_DECK_Y = 3.65;
const BRIDGE_END_X = 13.8;

/**
 * The walk of the soldier standing at `home`, as points from home to the
 * destination. Rows are told apart by depth, columns by distance from the middle.
 * "bridge" is the crossing of a sound bridge; a collapsing one is walked by the army controller.
 */
export function planPath(plan: MovePlan, home: Vec3Like): Vec3Like[] {
    const side = home.x < 0 ? -1 : 1;
    const outer = Math.abs(home.x) > 16 ? 1 : 0;
    const row = home.z > 6 ? 0 : home.z > 2 ? 1 : 2;
    switch (plan) {
        case "tent": {
            // Up to the front corners of the tent, where the red soldier's friends wait.
            const z = [10.6, 7.4, 4.2][row];
            return [home, point(side * (outer ? 12.6 : 9.6), 0, z)];
        }
        case "hill": {
            // Across the foot of the slope and up onto the hill, toward the rock.
            const z = [10.2, 7.0, 3.8][row];
            return [home, point(side * 12.2, 0, z), point(side * (outer ? 9.4 : 7.2), HILL_HEIGHT, z)];
        }
        case "valley":
            // Straight along the valley floor toward the far edge.
            return [home, point(home.x, 0, home.z - 13)];
        case "river": {
            // Straight across the water to the far bank, a lane apart from whoever crosses the other way.
            const z = home.z + side * 0.9;
            const bank = RIVER_HALF_WIDTH + 0.8;
            return [
                home,
                point(side * bank, 0, z),
                point(side * RIVER_HALF_WIDTH, WADE_Y, z),
                point(0, WADE_Y, z),
                point(-side * RIVER_HALF_WIDTH, WADE_Y, z),
                point(-side * bank, 0, z),
                point(-home.x, 0, z),
            ];
        }
        case "bridge": {
            // Up one end, over the deck (a lane apart from whoever crosses the other way) and down to the far side.
            const z = BRIDGE_Z + side * 0.4;
            return [
                home,
                point(side * BRIDGE_END_X, 0, z),
                point(side * (BRIDGE_END_X - 1.2), BRIDGE_DECK_Y, z),
                point(-side * (BRIDGE_END_X - 1.2), BRIDGE_DECK_Y, z),
                point(-side * BRIDGE_END_X, 0, z),
                point(-home.x, 0, home.z),
            ];
        }
        default:
            return [home];
    }
}
