/**
 * WarTablePlacement
 * Owns: placing the board after the camera pose settles (from camera position and
 *   yaw only; world-fixed afterwards), re-placing it on request (recenter, the only placement), and the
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

const FOLLOW_YAW_DEG = 8;
const FOLLOW_HEIGHT_CM = 10;
const FOLLOW_SECONDS = 0.5;

export class WarTablePlacement {
    private readonly rootTransform: Transform;
    private readonly cameraTransform: Transform;
    private stableFrames = 0;
    private lastPosition: vec3 | null = null;
    private lastBack: vec3 | null = null;
    private placed = false;
    /** Last readable horizontal heading, used when the head points almost straight up or down. */
    private lastHeading: vec3 | null = null;
    /** Current yaw of each surface in root-local radians, eased toward the user. */
    private yaws: number[] = [];
    /** Eye height at the last placement, for the lazy follow. */
    private placedEyeY = 0;
    /** Lazy-follow glide in progress (null when idle). */
    /** The placement made at Begin, restored by the Recenter button. */
    private home: { pos: vec3; rot: quat; eyeY: number } | null = null;
    private glide: { t: number; fromPos: vec3; toPos: vec3; fromRot: quat; toRot: quat } | null = null;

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
        if (back === null) {
            this.stableFrames = 0;
            this.lastPosition = null;
            this.lastBack = null;
            return;
        }
        this.trackStability(position, back);
    }

    /** True once the camera has held still (position and heading) for a few frames. */
    isSteady(): boolean {
        return this.stableFrames >= PLACEMENT.stableFrames;
    }

    /**
     * THE one placement: reads the camera pose now, puts the board 80 cm ahead of it (yaw only, level)
     * and 20 cm below the eyes, facing the user, and moves every surface tied to the board with it.
     * Used by Begin / Play again, after an order banner, at rounds 2 and 3, and before the accusation
     * (plus once at lens start so there is a board to show). Pitch and roll are ignored. Returns false
     * only if no heading has ever been readable.
     */
    recenter(): boolean {
        const back = this.horizontalBack() || this.lastHeading;
        if (back === null) {
            return false;
        }
        const eye = this.cameraTransform.getWorldPosition();
        this.setRoot(this.rootFor(eye, back), back);
        this.placed = true;
        this.placedEyeY = eye.y;
        this.glide = null;
        this.logPlacement(eye, this.isSteady());
        return true;
    }

    /** Remembers the board's current placement (root position, heading, eye height) as the Begin placement. */
    saveHome(): void {
        const back = this.lastHeading;
        if (!this.placed || back === null) {
            return;
        }
        const rot = this.rootTransform.getWorldRotation();
        this.home = { pos: this.rootTransform.getWorldPosition(), rot, eyeY: this.placedEyeY };
    }

    hasHome(): boolean {
        return this.home !== null;
    }

    /** Puts the board (and everything tied to it) back exactly where the Begin placement left it. */
    restoreHome(): boolean {
        if (this.home === null) {
            return false;
        }
        this.rootTransform.setWorldPosition(this.home.pos);
        this.rootTransform.setWorldRotation(this.home.rot);
        for (let i = 0; i < this.surfaces.length; i++) {
            this.moveToSlot(this.surfaces[i]);
        }
        this.faceUser(0, true);
        this.placed = true;
        this.placedEyeY = this.home.eyeY;
        this.glide = null;
        return true;
    }

    /**
     * Lazy follow, called every frame outside investigation: when the board centre is more than 8 degrees
     * (yaw only) from the view centre, or the eye height changed by more than 10 cm, the board glides
     * (about 0.5 s) to the shared placement for the current camera pose. Surfaces tied to the board go with it.
     * Passing active=false (investigation, or a recenter fade) starts no new glide and leaves the board fixed; one already under way finishes.
     */
    followView(dt: number, active: boolean): void {
        if (!this.placed) {
            return;
        }
        if (!active && this.glide === null) {
            return;
        }
        if (this.glide === null) {
            // (a glide already under way finishes even after the lock starts; no new one begins)
            const back = this.horizontalBack();
            if (back === null) {
                return;
            }
            const eye = this.cameraTransform.getWorldPosition();
            const root = this.rootTransform.getWorldPosition();
            const toBoard = new vec3(root.x - eye.x, 0, root.z - eye.z);
            if (toBoard.length < 0.001) {
                return;
            }
            const dir = toBoard.normalize();
            const cosine = Math.max(-1, Math.min(1, dir.dot(back.uniformScale(-1))));
            const offDeg = Math.acos(cosine) * RAD_TO_DEG;
            if (offDeg <= FOLLOW_YAW_DEG && Math.abs(eye.y - this.placedEyeY) <= FOLLOW_HEIGHT_CM) {
                return;
            }
            this.glide = {
                t: 0,
                fromPos: root,
                toPos: this.rootFor(eye, back),
                fromRot: this.rootTransform.getWorldRotation(),
                toRot: quat.lookAt(back, vec3.up()),
            };
            this.placedEyeY = eye.y;
        }
        const g = this.glide;
        g.t = Math.min(1, g.t + dt / FOLLOW_SECONDS);
        const k = g.t * g.t * (3 - 2 * g.t);
        this.rootTransform.setWorldPosition(vec3.lerp(g.fromPos, g.toPos, k));
        this.rootTransform.setWorldRotation(quat.slerp(g.fromRot, g.toRot, k));
        for (let i = 0; i < this.surfaces.length; i++) {
            this.moveToSlot(this.surfaces[i]);
        }
        this.faceUser(0, true);
        if (g.t >= 1) {
            this.glide = null;
        }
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
        this.lastHeading = flat.normalize();
        return this.lastHeading;
    }

    private trackStability(position: vec3, back: vec3): void {
        if (this.lastPosition !== null && this.lastBack !== null) {
            const moved = position.distance(this.lastPosition);
            const cosine = Math.max(-1, Math.min(1, back.dot(this.lastBack)));
            const turnedDeg = Math.acos(cosine) * RAD_TO_DEG;
            const still =
                moved < PLACEMENT.positionToleranceCm && turnedDeg < PLACEMENT.headingToleranceDeg;
            this.stableFrames = still ? this.stableFrames + 1 : 0;
        }
        this.lastPosition = position;
        this.lastBack = back;
    }

    private rootFor(cameraPosition: vec3, back: vec3): vec3 {
        return cameraPosition.sub(back.uniformScale(PLACEMENT.distanceCm)).add(new vec3(0, -PLACEMENT.dropCm, 0));
    }

    private setRoot(rootPosition: vec3, back: vec3): void {
        this.rootTransform.setWorldPosition(rootPosition);
        this.rootTransform.setWorldRotation(quat.lookAt(back, vec3.up()));
        for (let i = 0; i < this.surfaces.length; i++) {
            this.moveToSlot(this.surfaces[i]);
        }
        this.faceUser(0, true);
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
