/**
 * WarTableStatusFollow
 * Owns: keeping the small status line at the top edge of the user's view, upright and
 *   facing the user (yaw only). It eases toward its spot with an exponential filter, so it
 *   glides rather than jitters, and it never trails the ideal spot by more than a few
 *   degrees, so it can never slip out of the view.
 * Inputs: the camera and the object to move.
 * Must not: show or hide it, or know about game phases.
 */
import { STATUS_FOLLOW } from "./WarTableLayout";

const DEG = Math.PI / 180;
/** Looking nearly straight up or down, the heading is unreliable, so the last one holds. */
const STEEP_LOOK = 0.98;

export class WarTableStatusFollow {
    private readonly cameraTransform: Transform;
    private bearing = 0;
    private elevation = 0;
    private started = false;

    constructor(
        private readonly camera: Camera,
        private readonly object: SceneObject,
        private readonly halfHeightCm: number
    ) {
        this.cameraTransform = camera.getTransform();
    }

    update(dt: number): void {
        const look = this.cameraTransform.forward.uniformScale(-1);
        const pitch = Math.asin(Math.max(-1, Math.min(1, look.y)));
        const heading = Math.abs(look.y) > STEEP_LOOK ? this.bearing : Math.atan2(look.x, look.z);

        // Centre of the line so that its top sits just under the top edge of the view.
        const topAngle = Math.atan(STATUS_FOLLOW.topFraction * Math.tan(this.camera.fov / 2));
        const idealElevation = pitch + topAngle - Math.atan(this.halfHeightCm / STATUS_FOLLOW.distanceCm);

        if (!this.started) {
            this.bearing = heading;
            this.elevation = idealElevation;
            this.started = true;
        } else {
            const step = 1 - Math.exp(-STATUS_FOLLOW.rate * dt);
            this.bearing += wrap(heading - this.bearing) * step;
            this.elevation += (idealElevation - this.elevation) * step;
        }

        // Lagging is smooth, but never so far that the line leaves the view.
        const lag = STATUS_FOLLOW.maxLagDeg * DEG;
        this.bearing = heading - clamp(wrap(heading - this.bearing), -lag, lag);
        // Only ever below the ideal spot, never above: that spot already touches the top edge.
        this.elevation = idealElevation - clamp(idealElevation - this.elevation, 0, lag);

        const flat = Math.cos(this.elevation) * STATUS_FOLLOW.distanceCm;
        const transform = this.object.getTransform();
        transform.setWorldPosition(
            this.cameraTransform
                .getWorldPosition()
                .add(
                    new vec3(
                        Math.sin(this.bearing) * flat,
                        Math.sin(this.elevation) * STATUS_FOLLOW.distanceCm,
                        Math.cos(this.bearing) * flat
                    )
                )
        );
        // Upright, turned back toward the user: +Z points at them.
        transform.setWorldRotation(quat.angleAxis(this.bearing + Math.PI, vec3.up()));
    }
}

function wrap(angle: number): number {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}
