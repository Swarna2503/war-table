/**
 * WarTableDetail
 * Owns: pure decoration geometry that makes the board a miniature - table edge wood, grass tufts,
 *   small stones, dirt paths, tent poles, ropes and fabric seams, pine branch skirts, bridge
 *   planks and rope rails, fire logs, soft ground shadows, flags, and the shapes of the animated
 *   pieces (flame tongues, flags, ripples). Everything is WarTableRoot-local cm and made of
 *   the same convex solids as the rest.
 * Inputs: none.
 * Must not: touch the scene or any Lens API, or add anything the clues' hiding depends on. It is
 *   not used by WarTableVisibility: every piece is flat (under 0.1 cm), lies on the surface of a
 *   piece that hides a clue, or is kept out of the corridors between the start zone / the two
 *   reveal eyes and the clues (see the avoid lists). The tent, bridge, pine, boulder and every clue
 *   figure keep their size, shape and place. tools/check-detail-visibility proves it numerically.
 */
import { ColoredSolid, ColorKey, HILL_HEIGHT, Piece, point, prism, RIVER_HALF_WIDTH, Solid } from "./WarTableLayout";
import type { Vec3Like } from "./WarTableContracts";
import { HILL_TOP, LEFT_SPAN, RIGHT_SPAN } from "./WarTableRoundSets";

function blk(color: ColorKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): ColoredSolid {
    return {
        solid: { kind: "box", center: point((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), size: point(x1 - x0, y1 - y0, z1 - z0) },
        color: color,
    };
}

function slab(color: ColorKey, z0: number, z1: number, profile: number[][]): ColoredSolid {
    return { solid: prism("z", z0, z1, profile), color: color };
}

/** Flat or low convex footprint, [x, z] points, from y0 to y1. */
function footprint(color: ColorKey, y0: number, y1: number, outline: number[][]): ColoredSolid {
    return { solid: prism("y", y0, y1, outline), color: color };
}

function octagon(cx: number, cz: number, rx: number, rz: number): number[][] {
    const k = 0.414;
    return [
        [cx - rx * k, cz - rz], [cx + rx * k, cz - rz], [cx + rx, cz - rz * k], [cx + rx, cz + rz * k],
        [cx + rx * k, cz + rz], [cx - rx * k, cz + rz], [cx - rx, cz + rz * k], [cx - rx, cz - rz * k],
    ];
}

/** Small deterministic random numbers, so every game looks the same. */
function random(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Axis-aligned area [x0, x1, z0, z1] where nothing may stand. */
type Area = number[];

function inside(areas: Area[], x: number, z: number, margin: number): boolean {
    for (let i = 0; i < areas.length; i++) {
        const a = areas[i];
        if (x > a[0] - margin && x < a[1] + margin && z > a[2] - margin && z < a[3] + margin) {
            return true;
        }
    }
    return false;
}

// ------------------------------------------------------------ Table edge ----

const HALF_X = 25;
const HALF_Z = 17.5;

/** A run of planks along one edge: alternating wood tones with dark seams and a few knots. */
function plankRun(
    along: "x" | "z",
    fixed: number,
    inwardSign: number,
    y0: number,
    y1: number,
    thick: number,
    length: number,
    seed: number
): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    const rnd = random(seed);
    let at = -length / 2;
    let index = 0;
    while (at < length / 2 - 0.2) {
        const span = Math.min(2.6 + rnd() * 2.2, length / 2 - at);
        const color: ColorKey = index % 2 === 0 ? "wood" : "plank";
        const a = Math.min(fixed, fixed + inwardSign * thick);
        const b = Math.max(fixed, fixed + inwardSign * thick);
        if (along === "x") {
            solids.push(blk(color, at, at + span, y0, y1, a, b));
            solids.push(blk("woodDark", at + span - 0.05, at + span + 0.05, y0, y1 + 0.02, a - 0.01, b + 0.01));
            if (rnd() > 0.45) {
                const kx = at + span * (0.25 + 0.5 * rnd());
                const ky = y0 + (y1 - y0) * (0.3 + 0.4 * rnd());
                solids.push(blk("woodDark", kx - 0.18, kx + 0.18, ky - 0.1, ky + 0.1, a - 0.02, b + 0.02));
            }
        } else {
            solids.push(blk(color, a, b, y0, y1, at, at + span));
            solids.push(blk("woodDark", a - 0.01, b + 0.01, y0, y1 + 0.02, at + span - 0.05, at + span + 0.05));
            if (rnd() > 0.45) {
                const kz = at + span * (0.25 + 0.5 * rnd());
                const ky = y0 + (y1 - y0) * (0.3 + 0.4 * rnd());
                solids.push(blk("woodDark", a - 0.02, b + 0.02, ky - 0.1, ky + 0.1, kz - 0.18, kz + 0.18));
            }
        }
        at += span;
        index++;
    }
    return solids;
}

/**
 * The table's edge: a low raised wood rim along the top (inside the 50 x 35 footprint) and
 * planked sides, with seams and knots. Nothing here rises above 0.3 cm.
 */
export function tableEdge(): ColoredSolid[] {
    const rim = 0.85;
    const solids: ColoredSolid[] = [];
    solids.push.apply(solids, plankRun("x", HALF_Z, -1, 0, 0.3, rim, 2 * HALF_X, 11));
    solids.push.apply(solids, plankRun("x", -HALF_Z, 1, 0, 0.3, rim, 2 * HALF_X, 12));
    solids.push.apply(solids, plankRun("z", HALF_X, -1, 0, 0.3, rim, 2 * HALF_Z - 2 * rim, 13));
    solids.push.apply(solids, plankRun("z", -HALF_X, 1, 0, 0.3, rim, 2 * HALF_Z - 2 * rim, 14));
    solids.push.apply(solids, plankRun("x", HALF_Z, 1, -1, -0.02, 0.06, 2 * HALF_X, 21));
    solids.push.apply(solids, plankRun("x", -HALF_Z, -1, -1, -0.02, 0.06, 2 * HALF_X, 22));
    solids.push.apply(solids, plankRun("z", HALF_X, 1, -1, -0.02, 0.06, 2 * HALF_Z, 23));
    solids.push.apply(solids, plankRun("z", -HALF_X, -1, -1, -0.02, 0.06, 2 * HALF_Z, 24));
    return solids;
}

// --------------------------------------------------------------- Shadows ----

/** Soft ground shadow: a wide pale blob under a deeper core, shifted away from the light (to +x, -z). */
export function softShadow(cx: number, cz: number, rx: number, rz: number): ColoredSolid[] {
    const dx = rx * 0.22;
    const dz = -rz * 0.16;
    return [
        footprint("shadowSoft", 0.015, 0.025, octagon(cx + dx, cz + dz, rx * 1.35, rz * 1.35)),
        footprint("shadowDeep", 0.025, 0.035, octagon(cx + dx * 0.7, cz + dz * 0.7, rx * 0.85, rz * 0.85)),
    ];
}

/** Shadows of a soldier (centred on its feet) and of a general's stand. */
export const SOLDIER_SHADOW: ColoredSolid[] = softShadow(0, 0, 2.0, 1.5);
export const GENERAL_SHADOW: ColoredSolid[] = softShadow(0, 0, 2.6, 2.2);

// ----------------------------------------------------------------- Flags ----

/** Poles stand just outside each army's outer column; the cloth waves outward. */
export const FLAG_SLOTS: { general: "rao" | "meera"; x: number; z: number; side: number }[] = [
    { general: "rao", x: -21, z: -1.2, side: -1 },
    { general: "meera", x: 21, z: -1.2, side: 1 },
];
export const FLAG_POLE_HEIGHT = 9.6;
export const FLAG_SEGMENTS = 3;
export const FLAG_SEGMENT_WIDTH = 0.9;
export const FLAG_HEIGHT = 2.0;

/** The pole, relative to its foot. */
export const FLAG_POLE: ColoredSolid[] = [
    blk("pole", -0.15, 0.15, 0, FLAG_POLE_HEIGHT, -0.15, 0.15),
    blk("steel", -0.28, 0.28, FLAG_POLE_HEIGHT, FLAG_POLE_HEIGHT + 0.5, -0.28, 0.28),
    blk("woodDark", -0.35, 0.35, 0, 0.35, -0.35, 0.35),
];

/** One flag cloth segment, from its hinge at x = 0 to x = width, in the team colour with a trim edge. */
export function flagSegment(index: number): ColoredSolid[] {
    const w = FLAG_SEGMENT_WIDTH;
    return [
        blk("team", 0, w, 0, FLAG_HEIGHT, -0.04, 0.04),
        blk("trim", 0, w, FLAG_HEIGHT - 0.22, FLAG_HEIGHT, -0.05, 0.05),
        index % 2 === 0
            ? blk("trim", 0.2, w - 0.2, FLAG_HEIGHT * 0.45, FLAG_HEIGHT * 0.45 + 0.2, -0.05, 0.05)
            : blk("trim", 0.3, w - 0.1, FLAG_HEIGHT * 0.3, FLAG_HEIGHT * 0.3 + 0.14, -0.05, 0.05),
    ];
}

// --------------------------------------------------- Grass, stones, paths ----

/** Where tall decoration may not go in any round: army columns, generals, flag poles. */
const COMMON_AVOID: Area[] = [
    [-20, -13.5, -1.8, 10],
    [13.5, 20, -1.8, 10],
    [-24, -19.8, -11, -6.5],
    [19.8, 24, -11, -6.5],
    [-22.4, -19.6, -2.6, 0.2],
    [19.6, 22.4, -2.6, 0.2],
];

/** A tuft of two or three grass blades standing on y = base. */
function tuft(cx: number, cz: number, base: number, rnd: () => number): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    const blades = 2 + (rnd() > 0.5 ? 1 : 0);
    for (let i = 0; i < blades; i++) {
        const h = 0.4 + rnd() * 0.4;
        const lean = (rnd() - 0.5) * 0.5;
        const ox = (i - 1) * 0.16 + (rnd() - 0.5) * 0.08;
        const oz = (rnd() - 0.5) * 0.3;
        solids.push(
            slab(i % 2 === 0 ? "grassTop" : "grass", cz + oz - 0.04, cz + oz + 0.04, [
                [cx + ox - 0.11, base],
                [cx + ox + 0.11, base],
                [cx + ox + lean, base + h],
            ])
        );
    }
    return solids;
}

/** A small stone, a low six-sided lump. */
function stone(cx: number, cz: number, base: number, rnd: () => number): ColoredSolid {
    const r = 0.18 + rnd() * 0.22;
    const outline: number[][] = [];
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 + rnd() * 0.3;
        const k = 0.85 + rnd() * 0.25;
        outline.push([cx + Math.cos(angle) * r * k * 1.2, cz + Math.sin(angle) * r * k]);
    }
    return footprint(rnd() > 0.5 ? "stone" : "rock", base, base + 0.12 + rnd() * 0.16, outline);
}

/** Scatters grass tufts and stones in the box `bounds`, outside every avoid area. */
function scatter(seed: number, bounds: Area, avoid: Area[], tufts: number, stones: number, base: number): ColoredSolid[] {
    const rnd = random(seed);
    const solids: ColoredSolid[] = [];
    const place = (count: number, margin: number, make: (x: number, z: number) => void) => {
        let tries = 0;
        let placed = 0;
        while (placed < count && tries < count * 12) {
            tries++;
            const x = bounds[0] + rnd() * (bounds[1] - bounds[0]);
            const z = bounds[2] + rnd() * (bounds[3] - bounds[2]);
            if (inside(avoid, x, z, margin)) {
                continue;
            }
            make(x, z);
            placed++;
        }
    };
    place(tufts, 0.5, (x, z) => solids.push.apply(solids, tuft(x, z, base, rnd)));
    place(stones, 0.4, (x, z) => solids.push(stone(x, z, base, rnd)));
    return solids;
}

/** A dirt path: overlapping flat quads along a polyline, with a lighter worn centre. */
function dirtPath(points: number[][], width: number, base: number): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const length = Math.sqrt(dx * dx + dz * dz) || 1;
        const nx = (-dz / length) * (width / 2);
        const nz = (dx / length) * (width / 2);
        solids.push(
            footprint("dirt", base + 0.02, base + 0.05, [
                [a[0] - nx, a[1] - nz],
                [b[0] - nx, b[1] - nz],
                [b[0] + nx, b[1] + nz],
                [a[0] + nx, a[1] + nz],
            ])
        );
        const wx = nx * 0.45;
        const wz = nz * 0.45;
        solids.push(
            footprint("dirtLight", base + 0.05, base + 0.065, [
                [a[0] - wx, a[1] - wz],
                [b[0] - wx, b[1] - wz],
                [b[0] + wx, b[1] + wz],
                [a[0] + wx, a[1] + wz],
            ])
        );
    }
    return solids;
}

/** Pebbles along both edges of a path. */
function pathPebbles(points: number[][], width: number, seed: number, base: number): ColoredSolid[] {
    const rnd = random(seed);
    const solids: ColoredSolid[] = [];
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const length = Math.sqrt(dx * dx + dz * dz) || 1;
        const steps = Math.floor(length / 1.6);
        for (let s = 0; s < steps; s++) {
            const t = (s + rnd()) / steps;
            const side = rnd() > 0.5 ? 1 : -1;
            const off = (width / 2 + 0.1 + rnd() * 0.25) * side;
            solids.push(stone(a[0] + dx * t + (-dz / length) * off, a[1] + dz * t + (dx / length) * off, base + 0.02, rnd));
        }
    }
    return solids;
}

// ------------------------------------------------------------------- Tent ----

/**
 * Fabric seams, stripes, poles, ropes and pegs for the tent (12.5 <= z <= 16.5, 14 cm tall). Every
 * piece lies on the tent's own faces (0.05 to 0.08 cm proud) except the ridge pole's two short
 * ends, the front door poles, the two guy ropes and their pegs, which are under 1 cm thick, low,
 * and on the user's side of the tent.
 */
export function tentDetail(): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    const z0 = 12.5;
    const z1 = 16.5;

    // Roof panel seams along the ridge direction, on both slopes.
    const slopes: number[][][] = [
        [[-5.2, 10.2], [0, 14]],
        [[5.2, 10.2], [0, 14]],
    ];
    for (let s = 0; s < slopes.length; s++) {
        const a = slopes[s][0];
        const b = slopes[s][1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const length = Math.sqrt(dx * dx + dy * dy);
        const nx = (s === 0 ? -dy : dy) / length;
        const ny = (s === 0 ? dx : -dx) / length;
        const out = s === 0 ? 1 : -1;
        const ox = nx * out * 0.06;
        const oy = ny * out * 0.06;
        for (let k = 1; k <= 3; k++) {
            const t = k / 4;
            const px = a[0] + dx * t;
            const py = a[1] + dy * t;
            const hw = 0.13;
            solids.push(
                slab("tentStripe", z0 + 0.05, z1 - 0.05, [
                    [px - (dx / length) * hw + ox, py - (dy / length) * hw + oy],
                    [px + (dx / length) * hw + ox, py + (dy / length) * hw + oy],
                    [px + (dx / length) * hw, py + (dy / length) * hw],
                    [px - (dx / length) * hw, py - (dy / length) * hw],
                ])
            );
        }
    }

    // Fabric stripes on the front gable, either side of the door, and on both side walls.
    for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < 4; k++) {
            const x = side * (2.75 + k * 0.78);
            const top = 10.2 + (14 - 10.2) * (1 - Math.abs(x) / 5.2) - 0.5;
            if (Math.abs(x) > 5.0) {
                continue;
            }
            solids.push(slab("tentStripe", 16.5, 16.55, [[x - 0.13, 0.2], [x + 0.13, 0.2], [x + 0.13, Math.min(top, 9.6)], [x - 0.13, Math.min(top, 9.6)]]));
        }
        for (let k = 0; k < 4; k++) {
            const zz = 13.1 + k * 1.0;
            const wallX = (y: number) => 5.6 - (0.4 * y) / 10.2;
            solids.push(
                slab("tentStripe", zz, zz + 0.3, [
                    [side * wallX(0.3), 0.3],
                    [side * (wallX(0.3) + 0.05), 0.3],
                    [side * (wallX(9.6) + 0.05), 9.6],
                    [side * wallX(9.6), 9.6],
                ])
            );
        }
    }

    // Ridge pole, a little longer than the tent at both ends, below the apex, with ball finials.
    solids.push(blk("pole", -0.14, 0.14, 13.35, 13.65, 12.1, 17.1));
    solids.push(blk("steel", -0.26, 0.26, 13.28, 13.72, 17.1, 17.4));
    solids.push(blk("steel", -0.26, 0.26, 13.28, 13.72, 11.8, 12.1));

    // Front door poles, either side of the opening, standing in front of the gable.
    for (let side = -1; side <= 1; side += 2) {
        solids.push(blk("pole", side * 2.6 - 0.12, side * 2.6 + 0.12, 0, 7.6, 16.72, 16.96));
    }

    // Guy ropes from the side walls, low down (under 5 cm), to pegs beside the tent. They stay under every
    // sight line to the camp behind the tent, which passes 6 cm or more above the ground at the front.
    for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < 2; k++) {
            const zWall = 13.4 + k * 2.2;
            const wx = 5.6 - (0.4 * 4.2) / 10.2;
            const px = 7.3;
            solids.push(
                slab("rope", zWall - 0.05, zWall + 0.05, [
                    [side * wx, 4.2],
                    [side * px, 0.22],
                    [side * (px + 0.11), 0.22],
                    [side * (wx + 0.11), 4.2],
                ])
            );
            solids.push(blk("woodDark", Math.min(side * (px - 0.17), side * (px + 0.17)), Math.max(side * (px - 0.17), side * (px + 0.17)), 0, 0.5, zWall - 0.17, zWall + 0.17));
        }
    }
    return solids;
}

// ------------------------------------------------------------------ Fire ----

/** The camp fire's own box (see round 1's clue part): centre, and half-extent in x and z. */
export const FIRE_X = -1.95;
export const FIRE_Z = -13;

/** Extra logs inside the fire's own 2.6 x 2 cm footprint; they belong to the fire itself. */
export function fireLogs(): ColoredSolid[] {
    const cx = FIRE_X;
    const cz = FIRE_Z;
    return [
        blk("woodDark", cx - 1.15, cx + 0.95, 0, 0.34, cz - 0.72, cz - 0.4),
        blk("wood", cx - 0.95, cx + 1.15, 0, 0.34, cz + 0.4, cz + 0.72),
        blk("woodDark", cx - 0.15, cx + 0.15, 0.4, 0.62, cz - 0.75, cz + 0.75),
        // Pale log ends.
        blk("freshWood", cx - 1.17, cx - 1.1, 0.03, 0.31, cz - 0.7, cz - 0.42),
        blk("freshWood", cx + 1.1, cx + 1.17, 0.03, 0.31, cz + 0.42, cz + 0.7),
    ];
}

/** A stone ring on the ground around the fire, and scorched ground under it. */
export function fireGround(): ColoredSolid[] {
    const cx = FIRE_X;
    const cz = FIRE_Z;
    const solids: ColoredSolid[] = [];
    // A broken ring of stones on the ground around the fire; low, and clear of the red soldier on its right.
    const rnd = random(77);
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        if (i % 4 === 3 || Math.cos(angle) > 0.5) {
            continue;
        }
        solids.push(stone(cx + Math.cos(angle) * 1.95, cz + Math.sin(angle) * 1.6, 0.02, rnd));
    }
    solids.push(footprint("woodDark", 0.01, 0.03, octagon(cx - 0.1, cz, 1.9, 1.5)));
    return solids;
}

/**
 * The tongues that flicker, relative to (FIRE_X, 0.4, FIRE_Z); each is scaled in y about its foot.
 * They stand just in front of the fire's own flames and never reach past its 2.8 cm height box.
 */
export const FLAME_TONGUES: { solids: ColoredSolid[]; phase: number; speed: number }[] = [
    { solids: [slab("flameCore", 0.84, 0.92, [[-0.4, 0], [0.45, 0], [0.02, 1.95]])], phase: 0, speed: 9 },
    { solids: [slab("flame", 0.82, 0.9, [[-0.9, 0], [-0.35, 0], [-0.7, 1.3]])], phase: 2.1, speed: 11 },
    { solids: [slab("flame", 0.82, 0.9, [[0.4, 0], [0.95, 0], [0.8, 1.4]])], phase: 4.2, speed: 8 },
];

export const FIRE_FOOT: Vec3Like = point(FIRE_X, 0.4, FIRE_Z);

/**
 * Soft light on the ground around the fire: three rings [radius, alpha], warm orange. Small enough
 * that none of it can be seen from the start zone: whether a fire burns is something to look for.
 * (There is no smoke for the same reason: anything above about 3 cm here shows over the tent.)
 */
export const FIRE_GLOW_RINGS: { radius: number; alpha: number }[] = [
    { radius: 1.3, alpha: 0.38 },
    { radius: 1.7, alpha: 0.24 },
    { radius: 2.1, alpha: 0.14 },
];
export const FIRE_GLOW_RGB = [1.0, 0.55, 0.16];
export function glowRing(radius: number, height: number): Solid {
    return prism("y", height, height + 0.01, octagon(FIRE_X, FIRE_Z, radius, radius * 0.92));
}

// ---------------------------------------------------------------- Ripples ----

/** Moving ripple streaks on the river; they slide along z and fade at the ends, never nearer the clues than z = -6.5. */
export const RIPPLES: { x: number; z0: number; length: number; speed: number; width: number }[] = [
    { x: -7.4, z0: -6.5, length: 1.7, speed: 0.55, width: 0.5 },
    { x: -4.6, z0: -3.0, length: 1.2, speed: 0.4, width: 0.4 },
    { x: -1.4, z0: -5.0, length: 1.5, speed: 0.62, width: 0.45 },
    { x: 2.9, z0: -2.0, length: 1.8, speed: 0.5, width: 0.5 },
    { x: 5.6, z0: -6.0, length: 1.3, speed: 0.45, width: 0.42 },
    { x: 7.7, z0: -1.0, length: 1.6, speed: 0.58, width: 0.48 },
    { x: -6.0, z0: 5.0, length: 1.4, speed: 0.5, width: 0.4 },
    { x: 0.2, z0: 7.0, length: 1.9, speed: 0.42, width: 0.5 },
];
export const RIPPLE_RANGE = [-6.5, 16];

// ------------------------------------------------------------ Round 2 ----

/** Wet bank edges and sloping banks along both sides of the river, clear of the bridge ends. */
function bankDetail(): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    const rnd = random(303);
    for (let side = -1; side <= 1; side += 2) {
        // A low wedge that slopes from the bank down to the water.
        for (const z of [[-16.4, -13.2], [-8.8, 16.4]]) {
            solids.push(
                slab("dirt", z[0], z[1], [
                    [side * RIVER_HALF_WIDTH, 0.0],
                    [side * (RIVER_HALF_WIDTH + 1.5), 0.0],
                    [side * (RIVER_HALF_WIDTH + 0.15), 0.16],
                ])
            );
        }
        for (let z = -16; z < 16.4; z += 1.1 + rnd() * 0.9) {
            if (z > -13.2 && z < -8.8) {
                continue;
            }
            const w = 0.25 + rnd() * 0.35;
            const x0 = side * (RIVER_HALF_WIDTH - 0.3 - rnd() * 0.6);
            solids.push(blk("foam", Math.min(x0, x0 - side * w), Math.max(x0, x0 - side * w), 0.12, 0.15, z, z + 0.3 + rnd() * 0.4));
        }
    }
    return solids;
}

/** Posts and two rope lines along both long edges of a deck run, from x0 to x1 (x0 < x1). */
function rails(x0: number, x1: number): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    const edges = [-12.25, -9.75];
    for (let e = 0; e < edges.length; e++) {
        const z = edges[e];
        let first = x0 + 0.3;
        const count = Math.max(2, Math.round((x1 - x0 - 0.6) / 1.8) + 1);
        const step = (x1 - x0 - 0.6) / (count - 1);
        for (let i = 0; i < count; i++) {
            const x = first + i * step;
            solids.push(blk("pole", x - 0.11, x + 0.11, 3.95, 4.95, z - 0.11, z + 0.11));
            solids.push(blk("woodDark", x - 0.14, x + 0.14, 4.95, 5.03, z - 0.14, z + 0.14));
        }
        solids.push(blk("rope", x0 + 0.2, x1 - 0.2, 4.62, 4.72, z - 0.05, z + 0.05));
        solids.push(blk("rope", x0 + 0.2, x1 - 0.2, 4.3, 4.38, z - 0.05, z + 0.05));
    }
    return solids;
}

/** Thin plank lines across the deck, every 0.9 cm, lying 0.03 cm proud of the deck top. */
function plankLines(x0: number, x1: number): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    for (let x = x0 + 0.9; x < x1 - 0.4; x += 0.9) {
        solids.push(blk("woodDark", x - 0.03, x + 0.03, 3.6, 3.63, -12.1, -9.9));
    }
    return solids;
}

/** Small stones heaped at the boulder's foot, outside its footprint and low. */
function boulderFoot(): ColoredSolid[] {
    const rnd = random(515);
    const solids: ColoredSolid[] = [];
    for (let i = 0; i < 10; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (6.8 + rnd() * 1.4);
        const z = 13.2 + rnd() * 3.4;
        solids.push(stone(x, z, HILL_TOP, rnd));
    }
    return solids;
}

// ----------------------------------------------- Dressing the clue figures ----

/**
 * Thin plates that dress a clue soldier built by `figure()` in WarTableRoundSets (boots, belt,
 * steel shoulders and helmet, a face), each lying 0.02 cm proud of the figure's own boxes. The
 * figure's size, shape and place do not change. `top` colours the helmet; `cloth` the tunic trim.
 */
export function dressFigure(cx: number, base: number, cz: number, legs: number, helmet: ColorKey): ColoredSolid[] {
    const hip = base + legs;
    const legDepth = legs < 1.4 ? 1.3 : 0.9;
    const e = 0.02;
    const ld = legDepth / 2 + e;
    return [
        // Boots: the lower part of each leg.
        blk("boot", cx - 0.72 - e, cx - 0.12 + e, base, base + Math.min(0.3, legs * 0.45), cz - ld, cz + ld),
        blk("boot", cx + 0.12 - e, cx + 0.72 + e, base, base + Math.min(0.3, legs * 0.45), cz - ld, cz + ld),
        // Belt around the lower torso, steel shoulders around the upper.
        blk("belt", cx - 0.9 - e, cx + 0.9 + e, hip, hip + 0.3, cz - 0.7 - e, cz + 0.7 + e),
        blk("steel", cx - 0.9 - e, cx + 0.9 + e, hip + 1.5, hip + 1.7, cz - 0.7 - e, cz + 0.7 + e),
        // Face on the front of the head, helmet over the top.
        blk("skin", cx - 0.32, cx + 0.32, hip + 1.9, hip + 2.35, cz + 0.5, cz + 0.5 + e),
        blk(helmet, cx - 0.5 - e, cx + 0.5 + e, hip + 2.35, hip + 2.6, cz - 0.5 - e, cz + 0.5 + e),
    ];
}

// ----------------------------------------------------- Per-round ground ----

export interface RoundDecor {
    /** Grass, stones, paths: static ground decoration, merged into one piece. */
    ground: ColoredSolid[];
    /** Shadows cast by the round's tall pieces. */
    shadows: ColoredSolid[];
    /** Pieces that may swing with the bridge or lie on a hiding piece. */
    pieces: Piece[];
    /** Pieces that dress what is hidden under one truth only. */
    variants?: { A?: Piece[]; B?: Piece[] };
}

/** Round 1: an open meadow with a path to the tent door and one to the camp. */
function round1(): RoundDecor {
    const avoid: Area[] = COMMON_AVOID.concat([
        [-9.2, 9.2, 11, 18],
        // The camp: red soldier, fire and the ground in front of them.
        [-5.6, 4.6, -16.5, -4],
    ]);
    const toDoor = [[3.6, 17.4], [2.0, 16.6], [0.9, 16.3]];
    const toCamp = [[-8.4, 15.4], [-9.4, 11], [-8.8, 6], [-7.4, 1], [-7.0, -3.8]];
    const ground = scatter(101, [-24, 24, -16.4, 17], avoid, 46, 24, 0).concat(
        dirtPath(toDoor, 1.5, 0),
        dirtPath(toCamp, 1.3, 0),
        pathPebbles(toDoor, 1.5, 5, 0),
        pathPebbles(toCamp, 1.3, 6, 0),
        fireGround()
    );
    const shadows = [
        footprint("shadowSoft", 0.015, 0.025, [[-4.6, 11.6], [9.4, 11.4], [9.4, 16.2], [-4.6, 17]]),
        footprint("shadowDeep", 0.025, 0.035, [[-2.4, 12.2], [8.0, 12.0], [8.0, 16.0], [-2.4, 16.6]]),
    ];
    return {
        ground: ground,
        shadows: shadows,
        pieces: [{ id: "r1_tentDetail", solids: tentDetail() }],
        variants: {
            A: [
                { id: "r1_dress_soldier", solids: dressFigure(1.7, 0, -13, 0.7, "steel") },
                { id: "r1_dress_fire", solids: fireLogs() },
            ],
        },
    };
}

/** Round 2: river banks with tracks leading to both ends of the bridge. */
function round2(): RoundDecor {
    const avoid: Area[] = COMMON_AVOID.concat([[-RIVER_HALF_WIDTH - 0.4, RIVER_HALF_WIDTH + 0.4, -17, 17.5]]);
    const leftTrack = [[-13.2, -11], [-16, -9.5], [-18, -5], [-19, -1.6]];
    const rightTrack = [[13.2, -11], [16, -9.5], [18, -5], [19, -1.6]];
    const ground = scatter(202, [-24, 24, -16.4, 17], avoid, 40, 26, 0).concat(
        dirtPath(leftTrack, 1.3, 0),
        dirtPath(rightTrack, 1.3, 0),
        pathPebbles(leftTrack, 1.3, 7, 0),
        pathPebbles(rightTrack, 1.3, 8, 0),
        bankDetail()
    );
    // The pine's shadow lies on the water to the right and back, a deeper blue.
    const shadows = [
        footprint("waterDeep", 0.125, 0.135, [[1.5, 6.5], [7.5, 6.0], [8.5, 11.5], [2.5, 12.5]]),
    ];
    return {
        ground: ground,
        shadows: shadows,
        pieces: [
            // Rails and planks ride on each span; the inner 1.5 cm at the gap stays bare so the broken ends show as before.
            { id: "r2_railsStatic", solids: rails(-12.9, -9.5).concat(rails(9.5, 12.9)) },
            { id: "r2_railsLeft", solids: rails(-9.5, -3.9).concat(plankLines(-9.5, -3.5)), swing: LEFT_SPAN },
            { id: "r2_railsRight", solids: rails(3.9, 9.5).concat(plankLines(3.5, 9.5)), swing: RIGHT_SPAN },
            { id: "r2_planksStatic", solids: plankLines(-13, -9.5).concat(plankLines(9.5, 13)) },
        ],
    };
}

/** Round 3: tufts on the hill's flanks and the meadow beyond the valley roads, pebbles on the path. */
function round3(): RoundDecor {
    const avoid: Area[] = COMMON_AVOID.concat([
        [-11.4, 11.4, -17, 15.4],
        [-19.9, -12.3, -14.3, 10.8],
        [12.3, 19.9, -14.3, 10.8],
        [-7.6, 7.6, 10.5, 17.5],
    ]);
    const ground = scatter(404, [-24, 24, -16.4, 17], avoid, 40, 22, 0);
    // The hill: nothing near the hiding figures (x -7.5..7.5 and 6 cm in front of them), or on the boulder's line.
    const hillAvoid: Area[] = [[-7.6, 7.6, -17, -3], [8.2, 10.2, -14, 13]];
    const left = scatter(405, [-10.6, -7.6, -14.5, 13], hillAvoid, 8, 5, HILL_HEIGHT);
    const right = scatter(406, [7.6, 10.6, -14.5, 13], hillAvoid, 6, 5, HILL_HEIGHT);
    const front = scatter(407, [-7.6, 7.6, -3, 9.5], hillAvoid, 12, 6, HILL_HEIGHT);
    const trail = [[9.2, -13], [9.2, 12.5]];
    const pebbles = pathPebbles(trail, 1.4, 9, HILL_HEIGHT);
    const shadows = [
        footprint("shadowSoft", HILL_HEIGHT + 0.01, HILL_HEIGHT + 0.02, [[-4.0, 12.6], [10.6, 12.4], [10.6, 15.0], [-4.0, 15.8]]),
        footprint("shadowDeep", HILL_HEIGHT + 0.02, HILL_HEIGHT + 0.03, [[-1.6, 13.0], [8.4, 12.8], [8.4, 14.6], [-1.6, 15.2]]),
    ];
    const heroDress = (id: string, cx: number, cz: number, helmet: ColorKey): Piece => ({ id: id, solids: dressFigure(cx, HILL_TOP, cz, 0.7, helmet) });
    return {
        ground: ground.concat(left, right, front, pebbles, boulderFoot()),
        shadows: shadows,
        pieces: [],
        variants: {
            // Hiders' x positions match hider(): -1.2, 1.15, 3.5 at z = -14; the traitor's man stands at -3.55 with longer legs.
            A: [
                heroDress("r3_dress_enemy1", -1.2, -14, "steel"),
                heroDress("r3_dress_enemy2", 1.15, -14, "steel"),
                heroDress("r3_dress_enemy3", 3.5, -14, "steel"),
                { id: "r3_dress_scout", solids: dressFigure(-3.55, HILL_TOP, -14, 1.15, "trim") },
            ],
            B: [{ id: "r3_dress_signal", solids: dressFigure(-3.55, HILL_TOP, -14, 1.15, "trim") }],
        },
    };
}

/** Index = round index. */
export const ROUND_DECOR: RoundDecor[] = [round1(), round2(), round3()];


// ------------------------------------------------------------ Backdrop ----

/** A pine: trunk and three tiers, base at (cx, base, cz). */
function backdropPine(cx: number, cz: number, base: number, h: number, r: number): ColoredSolid[] {
    return [
        blk("woodDark", cx - 0.25, cx + 0.25, base, base + h * 0.25, cz - 0.25, cz + 0.25),
        { solid: prism("y", base + h * 0.2, base + h * 0.55, octagon(cx, cz, r, r), octagon(cx, cz, r * 0.6, r * 0.6)), color: "grass" },
        { solid: prism("y", base + h * 0.5, base + h * 0.8, octagon(cx, cz, r * 0.8, r * 0.8), octagon(cx, cz, r * 0.4, r * 0.4)), color: "grassTop" },
        { solid: prism("y", base + h * 0.75, base + h, octagon(cx, cz, r * 0.55, r * 0.55), octagon(cx, cz, r * 0.08, r * 0.08)), color: "grass" },
    ];
}

/** A low round hill: a darker foot and a lighter crown. */
function backdropHill(cx: number, cz: number, rx: number, rz: number, h: number): ColoredSolid[] {
    return [
        { solid: prism("y", 0, h * 0.6, octagon(cx, cz, rx, rz), octagon(cx, cz, rx * 0.7, rz * 0.7)), color: "grass" },
        { solid: prism("y", h * 0.6, h, octagon(cx, cz, rx * 0.7, rz * 0.7), octagon(cx, cz, rx * 0.3, rz * 0.3)), color: "grassTop" },
    ];
}

/** A small tower with a red pyramid roof. */
function backdropTower(cx: number, cz: number, w: number, h: number): ColoredSolid[] {
    const r = w / 2;
    return [
        blk("stone", cx - r, cx + r, 0, h, cz - r, cz + r),
        blk("rock", cx - r - 0.12, cx + r + 0.12, h - 0.35, h, cz - r - 0.12, cz + r + 0.12),
        { solid: prism("y", h, h + 1.6, [[cx - r - 0.1, cz - r - 0.1], [cx + r + 0.1, cz - r - 0.1], [cx + r + 0.1, cz + r + 0.1], [cx - r - 0.1, cz + r + 0.1]], [[cx - 0.05, cz - 0.05], [cx + 0.05, cz - 0.05], [cx + 0.05, cz + 0.05], [cx - 0.05, cz + 0.05]]), color: "enemy" },
        blk("woodDark", cx - 0.2, cx + 0.2, 0.5, 1.3, cz + r, cz + r + 0.05),
    ];
}

/** A small enemy castle: four towers, walls with battlements, a gate and a keep with a red flag. */
function backdropCastle(cx: number, cz: number): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    const halfW = 6.5;
    const halfD = 3;
    const wallH = 2.6;
    // Four walls and their battlements.
    solids.push(blk("stone", cx - halfW, cx + halfW, 0, wallH, cz + halfD - 0.4, cz + halfD));
    solids.push(blk("stone", cx - halfW, cx + halfW, 0, wallH, cz - halfD, cz - halfD + 0.4));
    solids.push(blk("stone", cx - halfW, cx - halfW + 0.4, 0, wallH, cz - halfD, cz + halfD));
    solids.push(blk("stone", cx + halfW - 0.4, cx + halfW, 0, wallH, cz - halfD, cz + halfD));
    for (let i = 0; i < 12; i++) {
        const x = cx - halfW + 1.2 + i * ((2 * halfW - 2.4) / 11);
        solids.push(blk("rock", x - 0.25, x + 0.25, wallH, wallH + 0.5, cz + halfD - 0.4, cz + halfD));
    }
    // A gate in the front wall, facing the table.
    solids.push(blk("woodDark", cx - 0.9, cx + 0.9, 0, 1.8, cz + halfD - 0.02, cz + halfD + 0.06));
    solids.push(blk("rock", cx - 1.2, cx + 1.2, 1.8, 2.2, cz + halfD - 0.1, cz + halfD + 0.1));
    // Corner towers.
    solids.push.apply(solids, backdropTower(cx - halfW, cz + halfD, 1.8, 4.4));
    solids.push.apply(solids, backdropTower(cx + halfW, cz + halfD, 1.8, 4.4));
    solids.push.apply(solids, backdropTower(cx - halfW, cz - halfD, 1.8, 4.4));
    solids.push.apply(solids, backdropTower(cx + halfW, cz - halfD, 1.8, 4.4));
    // The keep and its flag.
    solids.push(blk("stone", cx - 1.7, cx + 1.7, 0, 5.2, cz - 1.2, cz + 1.2));
    solids.push(blk("rock", cx - 1.9, cx + 1.9, 4.8, 5.2, cz - 1.4, cz + 1.4));
    solids.push(blk("pole", cx - 0.07, cx + 0.07, 5.2, 7.4, cz - 0.07, cz + 0.07));
    solids.push(blk("enemy", cx + 0.07, cx + 1.5, 6.4, 7.3, cz - 0.04, cz + 0.04));
    return solids;
}

/**
 * Depth beyond the far edge only: meadow ground, low hills, a small enemy castle and a row of
 * trees. Everything lies behind the table's far edge (z < -17.5, nothing in front of it), so it
 * stands behind every clue seen from the start zone and from 30 cm to either side, and it stays
 * under 9.2 cm so the order banners (bottom edge 16) sit clear above it.
 */
export function backdrop(): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    solids.push(blk("meadow", -38, 38, -0.6, -0.02, -38, -17.6));
    solids.push(blk("grassTop", -38, 38, -0.6, -0.02, -38, -37.6));
    solids.push.apply(solids, backdropHill(-24, -30, 15, 6, 5.4));
    solids.push.apply(solids, backdropHill(-4, -34, 17, 5, 4.2));
    solids.push.apply(solids, backdropHill(27, -31, 14, 6, 6.0));
    solids.push.apply(solids, backdropHill(10, -35, 12, 4, 3.4));
    solids.push.apply(solids, backdropCastle(8, -26));
    // A row of trees behind the table's far edge, leaving the castle's front clear.
    const rnd = random(77);
    for (let i = 0; i < 15; i++) {
        const x = -34 + i * 4.9 + (rnd() - 0.5) * 1.2;
        if (x > 0.5 && x < 16.5) {
            continue;
        }
        const h = 4.2 + rnd() * 2.2;
        solids.push.apply(solids, backdropPine(x, -20.6 - rnd() * 1.2, 0, h, 1.3 + rnd() * 0.4));
    }
    return solids;
}

/** Fence posts, rails and bushes along the table's two side edges (outside every clue's sight line). */
export function sideProps(): ColoredSolid[] {
    const solids: ColoredSolid[] = [];
    for (let side = -1; side <= 1; side += 2) {
        const x = side * 24.6;
        for (let z = -14; z <= 9.01; z += 3) {
            solids.push(blk("wood", x - 0.17, x + 0.17, 0.3, 1.6, z - 0.17, z + 0.17));
            solids.push(blk("plank", x - 0.12, x + 0.12, 1.0, 1.15, z, z + 3));
            solids.push(blk("plank", x - 0.12, x + 0.12, 0.6, 0.75, z, z + 3));
        }
        // Bushes, clear of the generals and flag poles.
        const spots = [[-15.2, 1.0], [3.2, 1.2], [6.8, 0.9]]; 
        for (let i = 0; i < spots.length; i++) {
            const bx = side * 23.3;
            const bz = spots[i][0];
            const r = spots[i][1];
            solids.push({ solid: prism("y", 0, r * 1.1, octagon(bx, bz, r, r), octagon(bx, bz, r * 0.55, r * 0.55)), color: i % 2 === 0 ? "grass" : "grassTop" });
        }
    }
    return solids;
}
