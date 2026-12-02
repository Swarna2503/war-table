/**
 * WarTableViewFollow
 * Owns: showing a group of UI surfaces about 1 m away, facing the user, in the
 *   upper part of the view: ahead of the user sideways, and just above the board's
 *   skyline so it covers neither board nor generals. A group stays still until
 *   the head has turned well away from it, then moves smoothly, and never moves
 *   while an interactor is aiming at it. Looking down at the board never pulls a
 *   group down over it; a group that had to appear low, because the user was
 *   looking down, lifts clear of the board as soon as there is room for it.
 * Inputs: the camera and the board's skyline in world space.
 * Must not: show or hide content, or know about game phases.
 */
import { InteractorInputType } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { InteractionManager } from "InteractionKit.lspkg/Core/InteractionManager/InteractionManager";
import { Vec3Like } from "./WarTableContracts";
import { VIEW_FOLLOW } from "./WarTableLayout";

/** One surface and its offset in the plane facing the user (cm, x right, y up). */
export interface ViewMember {
    object: SceneObject;
    offset: Vec3Like;
}

const DEG = Math.PI / 180;
/** Elevations stay short of straight up or down, where facing becomes unstable. */
const STEEPEST = 75 * DEG;
/** Skyline points further than this to either side of the view do not constrain it. */
const SKYLINE_BEARING = 45 * DEG;

export class WarTableViewFollow {
    private readonly cameraTransform: Transform;
    private members: ViewMember[] = [];
    private extent: Vec3Like = { x: 0, y: 0, z: 0 };
    private centre: vec3 = vec3.zero();
    private rotation: quat = quat.quatIdentity();
    private following = false;
    /** True while a group sits over the board because it had to appear low. */
    private low = false;
    /** View pitch when the group was last placed or arrived (radians, up positive). */
    private settledPitch = 0;

    constructor(
        private readonly camera: Camera,
        private readonly skyline: () => vec3[]
    ) {
        this.cameraTransform = camera.getTransform();
    }

    /**
     * Places a group; `extent` is its half width and half height in cm. An empty
     * group clears it. A group that replaces one the user is still facing appears
     * in the same direction, so a head turned toward a button does not drag it.
     */
    show(members: ViewMember[], extent: Vec3Like, force: boolean = false): void {
        const keepBearing =
            !force && this.members.length > 0 && members.length > 0 && Math.abs(this.turnFromGroup()) < VIEW_FOLLOW.turnDeg * DEG
                ? this.bearingTo(this.centre)
                : null;
        this.members = members;
        this.extent = extent;
        this.following = false;
        if (members.length === 0) {
            return;
        }
        const bearing = keepBearing !== null ? keepBearing : this.viewBearing();
        // At appearance the whole group is kept inside the view.
        this.centre = this.slot(bearing, true);
        this.low = this.elevationOf(this.centre) < this.clearElevation(bearing) - VIEW_FOLLOW.arriveDeg * DEG;
        this.rotation = this.facing(this.centre);
        this.settledPitch = this.viewPitch();
        this.apply();
    }

    /** Puts the current group back in front of the camera as it is now (after the board was re-placed). */
    reanchor(): void {
        if (this.members.length > 0) {
            this.show(this.members, this.extent, true);
        }
    }

    update(dt: number): void {
        if (this.members.length === 0) {
            return;
        }
        if (!this.isAimedAt()) {
            if (this.hasTurnedAway() || (this.low && this.canLift())) {
                this.following = true;
                this.low = false;
            }
            if (this.following) {
                this.stepToView(dt);
            }
        }
        // Every frame, because the table billboard also turns a borrowed surface.
        this.apply();
    }

    /**
     * Turned well to either side or raised well above where the group settled; or
     * lowered again by as much while the group still sits higher than it needs to.
     */
    private hasTurnedAway(): boolean {
        const limit = VIEW_FOLLOW.turnDeg * DEG;
        const rise = this.viewPitch() - this.settledPitch;
        if (Math.abs(this.turnFromGroup()) > limit || rise > limit) {
            return true;
        }
        if (-rise <= limit) {
            return false;
        }
        const excess = this.elevationOf(this.centre) - this.elevationOf(this.slot(this.viewBearing(), false));
        return excess > VIEW_FOLLOW.settleDeg * DEG;
    }

    private elevationOf(target: vec3): number {
        const to = target.sub(this.cameraTransform.getWorldPosition()).normalize();
        return Math.asin(Math.max(-1, Math.min(1, to.y)));
    }

    /** True when the group's place clear of the board is now wholly inside the view. */
    private canLift(): boolean {
        return this.clearElevation(this.viewBearing()) <= this.highestInView();
    }

    /** Lowest elevation of the group's centre that clears the board. */
    private clearElevation(bearing: number): number {
        return this.boardTop(bearing) + VIEW_FOLLOW.boardGapDeg * DEG + this.halfAngle();
    }

    /** Highest elevation of the group's centre that keeps all of it in the view. */
    private highestInView(): number {
        const top = Math.atan(VIEW_FOLLOW.topFraction * Math.tan(this.camera.fov / 2));
        return this.viewPitch() + top - this.halfAngle();
    }

    private halfAngle(): number {
        return Math.atan(this.extent.y / VIEW_FOLLOW.distanceCm);
    }

    private stepToView(dt: number): void {
        const eye = this.cameraTransform.getWorldPosition();
        const target = this.slot(this.viewBearing(), false);
        const step = 1 - Math.exp(-VIEW_FOLLOW.rate * dt);
        // Swing around the user rather than cutting across, so the distance holds.
        const from = this.centre.sub(eye);
        const to = target.sub(eye);
        const direction = vec3.slerp(from.normalize(), to.normalize(), step);
        const distance = from.length + (to.length - from.length) * step;
        this.centre = eye.add(direction.normalize().uniformScale(distance));
        this.rotation = quat.slerp(this.rotation, this.facing(this.centre), step);
        const off = this.centre.sub(eye).normalize().angleTo(to.normalize());
        if (off < VIEW_FOLLOW.arriveDeg * DEG) {
            this.following = false;
            this.settledPitch = this.viewPitch();
        }
    }

    /**
     * Centre of the group along a horizontal bearing: no lower than the middle of
     * the view and clear above the board. `keepInView` also caps it below the top
     * edge of the view.
     */
    private slot(bearing: number, keepInView: boolean): vec3 {
        let elevation = Math.max(this.viewPitch(), this.clearElevation(bearing));
        if (keepInView) {
            elevation = Math.min(elevation, this.highestInView());
        }
        elevation = Math.max(-STEEPEST, Math.min(STEEPEST, elevation));
        const flat = Math.cos(elevation) * VIEW_FOLLOW.distanceCm;
        return this.cameraTransform
            .getWorldPosition()
            .add(
                new vec3(
                    Math.sin(bearing) * flat,
                    Math.sin(elevation) * VIEW_FOLLOW.distanceCm,
                    Math.cos(bearing) * flat
                )
            );
    }

    /** Highest elevation of the board near the given bearing, as seen from the eye. */
    private boardTop(bearing: number): number {
        const eye = this.cameraTransform.getWorldPosition();
        const points = this.skyline();
        let top = -STEEPEST;
        for (let i = 0; i < points.length; i++) {
            const to = points[i].sub(eye);
            if (Math.abs(wrap(Math.atan2(to.x, to.z) - bearing)) < SKYLINE_BEARING) {
                top = Math.max(top, Math.atan2(to.y, Math.sqrt(to.x * to.x + to.z * to.z)));
            }
        }
        return top;
    }

    /** A camera looks along its -Z axis, so `forward` points back at the viewer. */
    private viewDirection(): vec3 {
        return this.cameraTransform.forward.uniformScale(-1);
    }

    private viewPitch(): number {
        return Math.asin(Math.max(-1, Math.min(1, this.viewDirection().y)));
    }

    /** Horizontal direction the user faces; the head's up axis stands in when looking straight down or up. */
    private viewBearing(): number {
        let ahead = this.viewDirection();
        if (Math.abs(ahead.y) > 0.98) {
            ahead = this.cameraTransform.up.uniformScale(ahead.y < 0 ? 1 : -1);
        }
        return Math.atan2(ahead.x, ahead.z);
    }

    private bearingTo(target: vec3): number {
        const to = target.sub(this.cameraTransform.getWorldPosition());
        return Math.atan2(to.x, to.z);
    }

    /** How far the head is turned sideways from the group (radians). */
    private turnFromGroup(): number {
        return wrap(this.bearingTo(this.centre) - this.viewBearing());
    }

    private facing(centre: vec3): quat {
        const back = this.cameraTransform.getWorldPosition().sub(centre).normalize();
        return quat.lookAt(back, vec3.up());
    }

    /** True while any interactor targets a member or points at the group's rectangle. */
    private isAimedAt(): boolean {
        const interactors = InteractionManager.getInstance().getInteractorsByType(InteractorInputType.All);
        for (let i = 0; i < interactors.length; i++) {
            const interactor = interactors[i];
            if (!interactor.isActive()) {
                continue;
            }
            const target = interactor.currentInteractable;
            if (target && !isNull(target.sceneObject) && this.isMember(target.sceneObject)) {
                return true;
            }
            const start = interactor.startPoint;
            const direction = interactor.direction;
            if (interactor.isTargeting() && start && direction && this.rayHits(start, direction)) {
                return true;
            }
        }
        return false;
    }

    private isMember(object: SceneObject): boolean {
        let current: SceneObject | null = object;
        while (current) {
            for (let i = 0; i < this.members.length; i++) {
                if (this.members[i].object === current) {
                    return current.isEnabledInHierarchy && object.isEnabledInHierarchy;
                }
            }
            current = current.hasParent() ? current.getParent() : null;
        }
        return false;
    }

    private rayHits(start: vec3, direction: vec3): boolean {
        const normal = this.rotation.multiplyVec3(new vec3(0, 0, 1));
        const closing = direction.dot(normal);
        if (Math.abs(closing) < 0.0001) {
            return false;
        }
        const along = this.centre.sub(start).dot(normal) / closing;
        if (along < 0) {
            return false;
        }
        const local = this.rotation.invert().multiplyVec3(start.add(direction.uniformScale(along)).sub(this.centre));
        return (
            Math.abs(local.x) <= this.extent.x + VIEW_FOLLOW.aimMarginCm &&
            Math.abs(local.y) <= this.extent.y + VIEW_FOLLOW.aimMarginCm
        );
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

/** An angle folded into -PI..PI. */
function wrap(angle: number): number {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
}
