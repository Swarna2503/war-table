/**
 * WarTableVisibility
 * Owns: pure geometry. How much of each clue part can be seen from an eye
 *   position, by testing eye-to-surface segments against convex solids. All
 *   positions are WarTableRoot-local cm.
 * Inputs: none (not a component).
 * Must not: touch the scene or any Lens API, or hold state between calls.
 */
import type { ClueVisibility, Vec3Like } from "./WarTableContracts";
import type { CluePart, Face, RoundSet, Solid } from "./WarTableLayout";
import { solidFaces } from "./WarTableLayout";

/** Each fan triangle is split into SUBDIVISIONS^2 equal sub-triangles. */
const SUBDIVISIONS = 4;
/** Samples are lifted off their face so they do not sit on a boundary. */
const SURFACE_OFFSET_CM = 0.01;
/** The segment stops just short of the sample. */
const SEGMENT_END = 1 - 1e-4;
const EPSILON = 1e-9;

/** Half-space boundary: a point p is inside when n . p < d. */
interface Plane {
    nx: number;
    ny: number;
    nz: number;
    d: number;
}

/** Fraction (0..1) of the eye-facing surface of `part` not hidden by `blockers`. */
export function visibleFraction(eye: Vec3Like, part: CluePart, blockers: Solid[]): number {
    const ownFaces: Face[][] = part.solids.map((piece) => solidFaces(piece.solid));
    const ownPlanes: Plane[][] = ownFaces.map(facePlanes);
    const blockerPlanes: Plane[][] = blockers.map((solid) => facePlanes(solidFaces(solid)));

    let total = 0;
    let unblocked = 0;

    for (let s = 0; s < ownFaces.length; s++) {
        const faces = ownFaces[s];
        for (let f = 0; f < faces.length; f++) {
            const normal = faces[f].normal;
            const vertices = faces[f].vertices;
            if (!isFrontFacing(eye, normal, vertices)) {
                continue;
            }
            const a = vertices[0];
            for (let k = 1; k + 1 < vertices.length; k++) {
                const b = vertices[k];
                const c = vertices[k + 1];
                const subArea = triangleArea(a, b, c) / (SUBDIVISIONS * SUBDIVISIONS);
                if (subArea <= 0) {
                    continue;
                }
                // Row i, column j holds an upright sub-triangle and, except on
                // the last diagonal, an inverted one beside it.
                for (let i = 0; i < SUBDIVISIONS; i++) {
                    for (let j = 0; i + j < SUBDIVISIONS; j++) {
                        const copies = i + j < SUBDIVISIONS - 1 ? 2 : 1;
                        for (let half = 0; half < copies; half++) {
                            const third = (half + 1) / 3;
                            const u = (i + third) / SUBDIVISIONS;
                            const v = (j + third) / SUBDIVISIONS;
                            const x = a.x + (b.x - a.x) * u + (c.x - a.x) * v;
                            const y = a.y + (b.y - a.y) * u + (c.y - a.y) * v;
                            const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;

                            const sample: Vec3Like = {
                                x: x + normal.x * SURFACE_OFFSET_CM,
                                y: y + normal.y * SURFACE_OFFSET_CM,
                                z: z + normal.z * SURFACE_OFFSET_CM,
                            };
                            if (isInsideSibling(sample, ownPlanes, s)) {
                                continue;
                            }

                            const toX = eye.x - x;
                            const toY = eye.y - y;
                            const toZ = eye.z - z;
                            const distanceSquared = toX * toX + toY * toY + toZ * toZ;
                            if (distanceSquared <= EPSILON) {
                                continue;
                            }
                            const facing = normal.x * toX + normal.y * toY + normal.z * toZ;
                            const cosine = facing / Math.sqrt(distanceSquared);
                            if (cosine <= 0) {
                                continue;
                            }
                            const weight = (subArea * cosine) / distanceSquared;
                            total += weight;
                            if (!isBlocked(eye, sample, blockerPlanes)) {
                                unblocked += weight;
                            }
                        }
                    }
                }
            }
        }
    }

    return total > 0 ? unblocked / total : 0;
}

/**
 * One entry per clue part of the round. Each part is hidden by the round's
 * occluders and terrain, the figures and the other clue parts.
 */
export function computeClueVisibility(eye: Vec3Like, roundSet: RoundSet, figures: Solid[]): ClueVisibility[] {
    const scenery: Solid[] = [];
    const pieces = roundSet.occluders.concat(roundSet.terrain);
    for (let i = 0; i < pieces.length; i++) {
        for (let j = 0; j < pieces[i].solids.length; j++) {
            scenery.push(pieces[i].solids[j].solid);
        }
    }
    for (let i = 0; i < figures.length; i++) {
        scenery.push(figures[i]);
    }

    return roundSet.clueParts.map((part, index) => {
        const blockers = scenery.slice();
        for (let i = 0; i < roundSet.clueParts.length; i++) {
            if (i === index) {
                continue;
            }
            const solids = roundSet.clueParts[i].solids;
            for (let j = 0; j < solids.length; j++) {
                blockers.push(solids[j].solid);
            }
        }
        return { id: part.id, fraction: visibleFraction(eye, part, blockers) };
    });
}

function facePlanes(faces: Face[]): Plane[] {
    return faces.map((face) => {
        const n = face.normal;
        const p = face.vertices[0];
        return { nx: n.x, ny: n.y, nz: n.z, d: n.x * p.x + n.y * p.y + n.z * p.z };
    });
}

function isFrontFacing(eye: Vec3Like, normal: Vec3Like, vertices: Vec3Like[]): boolean {
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (let i = 0; i < vertices.length; i++) {
        mx += vertices[i].x;
        my += vertices[i].y;
        mz += vertices[i].z;
    }
    const count = vertices.length;
    return (
        normal.x * (eye.x - mx / count) +
            normal.y * (eye.y - my / count) +
            normal.z * (eye.z - mz / count) >
        0
    );
}

function triangleArea(a: Vec3Like, b: Vec3Like, c: Vec3Like): number {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    return Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
}

/** True when the point is buried in a solid of the same part other than its own. */
function isInsideSibling(p: Vec3Like, solids: Plane[][], ownIndex: number): boolean {
    for (let s = 0; s < solids.length; s++) {
        if (s !== ownIndex && isInside(p, solids[s])) {
            return true;
        }
    }
    return false;
}

function isInside(p: Vec3Like, planes: Plane[]): boolean {
    for (let i = 0; i < planes.length; i++) {
        const plane = planes[i];
        if (plane.nx * p.x + plane.ny * p.y + plane.nz * p.z - plane.d >= -EPSILON) {
            return false;
        }
    }
    return true;
}

function isBlocked(eye: Vec3Like, sample: Vec3Like, blockers: Plane[][]): boolean {
    const dx = sample.x - eye.x;
    const dy = sample.y - eye.y;
    const dz = sample.z - eye.z;
    for (let i = 0; i < blockers.length; i++) {
        if (crossesInterior(eye, dx, dy, dz, blockers[i])) {
            return true;
        }
    }
    return false;
}

/** Cyrus-Beck clip of eye + t * (dx, dy, dz), t in [0, SEGMENT_END]. */
function crossesInterior(eye: Vec3Like, dx: number, dy: number, dz: number, planes: Plane[]): boolean {
    let enter = 0;
    let exit = SEGMENT_END;
    for (let i = 0; i < planes.length; i++) {
        const plane = planes[i];
        const start = plane.nx * eye.x + plane.ny * eye.y + plane.nz * eye.z - plane.d;
        const rate = plane.nx * dx + plane.ny * dy + plane.nz * dz;
        if (Math.abs(rate) < EPSILON) {
            // Parallel: the whole segment is on one side. On the face is outside.
            if (start >= -EPSILON) {
                return false;
            }
            continue;
        }
        const t = -start / rate;
        if (rate < 0) {
            enter = Math.max(enter, t);
        } else {
            exit = Math.min(exit, t);
        }
        if (exit - enter <= EPSILON) {
            return false;
        }
    }
    return planes.length > 0;
}

/**
 * Unblocked fraction of the round's bonus clue (the saboteur) from an eye; 0 when the
 * round has none. Hidden by the scenery, the figures and the ordinary clue parts.
 */
export function computeBonusVisibility(eye: Vec3Like, roundSet: RoundSet, figures: Solid[]): number {
    if (!roundSet.bonus) {
        return 0;
    }
    const blockers: Solid[] = figures.slice();
    const pieces = roundSet.occluders.concat(roundSet.terrain);
    for (let i = 0; i < pieces.length; i++) {
        for (let j = 0; j < pieces[i].solids.length; j++) {
            blockers.push(pieces[i].solids[j].solid);
        }
    }
    for (let i = 0; i < roundSet.clueParts.length; i++) {
        for (let j = 0; j < roundSet.clueParts[i].solids.length; j++) {
            blockers.push(roundSet.clueParts[i].solids[j].solid);
        }
    }
    return visibleFraction(eye, roundSet.bonus, blockers);
}
