/**
 * WarTableViewFollow
 * Owns: showing a group of UI surfaces centred in the user's current view, about
 *   1 m away and facing them. The group is placed once when shown and stays
 *   still; once any part of it leaves the view it moves smoothly toward the
 *   centre until all of it is on screen again.
 * Inputs: the camera.
 * Must not: show or hide content, or know about game phases.
 */
import { Vec3Like } from "./WarTableContracts";
import { VIEW_FOLLOW } from "./WarTableLayout";

/** One surface and its offset in the plane facing the user (cm, x right, y up). */
export interface ViewMember {
    object: SceneObject;
    offset: Vec3Like;
}

/** Closer to straight up or down than this, the camera's own up keeps the facing stable. */
const STEEP_VIEW = 0.98;

export class WarTableViewFollow {
    private readonly cameraTransform: Transform;
    private members: ViewMember[] = [];
    private extent: Vec3Like = { x: 0, y: 0, z: 0 };
    private centre: vec3 = vec3.zero();
    private rotation: quat = quat.quatIdentity();
    private following = false;

    constructor(private readonly camera: Camera) {
        this.cameraTransform = camera.getTransform();
    }

    /**
     * Places the group in front of the current view; `extent` is its half width
     * and half height in cm. An empty group clears it.
     */
    show(members: ViewMember[], extent: Vec3Like): void {
        this.members = members;
        this.extent = extent;
        this.following = false;
        if (members.length === 0) {
            return;
        }
        this.centre = this.targetCentre();
        this.rotation = this.targetRotation();
        this.apply();
    }

    update(dt: number): void {
        if (this.members.length === 0) {
            return;
        }
        if (!this.following && !this.fits(VIEW_FOLLOW.leaveFraction)) {
            this.following = true;
        }
        if (this.following) {
            this.stepToView(dt);
        }
        // Every frame, because the table billboard also turns a borrowed surface.
        this.apply();
    }

    private stepToView(dt: number): void {
        const facing = this.targetRotation();
        const step = 1 - Math.exp(-VIEW_FOLLOW.rate * dt);
        this.centre = vec3.lerp(this.centre, this.targetCentre(), step);
        this.rotation = quat.slerp(this.rotation, facing, step);
        const turnLeft = quat.angleBetween(this.rotation, facing) * (180 / Math.PI);
        if (turnLeft < VIEW_FOLLOW.arriveAngleDeg && this.fits(VIEW_FOLLOW.arriveFraction)) {
            this.following = false;
        }
    }

    private targetCentre(): vec3 {
        // A camera looks along its -Z axis, so `forward` points back at the viewer.
        return this.cameraTransform
            .getWorldPosition()
            .sub(this.cameraTransform.forward.uniformScale(VIEW_FOLLOW.distanceCm));
    }

    private targetRotation(): quat {
        const back = this.cameraTransform.forward;
        const up = Math.abs(back.y) > STEEP_VIEW ? this.cameraTransform.up : vec3.up();
        return quat.lookAt(back, up);
    }

    /** True when all four corners of the group are within `fraction` of the half view. */
    private fits(fraction: number): boolean {
        const toCamera = this.cameraTransform.getInvertedWorldTransform();
        const tanHalf = Math.tan(this.camera.fov / 2);
        for (let i = 0; i < 4; i++) {
            const corner = new vec3(i % 2 === 0 ? -this.extent.x : this.extent.x, i < 2 ? -this.extent.y : this.extent.y, 0);
            const local = toCamera.multiplyPoint(this.centre.add(this.rotation.multiplyVec3(corner)));
            const halfHeight = -local.z * tanHalf;
            if (
                halfHeight <= 0 ||
                Math.abs(local.x) > fraction * halfHeight * this.camera.aspect ||
                Math.abs(local.y) > fraction * halfHeight
            ) {
                return false;
            }
        }
        return true;
    }

    private apply(): void {
        for (let i = 0; i < this.members.length; i++) {
            const offset = this.members[i].offset;
            const transform = this.members[i].object.getTransform();
            transform.setWorldPosition(
                this.centre.add(this.rotation.multiplyVec3(new vec3(offset.x, offset.y, offset.z)))
            );
            transform.setWorldRotation(this.rotation);
        }
    }
}
