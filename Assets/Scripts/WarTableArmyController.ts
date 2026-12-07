/**
 * WarTableArmyController
 * Owns: army animation (the move, ambush enemies appearing, losses falling flat
 *   or going down with a collapsing crossing, fading and being disabled, resets). All coordinates are local to the units'
 *   parent (WarTableRoot-local cm; -Z toward the enemy, +Z toward the user).
 * Inputs: none (plain class; the owner calls update(dt)).
 * Must not: hold game rules, emit events or schedule delayed callbacks.
 */
import { ArmyPort, HazardPort, MoveCommand, UnitHandle, Vec3Like } from "./WarTableContracts";
import { BoxSolid, box, Collapse, planPath, point, RIVER_HALF_WIDTH, SOLDIER_SIZE, swingPoint } from "./WarTableLayout";

/** Fractions of the move duration. With losses the walk ends earlier, so the fall is seen. */
const MARCH_END_SAFE = 0.92;
const MARCH_END_LOSS = 0.55;
const FALL_END = 0.78;
/** The red soldiers step out while the army is still walking. */
const AMBUSH_AT = 0.35;

const HOP_HEIGHT_CM = 0.25;
/** Roughly one hop per this much walking. */
const HOP_STRIDE_CM = 2.4;
/** Bobbing of soldiers wading through the river. */
const WADE_BOB_CM = 0.12;

/** Fractions of the move duration when the lost soldiers wade into rapids and are carried off. */
const CAUGHT = 0.42;
const SWEPT_FADE = 0.74;
/** How far downstream (+z) they are carried, how deep they go under and how far they roll. */
const SWEPT_CM = 7;
const SWEPT_SINK_CM = 1.6;
const SWEPT_ROLL_DEG = 80;
/** Where, from the middle, the rapids catch them. */
const CAUGHT_X = 3.5;

/** Fractions of the move duration when the lost soldiers cross a collapsing bridge. */
const BOARDED = 0.5;
const COLLAPSE_START = 0.55;
const COLLAPSE_END = 0.82;
/** How far a soldier tips over, toward the gap, while the span goes down. */
const TIP_DEG = 70;

interface Ally {
    unit: UnitHandle;
    fallen: boolean;
}

interface Move {
    marchEnd: number;
    /** Each mover's walk, in `movers` order; the last point is the destination. */
    paths: Vec3Like[][];
    wading: boolean;
    ambushShown: boolean;
    ambushCount: number;
    duration: number;
    elapsed: number;
    /** Allies living when the move began, victims included. */
    movers: Ally[];
    victims: Ally[];
    /** True when the victims are carried off by rapids. */
    swept: boolean;
    /** The crossing giving way under the victims, or null when they fall where they march. */
    collapse: Collapse | null;
    /** Each victim's walk from home onto the deck; empty without a collapse. */
    routes: Route[];
}

interface Route {
    /** -1 left of the gap, 1 right of it. */
    side: number;
    /** Home, foot of the bridge, top of the bank, standing spot. */
    points: Vec3Like[];
}

export class WarTableArmyController implements ArmyPort {
    private readonly allies: Ally[];
    private readonly ambush: UnitHandle[];
    private move: Move | null = null;

    /** `allies` are in fall order. */
    constructor(allies: UnitHandle[], ambush: UnitHandle[], private readonly hazard: HazardPort) {
        this.allies = allies.map((unit) => ({ unit: unit, fallen: false }));
        this.ambush = ambush.slice();
        this.restoreAll();
    }

    beginMove(command: MoveCommand): void {
        this.finishMove();
        const movers = this.allies.filter((ally) => !ally.fallen);
        const victims = movers.slice(0, Math.max(0, command.losses));
        for (let i = 0; i < movers.length; i++) {
            this.standAtHome(movers[i].unit, 0);
        }
        this.setAmbushCount(0);
        const collapse = command.effect === "collapse" ? this.hazard.getCollapse() : null;
        const swept = command.effect === "swept";
        // Only soldiers who fall where they stand shorten the march.
        const losing = victims.length > 0 && !collapse && !swept;
        this.move = {
            marchEnd: losing ? MARCH_END_LOSS : MARCH_END_SAFE,
            paths: movers.map((ally) => planPath(collapse ? "stay" : command.plan, ally.unit.home)),
            wading: command.plan === "river",
            ambushShown: false,
            ambushCount: command.effect === "ambush" ? this.hazard.getAmbushCount() : 0,
            swept: swept,
            duration: command.durationSeconds,
            elapsed: 0,
            movers: movers,
            victims: victims,
            collapse: collapse,
            routes: collapse ? this.routesOnto(collapse, victims) : [],
        };
    }

    update(dt: number): void {
        const move = this.move;
        if (!move) {
            return;
        }
        move.elapsed += dt;
        const progress = move.duration > 0 ? clamp01(move.elapsed / move.duration) : 1;
        if (progress >= 1) {
            this.finishMove();
        } else {
            this.applyMove(move, progress);
        }
    }

    finishMove(): void {
        const move = this.move;
        if (!move) {
            return;
        }
        this.applyMove(move, 1);
        for (let i = 0; i < move.victims.length; i++) {
            move.victims[i].fallen = true;
            move.victims[i].unit.object.enabled = false;
        }
        this.move = null;
    }

    resetPositions(): void {
        this.finishMove();
        for (let i = 0; i < this.allies.length; i++) {
            if (!this.allies[i].fallen) {
                this.standAtHome(this.allies[i].unit, 0);
            }
        }
        this.setAmbushCount(0);
    }

    restoreAll(): void {
        this.move = null;
        for (let i = 0; i < this.allies.length; i++) {
            const ally = this.allies[i];
            ally.fallen = false;
            ally.unit.object.enabled = true;
            this.standAtHome(ally.unit, 0);
        }
        this.setAmbushCount(0);
    }

    getVisibleCount(): number {
        return this.allies.filter((ally) => ally.unit.object.isEnabledInHierarchy).length;
    }

    getLiveSolids(): BoxSolid[] {
        const move = this.move;
        const falling =
            move && !move.collapse && this.progressOf(move) > move.marchEnd ? move.victims.map((victim) => victim.unit) : [];
        const units = this.allies.map((ally) => ally.unit).concat(this.ambush);
        const solids: BoxSolid[] = [];
        for (let i = 0; i < units.length; i++) {
            const unit = units[i];
            if (!unit.object.isEnabledInHierarchy || falling.indexOf(unit) >= 0) {
                continue;
            }
            const position = unit.object.getTransform().getLocalPosition();
            solids.push(
                box(
                    position.x,
                    position.y + SOLDIER_SIZE.y / 2,
                    position.z,
                    SOLDIER_SIZE.x,
                    SOLDIER_SIZE.y,
                    SOLDIER_SIZE.z
                )
            );
        }
        return solids;
    }

    private progressOf(move: Move): number {
        return move.duration > 0 ? clamp01(move.elapsed / move.duration) : 1;
    }

    private applyMove(move: Move, progress: number): void {
        const march = clamp01(progress / move.marchEnd);
        const fall = clamp01((progress - move.marchEnd) / (FALL_END - move.marchEnd));
        // Accelerates like a toppling body; positive about +X sends the head toward +Z.
        const angle = fall * fall * (Math.PI / 2);
        const fade = clamp01((progress - FALL_END) / (1 - FALL_END));

        if (!move.ambushShown && move.ambushCount > 0 && progress >= AMBUSH_AT) {
            move.ambushShown = true;
            this.setAmbushCount(move.ambushCount);
        }

        for (let i = 0; i < move.movers.length; i++) {
            const ally = move.movers[i];
            const unit = ally.unit;
            const transform = unit.object.getTransform();
            const victim = move.victims.indexOf(ally);
            const isVictim = victim >= 0;
            if (isVictim && move.collapse) {
                this.applyCrossing(unit, move.collapse, move.routes[victim], progress);
                continue;
            }
            if (isVictim && move.swept) {
                this.applySweep(unit, move.paths[i], progress);
                continue;
            }
            const path = move.paths[i];
            const here = alongRoute(path, march);
            const stride = Math.max(1, Math.round(pathLength(path) / HOP_STRIDE_CM));
            const walking = path.length > 1 && march > 0 && march < 1;
            const inWater = move.wading && Math.abs(here.x) < RIVER_HALF_WIDTH;
            let lift = 0;
            if (walking) {
                lift = inWater
                    ? WADE_BOB_CM * Math.sin(march * Math.PI * stride)
                    : HOP_HEIGHT_CM * Math.abs(Math.sin(march * Math.PI * stride));
            }
            if (isVictim && fall > 0) {
                const tip = (SOLDIER_SIZE.z / 2) * Math.sin(angle);
                transform.setLocalPosition(new vec3(here.x, here.y + tip, here.z));
                transform.setLocalRotation(quat.angleAxis(angle, vec3.right()));
                if (fade > 0) {
                    unit.setAlpha(1 - fade);
                }
            } else {
                transform.setLocalPosition(new vec3(here.x, here.y + lift, here.z));
            }
        }
        if (move.collapse) {
            this.hazard.setCollapse(collapseAmount(progress));
        }
    }

    /** Wade in, get caught by the white water, then roll over, go under and drift downstream. */
    private applySweep(unit: UnitHandle, path: Vec3Like[], progress: number): void {
        const transform = unit.object.getTransform();
        const side = unit.home.x < 0 ? -1 : 1;
        // The first three points of the river route take the soldier to the water.
        const entry = path.slice(0, 3);
        const lane = entry[2].z;
        const caught = point(side * CAUGHT_X, entry[2].y, lane);
        if (progress < CAUGHT) {
            const along = alongRoute(entry.concat([caught]), progress / CAUGHT);
            transform.setLocalPosition(new vec3(along.x, along.y, along.z));
            transform.setLocalRotation(quat.quatIdentity());
            return;
        }
        const t = clamp01((progress - CAUGHT) / (1 - CAUGHT));
        const bob = 0.35 * Math.sin(t * Math.PI * 7);
        transform.setLocalPosition(new vec3(caught.x - side * 2 * t, caught.y - SWEPT_SINK_CM * t + bob, lane + SWEPT_CM * t * t));
        const roll = (side * SWEPT_ROLL_DEG * clamp01(t * 2) * Math.PI) / 180;
        transform.setLocalRotation(quat.angleAxis(t * Math.PI * 2.5, vec3.up()).multiply(quat.angleAxis(roll, vec3.forward())));
        if (progress > SWEPT_FADE) {
            unit.setAlpha(1 - clamp01((progress - SWEPT_FADE) / (1 - SWEPT_FADE)));
        }
    }

    /** Victims keep to their own side of the gap and fill its standing spots in turn. */
    private routesOnto(collapse: Collapse, victims: Ally[]): Route[] {
        const filled: { [side: string]: number } = {};
        return victims.map((victim) => {
            const home = victim.unit.home;
            const side = home.x < 0 ? -1 : 1;
            const count = filled[side] || 0;
            filled[side] = count + 1;
            const x = collapse.riderX[count % collapse.riderX.length];
            return {
                side: side,
                points: [
                    home,
                    point(side * collapse.endX, 0, collapse.z),
                    point(side * (collapse.endX - 1.2), collapse.deckY, collapse.z),
                    point(side * x, collapse.deckY, collapse.z),
                ],
            };
        });
    }

    /** Walk onto the deck, go down with the span while tipping over, then fade. */
    private applyCrossing(unit: UnitHandle, collapse: Collapse, route: Route, progress: number): void {
        const transform = unit.object.getTransform();
        if (progress < BOARDED) {
            const along = alongRoute(route.points, progress / BOARDED);
            const hop = HOP_HEIGHT_CM * Math.abs(Math.sin((progress / BOARDED) * Math.PI * 6));
            transform.setLocalPosition(new vec3(along.x, along.y + hop, along.z));
            transform.setLocalRotation(quat.quatIdentity());
            return;
        }
        const fallen = collapseAmount(progress);
        const swing = route.side < 0 ? collapse.left : collapse.right;
        const spot = swingPoint(swing, fallen, route.points[route.points.length - 1]);
        transform.setLocalPosition(new vec3(spot.x, spot.y, spot.z));
        // Positive about +Z tips the head toward -X, so a right-side soldier tips into the gap.
        const tip = (route.side * TIP_DEG * fallen * Math.PI) / 180;
        transform.setLocalRotation(quat.angleAxis(tip, vec3.forward()));
        if (progress > COLLAPSE_END) {
            unit.setAlpha(1 - clamp01((progress - COLLAPSE_END) / (1 - COLLAPSE_END)));
        }
    }

    /** Upright and opaque at home, shifted by `offsetZ`. Does not change enabled state. */
    private standAtHome(unit: UnitHandle, offsetZ: number): void {
        const transform = unit.object.getTransform();
        transform.setLocalPosition(new vec3(unit.home.x, unit.home.y, unit.home.z + offsetZ));
        transform.setLocalRotation(quat.quatIdentity());
        unit.setAlpha(1);
    }

    /** Shows the first `count` red soldiers and hides the rest. */
    private setAmbushCount(count: number): void {
        for (let i = 0; i < this.ambush.length; i++) {
            const visible = i < count;
            if (visible) {
                this.standAtHome(this.ambush[i], 0);
            }
            this.ambush[i].object.enabled = visible;
        }
    }
}

/** 0 while the crossing stands; accelerates to 1 as it falls. */
function collapseAmount(progress: number): number {
    const t = clamp01((progress - COLLAPSE_START) / (COLLAPSE_END - COLLAPSE_START));
    return t * t;
}

/** The point a fraction `t` of the way along a polyline, measured by length. */
function alongRoute(points: Vec3Like[], t: number): Vec3Like {
    const lengths: number[] = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const length = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2);
        lengths.push(length);
        total += length;
    }
    let left = clamp01(t) * total;
    for (let i = 0; i < lengths.length; i++) {
        if (left <= lengths[i] || i === lengths.length - 1) {
            const a = points[i];
            const b = points[i + 1];
            const f = lengths[i] > 0 ? clamp01(left / lengths[i]) : 1;
            return point(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
        }
        left -= lengths[i];
    }
    return points[points.length - 1];
}

function pathLength(points: Vec3Like[]): number {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        total += Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2);
    }
    return total;
}

function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
}

