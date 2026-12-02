/**
 * WarTableLiving
 * Owns: the board's idle motion - soldiers shifting their weight at different times, the
 *   generals slowly turning their heads, the two flags waving, the camp fire's flames,
 *   soft light and smoke, and the river's ripples.
 * Inputs: the scene builder's LivingParts.
 * Must not: move anything that the army, the clues or the UI own (soldiers move only inside their
 *   own Body child, a few millimetres and a few degrees), hold game rules, or allocate per frame
 *   beyond a few small vectors.
 */
import { FIRE_GLOW_RINGS, RIPPLE_RANGE, SMOKE_RISE, SMOKE_START } from "./WarTableDetail";
import { LivingParts, WarTableSceneBuilder } from "./WarTableSceneBuilder";

const SMOKE_SECONDS = 3.4;
const TAU = Math.PI * 2;

function smooth(a: number, b: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
}

export class WarTableLiving {
    private readonly parts: LivingParts;
    private time = 0;

    constructor(private readonly board: WarTableSceneBuilder) {
        this.parts = board.getLivingParts();
    }

    update(dt: number): void {
        this.time += Math.min(dt, 0.1);
        const t = this.time;
        this.soldiers(t);
        this.generals(t);
        this.flags(t);
        this.fire(t);
        this.ripples(t);
    }

    /** Each soldier shifts now and then, at its own moments: a slight turn, a lean and a breath. */
    private soldiers(t: number): void {
        const bodies = this.parts.soldierBodies;
        for (let i = 0; i < bodies.length; i++) {
            const phase = i * 2.399;
            // Rare, soft bursts of fidgeting, different for every soldier.
            const burst = smooth(0.35, 0.9, 0.5 + 0.5 * Math.sin(t * (0.23 + (i % 5) * 0.031) + phase));
            const swing = Math.sin(t * 1.1 + phase);
            const transform = bodies[i].getTransform();
            transform.setLocalRotation(
                quat.angleAxis(burst * swing * 0.05, vec3.up()).multiply(quat.angleAxis(burst * Math.sin(t * 0.8 + phase * 1.7) * 0.025, vec3.forward()))
            );
            transform.setLocalPosition(new vec3(burst * swing * 0.06, 0, 0));
            transform.setLocalScale(new vec3(1, 1 + 0.008 * Math.sin(t * 1.7 + phase), 1));
        }
    }

    /** Heads sweep slowly to one side and back, the two generals out of step. */
    private generals(t: number): void {
        const heads = this.parts.generalHeads;
        for (let i = 0; i < heads.length; i++) {
            const phase = i * 2.1;
            const yaw = 0.55 * Math.sin(t * 0.21 + phase) * (0.65 + 0.35 * Math.sin(t * 0.07 + phase * 3));
            heads[i].getTransform().setLocalRotation(quat.angleAxis(yaw, vec3.up()));
        }
    }

    /** Each cloth segment turns a little more than the one before it, so a wave runs to the tip. */
    private flags(t: number): void {
        const flags = this.parts.flags;
        for (let f = 0; f < flags.length; f++) {
            const segments = flags[f];
            for (let k = 0; k < segments.length; k++) {
                const yaw = (0.22 + 0.16 * k) * Math.sin(t * 3.1 - k * 1.15 + f * 1.9);
                const roll = 0.04 * Math.sin(t * 2.3 - k * 0.9 + f);
                segments[k]
                    .getTransform()
                    .setLocalRotation(quat.angleAxis(yaw, vec3.up()).multiply(quat.angleAxis(roll, vec3.forward())));
            }
        }
    }

    private fire(t: number): void {
        const flames = this.parts.flames;
        for (let i = 0; i < flames.length; i++) {
            const flame = flames[i];
            const a = 0.5 + 0.5 * Math.sin(t * flame.speed + flame.phase);
            const b = 0.5 + 0.5 * Math.sin(t * flame.speed * 1.73 + flame.phase * 2);
            const height = 0.72 + 0.3 * a * (0.7 + 0.3 * b);
            const transform = flame.object.getTransform();
            transform.setLocalScale(new vec3(1 + 0.08 * (b - 0.5), height, 1));
            transform.setLocalRotation(quat.angleAxis(0.07 * Math.sin(t * flame.speed * 0.6 + flame.phase), vec3.forward()));
        }

        const flicker = 0.86 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 12.9 + 1.3) + 0.04 * Math.sin(t * 3.1);
        for (let i = 0; i < this.parts.fireGlow.length; i++) {
            this.board.setGlow(this.parts.fireGlow[i], FIRE_GLOW_RINGS[i].alpha * flicker);
        }

        const smoke = this.parts.smoke;
        for (let i = 0; i < smoke.length; i++) {
            const u = ((t + (i * SMOKE_SECONDS) / smoke.length) % SMOKE_SECONDS) / SMOKE_SECONDS;
            const transform = smoke[i].object.getTransform();
            // Rises, drifts away from the red soldier (toward -x), swells and thins out.
            transform.setLocalPosition(
                new vec3(
                    SMOKE_START.x - u * 1.6 + 0.2 * Math.sin(u * TAU + i),
                    SMOKE_START.y + u * SMOKE_RISE,
                    SMOKE_START.z + 0.15 * Math.sin(i + u * 4)
                )
            );
            const size = 0.8 + u * 2.4;
            transform.setLocalScale(new vec3(size, size, size));
            transform.setLocalRotation(quat.angleAxis(u * 2 + i, vec3.up()));
            this.board.setGlow(smoke[i].glow, 0.34 * Math.sin(Math.PI * u) * (1 - 0.35 * u));
        }
    }

    /** Ripple streaks slide toward the user and thin out at both ends. */
    private ripples(t: number): void {
        const lo = RIPPLE_RANGE[0];
        const span = RIPPLE_RANGE[1] - RIPPLE_RANGE[0];
        const ripples = this.parts.ripples;
        for (let i = 0; i < ripples.length; i++) {
            const ripple = ripples[i];
            const along = (((ripple.z0 - lo + t * ripple.speed) % span) + span) % span;
            const transform = ripple.object.getTransform();
            transform.setLocalPosition(new vec3(ripple.x + 0.12 * Math.sin(t * 0.7 + i), 0.15, lo + along));
            const fade = Math.max(0.001, Math.sin((Math.PI * along) / span));
            transform.setLocalScale(new vec3(Math.min(1, fade * 3), 1, 1));
        }
    }
}
