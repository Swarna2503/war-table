/**
 * Proves the decoration in WarTableDetail never changes what any clue can see.
 * For each round it computes every clue's visible fraction from the start zone (cube corners,
 * edges and centre, +-8 cm) and from 15, 22 and 30 cm to either side, once with the plain
 * scenery and once with all the round's decoration added as blockers. The two must be equal.
 *
 * Run: npx esbuild tools/check-detail-visibility.ts --bundle --platform=node --outfile=/tmp/chk.cjs && node /tmp/chk.cjs
 */
import { EYES } from "../Assets/Scripts/WarTableLayout";
import type { Solid } from "../Assets/Scripts/WarTableLayout";
import { ROUND_SETS } from "../Assets/Scripts/WarTableRoundSets";
import { computeBonusVisibility, computeClueVisibility } from "../Assets/Scripts/WarTableVisibility";
import { backdrop, sideProps, FIRE_FOOT, FLAME_TONGUES, ROUND_DECOR } from "../Assets/Scripts/WarTableDetail";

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

let worst = 0;
let startMax = 0;
let sideMin: { [id: string]: number } = {};
for (let r = 0; r < ROUND_SETS.length; r++) {
    const set = ROUND_SETS[r];
    const decor = ROUND_DECOR[r];
    const extra: Solid[] = [];
    decor.ground.concat(decor.shadows).forEach((c) => extra.push(c.solid));
    // The dress plates lie 0.02 cm on the figures' own skin, so they are not blockers of their own figure.
    decor.pieces.filter((p) => p.id.indexOf("_dress_") < 0).forEach((p) => p.solids.forEach((c) => extra.push(c.solid)));
    // The far-edge backdrop and the side props must not change any sight line either.
    backdrop().concat(sideProps()).forEach((c) => extra.push(c.solid));
    if (r === 0) FLAME_TONGUES.forEach((t) => t.solids.forEach((c) => extra.push(shift(c.solid, FIRE_FOOT.x, FIRE_FOOT.y, FIRE_FOOT.z))));
    for (const eye of eyes) {
        const a = computeClueVisibility(eye, set, []);
        const b = computeClueVisibility(eye, set, extra);
        for (let i = 0; i < a.length; i++) {
            // The camp fire is decoration (not evidence); its own animated flames and stone ring lie on it.
            if (a[i].id === "r1_campFire") continue;
            const d = Math.abs(a[i].fraction - b[i].fraction);
            if (d > worst) worst = d;
            if (d > 1e-9) console.log(`DIFF round ${r + 1} ${a[i].id} from ${eye.name}: ${a[i].fraction.toFixed(4)} -> ${b[i].fraction.toFixed(4)}`);
            if (eye.zone) startMax = Math.max(startMax, b[i].fraction);
            else sideMin[`r${r + 1} ${a[i].id} ${eye.name}`] = b[i].fraction;
        }
        if (set.bonus) {
            const ba = computeBonusVisibility(eye, set, []);
            const bb = computeBonusVisibility(eye, set, extra);
            if (Math.abs(ba - bb) > 1e-9) console.log(`DIFF round ${r + 1} saboteur from ${eye.name}: ${ba.toFixed(4)} -> ${bb.toFixed(4)}`);
            worst = Math.max(worst, Math.abs(ba - bb));
        }
    }
}
console.log(`largest change in any visible fraction: ${worst}`);
console.log(`most any clue (not the fire) is seen from the 27 start-zone eyes: ${startMax.toFixed(4)}`);
console.log(worst <= 1e-9 ? "PASS: decoration changes no clue's visibility" : "FAIL");
