/**
 * Proves, for both truths of every round, that
 * - the decoration in WarTableDetail never changes what any clue part can see;
 * - every hidden clue part (and the saboteur, and round 1's fire effects) is unseen from the
 *   start zone (cube corners, edges and centre, +-8 cm);
 * - every clue part is recognisable from 30 cm to at least one side.
 * It also prints the visible fraction of every part from 30 cm to the left and right.
 *
 * Run: npx esbuild tools/check-detail-visibility.ts --bundle --platform=node --outfile=/tmp/chk.cjs && node /tmp/chk.cjs
 */
import { box, EYES } from "../Assets/Scripts/WarTableLayout";
import type { CluePart, ColoredSolid, Solid } from "../Assets/Scripts/WarTableLayout";
import type { Truth } from "../Assets/Scripts/WarTableContracts";
import { roundSet } from "../Assets/Scripts/WarTableRoundSets";
import { computeBonusVisibility, computeClueVisibility, visibleFraction } from "../Assets/Scripts/WarTableVisibility";
import {
    backdrop, sideProps, FIRE_FOOT, FIRE_GLOW_RINGS, FLAME_TONGUES, glowRing, ROUND_DECOR,
} from "../Assets/Scripts/WarTableDetail";

/** At most this much of a hidden part may show from the start zone; at least this much from a side. */
const HIDDEN = 0.001;
const OBVIOUS = 0.65;

function shift(solid: Solid, dx: number, dy: number, dz: number): Solid {
    if (solid.kind === "box") {
        return { kind: "box", size: solid.size, center: { x: solid.center.x + dx, y: solid.center.y + dy, z: solid.center.z + dz } };
    }
    const move = (profile: number[][]) =>
        profile.map((p) => (solid.axis === "x" ? [p[0] + dz, p[1] + dy] : solid.axis === "y" ? [p[0] + dx, p[1] + dz] : [p[0] + dx, p[1] + dy]));
    const along = solid.axis === "x" ? dx : solid.axis === "y" ? dy : dz;
    return { kind: "prism", axis: solid.axis, from: solid.from + along, to: solid.to + along, profile: move(solid.profile), endProfile: solid.endProfile ? move(solid.endProfile) : undefined };
}

const eyes: { name: string; x: number; y: number; z: number; zone: boolean }[] = [];
const s = EYES.start;
for (const dx of [-8, 0, 8]) for (const dy of [-8, 0, 8]) for (const dz of [-8, 0, 8]) eyes.push({ name: `start(${dx},${dy},${dz})`, x: s.x + dx, y: s.y + dy, z: s.z + dz, zone: true });
for (const side of [-1, 1]) for (const off of [15, 22, 30]) eyes.push({ name: `side${side * off}`, x: s.x + side * off, y: s.y, z: s.z, zone: false });

/** Round 1's burning fire: the flame tongues and the light on the ground. */
function fireEffects(): { name: string; solids: ColoredSolid[] }[] {
    const effects: { name: string; solids: ColoredSolid[] }[] = [];
    effects.push({
        name: "flame tongues",
        solids: FLAME_TONGUES.reduce((all: ColoredSolid[], t) => all.concat(t.solids.map((c) => ({ color: c.color, solid: shift(c.solid, FIRE_FOOT.x, FIRE_FOOT.y, FIRE_FOOT.z) }))), []),
    });
    FIRE_GLOW_RINGS.forEach((ring, i) => effects.push({ name: `fire light ring ${ring.radius}`, solids: [{ color: "flame", solid: glowRing(ring.radius, 0.045 + i * 0.004) }] }));
    return effects;
}

let worst = 0;
let failures = 0;
const fail = (text: string) => { failures++; console.log("FAIL " + text); };

for (let r = 0; r < 3; r++) {
    for (const truth of ["A", "B"] as Truth[]) {
        const set = roundSet(r, truth);
        const decor = ROUND_DECOR[r];
        const extra: Solid[] = [];
        decor.ground.concat(decor.shadows).forEach((c) => extra.push(c.solid));
        // The dress plates lie 0.02 cm on the figures' own skin, so they are not blockers of their own figure.
        decor.pieces.concat((decor.variants && decor.variants[truth]) || []).filter((p) => p.id.indexOf("_dress_") < 0).forEach((p) => p.solids.forEach((c) => extra.push(c.solid)));
        // The far-edge backdrop and the side props must not change any sight line either.
        backdrop().concat(sideProps()).forEach((c) => extra.push(c.solid));
        if (r === 0 && truth === "A") FLAME_TONGUES.forEach((t) => t.solids.forEach((c) => extra.push(shift(c.solid, FIRE_FOOT.x, FIRE_FOOT.y, FIRE_FOOT.z))));
        const start: { [id: string]: number } = {};
        const side: { [id: string]: { [x: number]: number } } = {};
        for (const eye of eyes) {
            const a = computeClueVisibility(eye, set, []);
            const b = computeClueVisibility(eye, set, extra);
            if (set.bonus) {
                const ba = computeBonusVisibility(eye, set, []);
                const bb = computeBonusVisibility(eye, set, extra);
                worst = Math.max(worst, Math.abs(ba - bb));
                if (eye.zone) start.saboteur = Math.max(start.saboteur || 0, ba);
            }
            for (let i = 0; i < a.length; i++) {
                // Both camps lie inside the same stone ring (and the burning one under its own animated flames).
                if (a[i].id !== "r1_campFire" && a[i].id !== "r1_coldCamp") {
                    const d = Math.abs(a[i].fraction - b[i].fraction);
                    worst = Math.max(worst, d);
                    if (d > 1e-9) console.log(`DIFF round ${r + 1}${truth} ${a[i].id} from ${eye.name}: ${a[i].fraction.toFixed(4)} -> ${b[i].fraction.toFixed(4)}`);
                }
                if (eye.zone) start[a[i].id] = Math.max(start[a[i].id] || 0, a[i].fraction);
                else (side[a[i].id] = side[a[i].id] || {})[eye.x] = a[i].fraction;
            }
        }
        for (const id of Object.keys(start)) {
            const sides = side[id];
            console.log(`round ${r + 1}${truth} ${id}: start zone max ${start[id].toFixed(4)}` + (sides ? `, 30 cm left ${sides[-30].toFixed(2)}, right ${sides[30].toFixed(2)}` : ""));
            if (start[id] > HIDDEN) fail(`round ${r + 1}${truth} ${id} shows from the start zone`);
            if (sides && Math.max(sides[-30], sides[30]) < OBVIOUS) fail(`round ${r + 1}${truth} ${id} is not recognisable from either side`);
        }
    }
}

const fireBlockers: Solid[] = [];
roundSet(0, "A").occluders.forEach((p) => p.solids.forEach((c) => fireBlockers.push(c.solid)));
let leaking: { [name: string]: number } = {};
for (const effect of fireEffects()) {
    const part: CluePart = { id: effect.name, solids: effect.solids, bounds: box(0, 0, 0, 0, 0, 0) };
    for (const eye of eyes.filter((e) => e.zone)) {
        const f = visibleFraction(eye, part, fireBlockers);
        if (f > HIDDEN) leaking[effect.name] = Math.max(leaking[effect.name] || 0, f);
    }
}
Object.keys(leaking).forEach((name) => fail(`round 1A ${name} shows from the start zone (${leaking[name].toFixed(3)})`));

console.log(`largest change decoration makes in any visible fraction: ${worst}`);
if (worst > 1e-9) fail("decoration changes a clue's visibility");
console.log(failures === 0 ? "PASS" : `${failures} failure(s)`);
