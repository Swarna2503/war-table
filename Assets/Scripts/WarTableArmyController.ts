/**
 * WarTableArmyController
 * Owns: army animation (the move, ambush enemies appearing, losses falling flat,
 *   fading and being disabled, resets). All coordinates are local to the units'
 *   parent (WarTableRoot-local cm; -Z toward the enemy, +Z toward the user).
 * Inputs: none (plain class; the owner calls update(dt)).
 * Must not: hold game rules, emit events or schedule delayed callbacks.
 */
import { ArmyPort, MoveCommand, UnitHandle } from "./WarTableContracts";
import { BoxSolid, box, SOLDIER_SIZE } from "./WarTableLayout";

/** Fractions of the move duration. */
const MARCH_END = 0.6;
const FALL_START = 0.3;
const FALL_END = 0.65;

const HOP_HEIGHT_CM = 0.25;
/** Even, so the hop is at ground level when victims start to fall. */
const HOP_COUNT = 4;

interface Ally {
    unit: UnitHandle;
    fallen: boolean;
}

interface Move {
    dz: number;
    duration: number;
    elapsed: number;
    /** Allies living when the move began, victims included. */
    movers: Ally[];
    victims: Ally[];
}

export class WarTableArmyController implements ArmyPort {
    private readonly allies: Ally[];
    private readonly ambush: UnitHandle[];
    private move: Move | null = null;

    /** `allies` are in fall order. */
    constructor(allies: UnitHandle[], ambush: UnitHandle[]) {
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
        this.setAmbushVisible(command.ambush);
        this.move = {
            dz: command.dz,
            duration: command.durationSeconds,
            elapsed: 0,
            movers: movers,
            victims: victims,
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
        this.setAmbushVisible(false);
    }

    restoreAll(): void {
        this.move = null;
        for (let i = 0; i < this.allies.length; i++) {
            const ally = this.allies[i];
            ally.fallen = false;
            ally.unit.object.enabled = true;
            this.standAtHome(ally.unit, 0);
        }
        this.setAmbushVisible(false);
    }

    getVisibleCount(): number {
        return this.allies.filter((ally) => ally.unit.object.isEnabledInHierarchy).length;
    }

    getLiveSolids(): BoxSolid[] {
        const move = this.move;
        const falling =
            move && this.progressOf(move) > FALL_START ? move.victims.map((victim) => victim.unit) : [];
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
        const march = clamp01(progress / MARCH_END);
        const offsetZ = move.dz * smoothStep(march);
        const hop =
            move.dz !== 0 && march < 1 ? HOP_HEIGHT_CM * Math.abs(Math.sin(march * Math.PI * HOP_COUNT)) : 0;
        const fall = clamp01((progress - FALL_START) / (FALL_END - FALL_START));
        // Accelerates like a toppling body; positive about +X sends the head toward +Z.
        const angle = fall * fall * (Math.PI / 2);
        const fade = clamp01((progress - FALL_END) / (1 - FALL_END));

        for (let i = 0; i < move.movers.length; i++) {
            const ally = move.movers[i];
            const unit = ally.unit;
            const home = unit.home;
            const transform = unit.object.getTransform();
            const isVictim = move.victims.indexOf(ally) >= 0;
            if (isVictim && progress > FALL_START) {
                const lift = (SOLDIER_SIZE.z / 2) * Math.sin(angle);
                transform.setLocalPosition(new vec3(home.x, home.y + lift, home.z + offsetZ));
                transform.setLocalRotation(quat.angleAxis(angle, vec3.right()));
                if (progress > FALL_END) {
                    unit.setAlpha(1 - fade);
                }
            } else {
                transform.setLocalPosition(new vec3(home.x, home.y + hop, home.z + offsetZ));
            }
        }
    }

    /** Upright and opaque at home, shifted by `offsetZ`. Does not change enabled state. */
    private standAtHome(unit: UnitHandle, offsetZ: number): void {
        const transform = unit.object.getTransform();
        transform.setLocalPosition(new vec3(unit.home.x, unit.home.y, unit.home.z + offsetZ));
        transform.setLocalRotation(quat.quatIdentity());
        unit.setAlpha(1);
    }

    private setAmbushVisible(visible: boolean): void {
        for (let i = 0; i < this.ambush.length; i++) {
            if (visible) {
                this.standAtHome(this.ambush[i], 0);
            }
            this.ambush[i].object.enabled = visible;
        }
    }
}

function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
}

function smoothStep(t: number): number {
    return t * t * (3 - 2 * t);
}
