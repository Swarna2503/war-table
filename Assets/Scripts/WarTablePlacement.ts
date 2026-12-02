/**
 * WarTablePlacement
 * Owns: placing the board after the camera pose settles (from camera position and
 *   yaw only; world-fixed afterwards), re-placing it on request (recenter), and the
 *   smooth yaw-only billboard of the upright UI surfaces.
 * Inputs: none.
 * Must not: show or hide content, follow the user, decide when to recenter, or move
 *   anything between placements (only surface rotation keeps changing; restore()
 *   puts a borrowed surface back on its table position, moveSurface() gives a
 *   surface a new table position, for example under another speaker).
 */
import { LOG_PREFIX, Vec3Like } from "./WarTableContracts";
import { PLACEMENT } from "./WarTableLayout";

/** An upright UI object and its position in WarTableRoot-local cm. */
export interface PlacedSurface {
    object: SceneObject;
    local: Vec3Like;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
/** Below this horizontal length of the unit view axis, yaw is unreliable. */
const MIN_HORIZONTAL_LENGTH = 0.1;
/** A single-frame change beyond these is a camera reset, not a head movement. */
const JUMP_CM = 15;
const JUMP_DEG = 25;

export class WarTablePlacement {
    private readonly rootTransform: Transform;
    private readonly cameraTransform: Transform;
    private stableFrames = 0;
    private lastPosition: vec3 | null = null;
    private lastBack: vec3 | null = null;
    private placed = false;
    private jump = false;
    private placedPosition: vec3 | null = null;
    private placedBack: vec3 | null = null;
    /** Current yaw of each surface in root-local radians, eased toward the user. */
    private yaws: number[] = [];

    constructor(
        root: SceneObject,
        private readonly camera: Camera,
        private readonly surfaces: PlacedSurface[]
    ) {
        this.rootTransform = root.getTransform();
        this.cameraTransform = camera.getTransform();
    }

    /** Tracks how steady the camera is; called every frame. */
    sample(): void {
        const position = this.cameraTransform.getWorldPosition();
        const back = this.horizontalBack();
        this.jump = false;
        if (back === null) {
            this.stableFrames = 0;
            this.lastPosition = null;
            this.lastBack = null;
            return;
        }
        this.trackStability(position, back);
    }

    /** True when the camera pose changed in one frame by far more than a head can move (a preview reset). */
    jumped(): boolean {
        return this.jump;
    }

    /** True once the camera has held still (position and heading) for a few frames. */
    isSteady(): boolean {
        return this.stableFrames >= PLACEMENT.stableFrames;
    }

    /**
     * Before Begin only: after a preview reset the camera pose is applied a moment after the
     * lens starts, so the first placement can use a stale pose and leave the board off to one
     * side. Once the camera is steady again and differs from the pose the board was placed for,
     * the caller should place it again (with a fade). Returns true when it should.
     */
    needsReplace(): boolean {
        if (!this.placed) {
            return false;
        }
        const position = this.cameraTransform.getWorldPosition();
        const back = this.horizontalBack();
        if (back === null || !this.isSteady()) {
            return false;
        }
        if (this.placedPosition === null || this.placedBack === null) {
            return false;
        }
        const off = position.distance(this.placedPosition);
        const turned = Math.acos(Math.max(-1, Math.min(1, back.dot(this.placedBack)))) * RAD_TO_DEG;
        if (off < 2 && turned < 2) {
            return false;
        }
        return true;
    }

    /**
     * THE one placement: reads the camera pose now, puts the board 80 cm ahead of it (yaw only, level)
     * and 20 cm below the eyes, facing the user, and moves every surface tied to the board with it.
     * Used by Begin, every round start, Play again and the first placement after a reset. Returns
     * false when looking too far up or down to tell the heading.
     */
    recenter(): boolean {
        const back = this.horizontalBack();
        if (back === null) {
            return false;
        }
        this.place(this.cameraTransform.getWorldPosition(), back, this.isSteady());
        return true;
    }

    isPlaced(): boolean {
        return this.placed;
    }

    /** Puts a surface back at its table position after something else moved it. */
    restore(object: SceneObject): void {
        const index = this.indexOf(object);
        if (!this.placed || index < 0) {
            return;
        }
        this.moveToSlot(this.surfaces[index]);
        this.turn(index, 0, true);
    }

    /** Gives a surface a new table position (root-local cm); it appears already facing the user. */
    moveSurface(object: SceneObject, local: Vec3Like): void {
        const index = this.indexOf(object);
        if (index < 0) {
            return;
        }
        this.surfaces[index].local = local;
        if (this.placed) {
            this.moveToSlot(this.surfaces[index]);
            this.turn(index, 0, true);
        }
    }

    /**
     * Eases each surface's yaw toward the user, around the vertical axis only. Positions never
     * change here. `snap` turns them at once.
     */
    faceUser(dt: number = 0, snap: boolean = false): void {
        if (!this.placed) {
            return;
        }
        for (let i = 0; i < this.surfaces.length; i++) {
            this.turn(i, dt, snap);
        }
    }

    private indexOf(object: SceneObject): number {
        for (let i = 0; i < this.surfaces.length; i++) {
            if (this.surfaces[i].object === object) {
                return i;
            }
        }
        return -1;
    }

    private turn(index: number, dt: number, snap: boolean): void {
        const surface = this.surfaces[index];
        const cameraLocal = this.cameraInRootSpace(this.cameraTransform.getWorldPosition());
        const limit = PLACEMENT.uiYawClampDeg * DEG_TO_RAD;
        const target = Math.max(
            -limit,
            Math.min(limit, Math.atan2(cameraLocal.x - surface.local.x, cameraLocal.z - surface.local.z))
        );
        const current = this.yaws[index];
        if (snap || current === undefined) {
            this.yaws[index] = target;
        } else {
            const gap = Math.atan2(Math.sin(target - current), Math.cos(target - current));
            this.yaws[index] = current + gap * (1 - Math.exp(-PLACEMENT.uiYawRate * dt));
        }
        surface.object
            .getTransform()
            .setWorldRotation(this.rootTransform.getWorldRotation().multiply(quat.angleAxis(this.yaws[index], vec3.up())));
    }

    /**
     * Unit horizontal direction from the view toward the viewer's back (the
     * camera's +Z axis), or null when looking almost straight up or down.
     */
    private horizontalBack(): vec3 | null {
        const forward = this.cameraTransform.forward;
        const flat = new vec3(forward.x, 0, forward.z);
        if (flat.length < MIN_HORIZONTAL_LENGTH) {
            return null;
        }
        return flat.normalize();
    }

    private trackStability(position: vec3, back: vec3): void {
        if (this.lastPosition !== null && this.lastBack !== null) {
            const moved = position.distance(this.lastPosition);
            const cosine = Math.max(-1, Math.min(1, back.dot(this.lastBack)));
            const turnedDeg = Math.acos(cosine) * RAD_TO_DEG;
            this.jump = moved > JUMP_CM || turnedDeg > JUMP_DEG;
            const still =
                moved < PLACEMENT.positionToleranceCm && turnedDeg < PLACEMENT.headingToleranceDeg;
            this.stableFrames = still ? this.stableFrames + 1 : 0;
        }
        this.lastPosition = position;
        this.lastBack = back;
    }

    private place(cameraPosition: vec3, back: vec3, settled: boolean): void {
        const rootPosition = cameraPosition
            .sub(back.uniformScale(PLACEMENT.distanceCm))
            .add(new vec3(0, -PLACEMENT.dropCm, 0));
        this.rootTransform.setWorldPosition(rootPosition);
        this.rootTransform.setWorldRotation(quat.lookAt(back, vec3.up()));

        for (let i = 0; i < this.surfaces.length; i++) {
            this.moveToSlot(this.surfaces[i]);
        }

        this.placed = true;
        this.placedPosition = cameraPosition;
        this.placedBack = back;
        this.faceUser(0, true);
        this.logPlacement(cameraPosition, settled);
    }

    private moveToSlot(surface: PlacedSurface): void {
        const local = surface.local;
        surface.object
            .getTransform()
            .setWorldPosition(this.rootTransform.getWorldTransform().multiplyPoint(new vec3(local.x, local.y, local.z)));
    }

    private cameraInRootSpace(cameraPosition: vec3): vec3 {
        return this.rootTransform.getInvertedWorldTransform().multiplyPoint(cameraPosition);
    }

    private logPlacement(cameraPosition: vec3, settled: boolean): void {
        const local = this.cameraInRootSpace(cameraPosition);
        const fov = this.camera.fov;
        print(
            `${LOG_PREFIX} board placed (camera ${settled ? "steady" : "still moving"}); ` +
                `camera fov ${fov.toFixed(4)} rad = ${(fov * RAD_TO_DEG).toFixed(2)} deg, ` +
                `aspect ${this.camera.aspect.toFixed(4)}; ` +
                `camera in root-local cm (${local.x.toFixed(1)}, ${local.y.toFixed(1)}, ${local.z.toFixed(1)})`
        );
    }
}
