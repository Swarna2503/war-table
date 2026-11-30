/**
 * WarTablePlacement
 * Owns: placing the board once per launch after the camera pose settles (from
 *   camera position and yaw only; world-fixed afterwards) and the yaw-only,
 *   clamped billboard of the upright UI surfaces.
 * Inputs: none.
 * Must not: show or hide content, follow the user, or move anything after
 *   placement (only surface rotation keeps changing; restore() puts a borrowed
 *   surface back on its table position).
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

export class WarTablePlacement {
    private readonly rootTransform: Transform;
    private readonly cameraTransform: Transform;
    private elapsed = 0;
    private stableFrames = 0;
    private lastPosition: vec3 | null = null;
    private lastBack: vec3 | null = null;
    private placed = false;

    constructor(
        root: SceneObject,
        private readonly camera: Camera,
        private readonly surfaces: PlacedSurface[]
    ) {
        this.rootTransform = root.getTransform();
        this.cameraTransform = camera.getTransform();
    }

    /** Returns true only on the frame the board is placed. */
    update(dt: number): boolean {
        if (this.placed) {
            return false;
        }
        this.elapsed += dt;

        const position = this.cameraTransform.getWorldPosition();
        const back = this.horizontalBack();
        if (back === null) {
            this.stableFrames = 0;
            this.lastPosition = null;
            this.lastBack = null;
            return false;
        }
        this.trackStability(position, back);

        const settled =
            this.elapsed >= PLACEMENT.minSettleSeconds && this.stableFrames >= PLACEMENT.stableFrames;
        if (!settled && this.elapsed < PLACEMENT.maxWaitSeconds) {
            return false;
        }
        this.place(position, back, settled);
        return true;
    }

    isPlaced(): boolean {
        return this.placed;
    }

    /** Puts a surface back at its table position after something else moved it. */
    restore(object: SceneObject): void {
        if (!this.placed) {
            return;
        }
        for (let i = 0; i < this.surfaces.length; i++) {
            if (this.surfaces[i].object === object) {
                this.moveToSlot(this.surfaces[i]);
                this.faceUser();
            }
        }
    }

    /** Turns each surface toward the user around the vertical axis. */
    faceUser(): void {
        if (!this.placed) {
            return;
        }
        const cameraLocal = this.cameraInRootSpace(this.cameraTransform.getWorldPosition());
        const rootRotation = this.rootTransform.getWorldRotation();
        const limit = PLACEMENT.uiYawClampDeg * DEG_TO_RAD;
        for (let i = 0; i < this.surfaces.length; i++) {
            const surface = this.surfaces[i];
            const yaw = Math.atan2(cameraLocal.x - surface.local.x, cameraLocal.z - surface.local.z);
            const clamped = Math.max(-limit, Math.min(limit, yaw));
            surface.object
                .getTransform()
                .setWorldRotation(rootRotation.multiply(quat.angleAxis(clamped, vec3.up())));
        }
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
        this.faceUser();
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
            `${LOG_PREFIX} placed after ${this.elapsed.toFixed(2)} s (${settled ? "settled" : "timed out"}); ` +
                `camera fov ${fov.toFixed(4)} rad = ${(fov * RAD_TO_DEG).toFixed(2)} deg, ` +
                `aspect ${this.camera.aspect.toFixed(4)}; ` +
                `camera in root-local cm (${local.x.toFixed(1)}, ${local.y.toFixed(1)}, ${local.z.toFixed(1)})`
        );
    }
}
