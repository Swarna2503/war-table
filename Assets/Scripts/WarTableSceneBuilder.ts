/**
 * WarTableSceneBuilder
 * Owns: building all board geometry from WarTableLayout and WarTableRoundSets
 *   with MeshBuilder, baked per-face shading, showing only the current round set
 *   and posing its collapsing pieces.
 * Inputs: unlit base material and the five team / terrain colours.
 * Must not: define geometry or positions of its own, hold game rules or move
 *   soldiers. No black or very dark colours: the display is additive.
 */
import { TargetingMode } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { GeneralId, BoardPort, HazardPort, LOG_PREFIX, Story, Truth, UnitHandle, Vec3Like } from "./WarTableContracts";
import {
    AMBUSH_SLOTS,
    ARMY_SLOTS,
    ArmySlot,
    Collapse,
    BoxSolid,
    CluePart,
    ColoredSolid,
    ColorKey,
    Face,
    FIXED_COLORS,
    GENERAL_BODY_PARTS,
    GENERAL_HEAD_PARTS,
    GENERAL_HEAD_PIVOT,
    GENERALS,
    Piece,
    RoundSet,
    SOLDIER_PARTS,
    solidFaces,
    Swing,
    swingPoint,
    TABLETOP,
    TABLETOP_NAME,
    TICK,
} from "./WarTableLayout";
import { ROUND_SCENES, roundSet } from "./WarTableRoundSets";
import {
    FIRE_FOOT,
    FIRE_GLOW_RGB,
    FIRE_GLOW_RINGS,
    FLAG_POLE,
    FLAG_SEGMENT_WIDTH,
    FLAG_SEGMENTS,
    FLAG_SLOTS,
    FLAME_TONGUES,
    flagSegment,
    GENERAL_SHADOW,
    glowRing,
    RIPPLES,
    ROUND_DECOR,
    SOLDIER_SHADOW,
    tableEdge,
    backdrop,
    sideProps,
} from "./WarTableDetail";
import { box } from "./WarTableLayout";

/** A translucent piece (soft light) whose strength is set every frame by the idle motion. */
export interface GlowHandle {
    material: Material;
    rgb: number[];
}

/** Everything the idle motion drives: built once with the board. */
export interface LivingParts {
    soldierBodies: SceneObject[];
    generalHeads: SceneObject[];
    /** Each flag's cloth segments, hinge to tip; every segment hangs from the one before. */
    flags: SceneObject[][];
    flames: { object: SceneObject; phase: number; speed: number }[];
    fireGlow: GlowHandle[];
    ripples: { object: SceneObject; x: number; z0: number; length: number; speed: number }[];
}

/** Surface textures: greyscale detail that multiplies the colour. requireAsset needs literal paths. */
const TEXTURES: { [name: string]: Texture | null } = {
    fabric: loadAsset<Texture>(() => requireAsset("../Textures/tex_fabric.png") as Texture),
    rock: loadAsset<Texture>(() => requireAsset("../Textures/tex_rock.png") as Texture),
    grass: loadAsset<Texture>(() => requireAsset("../Textures/tex_grass.png") as Texture),
    wood: loadAsset<Texture>(() => requireAsset("../Textures/tex_wood.png") as Texture),
    dirt: loadAsset<Texture>(() => requireAsset("../Textures/tex_dirt.png") as Texture),
    water: loadAsset<Texture>(() => requireAsset("../Textures/tex_water.png") as Texture),
};
const TEXTURED_MATERIAL: Material | null = loadAsset<Material>(() => requireAsset("../Materials/WarTableTextured.mat") as Material);

/** How many cm one texture tile covers, per colour. */
const TEXTURE_OF: { [color: string]: { name: string; tileCm: number } } = {
    tent: { name: "fabric", tileCm: 2.2 },
    tentShade: { name: "fabric", tileCm: 2.2 },
    rock: { name: "rock", tileCm: 5 },
    stone: { name: "rock", tileCm: 4 },
    grass: { name: "grass", tileCm: 3.5 },
    grassTop: { name: "grass", tileCm: 3.5 },
    meadow: { name: "grass", tileCm: 4 },
    wood: { name: "wood", tileCm: 3 },
    plank: { name: "wood", tileCm: 3 },
    woodDark: { name: "wood", tileCm: 3 },
    freshWood: { name: "wood", tileCm: 3 },
    pole: { name: "wood", tileCm: 3 },
    dirt: { name: "dirt", tileCm: 4 },
    dirtLight: { name: "dirt", tileCm: 4 },
    water: { name: "water", tileCm: 6 },
    waterMid: { name: "water", tileCm: 6 },
    waterDeep: { name: "water", tileCm: 6 },
};

function loadAsset<T>(load: () => T): T | null {
    try {
        return load() || null;
    } catch (error) {
        print(LOG_PREFIX + " asset missing: " + error);
        return null;
    }
}

/** A colour key that names a concrete colour; what "team" resolves to. */
type OwnerKey = Exclude<ColorKey, "team">;

/** Faces that end up with the same final colour and therefore share one mesh. */
interface FaceBatch {
    rgb: number[];
    faces: Face[];
    texture: string;
    tileCm: number;
}

/** Owner used by pieces that belong to no side. */
const NEUTRAL_OWNER: OwnerKey = "trim";

/** Unit direction toward the imagined light: a low evening sun left of and in front of the table. */
const LIGHT_DIRECTION: Vec3Like = { x: -0.74, y: 0.5, z: 0.45 };
/** Brightness of faces turned away from the light; kept high for the additive display. */
const SHADE_AMBIENT = 0.58;
const SHADE_DIFFUSE = 0.58;
/** Lit faces lean warm (amber), shaded faces stay a touch cool and soft. */
const WARM_LIT = [1.0, 0.9, 0.74];
const COOL_SHADE = [0.9, 0.9, 0.96];
/** Shades snap to this step so nearly parallel faces share one material. */
const SHADE_STEP = 0.04;

@component
export class WarTableSceneBuilder extends BaseScriptComponent implements BoardPort, HazardPort {
    @input
    @hint("Unlit opaque material; cloned for every colour used on the board.")
    baseMaterial: Material;

    @input
    @hint("Colour of the player's soldiers.")
    @widget(new ColorWidget())
    allyColor: vec4 = new vec4(0.95, 0.95, 0.92, 1);

    @input
    @hint("Colour of enemy soldiers and enemy clue pieces.")
    @widget(new ColorWidget())
    enemyColor: vec4 = new vec4(0.95, 0.24, 0.18, 1);

    @input
    @hint("Team colour of General Rao.")
    @widget(new ColorWidget())
    raoColor: vec4 = new vec4(1.0, 0.82, 0.12, 1);

    @input
    @hint("Team colour of General Meera.")
    @widget(new ColorWidget())
    meeraColor: vec4 = new vec4(0.36, 0.66, 1.0, 1);

    @input
    @hint("Colour of the tabletop and terrain.")
    @widget(new ColorWidget())
    terrainColor: vec4 = new vec4(0.84, 0.72, 0.48, 1);

    private content: SceneObject | null = null;
    private roundGroups: SceneObject[] = [];
    /** Per round, the group of everything hidden under each truth; only this game's is enabled. */
    private variantGroups: { A: SceneObject; B: SceneObject }[] = [];
    /** Each round's hidden truth in this game. */
    private truths: Truth[] = ["A", "A", "A"];
    private clueObjects: { id: string; object: SceneObject }[] = [];
    /** One copy per general of each piece worn in the traitor's colour; only the traitor's is enabled. */
    private traitorLooks: { general: GeneralId; object: SceneObject }[] = [];
    /** The tent, pine or boulder of each round, in round order. */
    private occluderObjects: SceneObject[][] = [];
    private allyUnits: UnitHandle[] = [];
    private ambushUnits: UnitHandle[] = [];
    /** Hinges of the pieces that can give way, with the round each belongs to. */
    private hinges: { round: number; swing: Swing; object: SceneObject }[] = [];
    private roundIndex: number = -1;
    /** The saboteur of each round that has one, and the ticks above the marked clues. */
    private saboteurObjects: (SceneObject | null)[] = [];
    private saboteurTargets: (SceneObject | null)[] = [];
    private allMaterials: Material[] = [];
    private texturedBase: Material | null = null;
    private textures: { [name: string]: Texture | null } = {};
    private glows: { handle: GlowHandle; alpha: number }[] = [];
    private fadeLevel = 1;
    private living: LivingParts = { soldierBodies: [], generalHeads: [], flags: [], flames: [], fireGlow: [], ripples: [] };
    private evidenceTicks: SceneObject[] = [];
    private evidenceTargets: SceneObject[] = [];
    private saboteurTicks: (SceneObject | null)[] = [];
    /** Called with the round index when the player pinches that round's evidence clue. */
    onEvidencePinched: ((roundIndex: number) => void) | null = null;
    /** Called with the round index when the player pinches that round's saboteur. */
    onSaboteurPinched: ((roundIndex: number) => void) | null = null;

    /** Creates the whole board, hidden. Safe to call more than once. */
    build(): void {
        if (this.content) {
            return;
        }
        if (!this.baseMaterial) {
            print(LOG_PREFIX + " ERROR: WarTableSceneBuilder.baseMaterial is not wired; board not built.");
            return;
        }

        const root = this.getSceneObject();
        const transform = root.getTransform();
        transform.setLocalPosition(vec3.zero());
        transform.setLocalRotation(quat.quatIdentity());
        transform.setLocalScale(vec3.one());

        const content = this.createChild("WarTableContent", root);
        content.enabled = false;
        this.content = content;

        this.texturedBase = TEXTURED_MATERIAL;
        this.textures = TEXTURES;

        const staticMaterials = new Map<string, Material>();
        this.createPiece(TABLETOP_NAME, TABLETOP, content, staticMaterials);
        this.buildGenerals(content, staticMaterials);
        this.allyUnits = ARMY_SLOTS.map((slot) => this.createSoldier(slot, "ally", content));
        this.ambushUnits = AMBUSH_SLOTS.map((slot) => {
            const unit = this.createSoldier(slot, "enemy", content);
            unit.object.enabled = false;
            return unit;
        });
        this.buildRoundSets(content, staticMaterials);
        this.buildDecor(content, staticMaterials);
    }

    /** The parts the idle motion drives (empty until built). */
    getLivingParts(): LivingParts {
        return this.living;
    }

    /** Sets a translucent piece's strength (0..1); the board's fade is applied on top. */
    setGlow(handle: GlowHandle, strength: number): void {
        const pass = handle.material.mainPass;
        pass.baseColor = new vec4(handle.rgb[0], handle.rgb[1], handle.rgb[2], Math.max(0, Math.min(1, strength)) * this.fadeLevel);
    }

    /** Fades every board piece together: 1 is fully solid, 0 fully gone. */
    setFade(alpha: number): void {
        this.fadeLevel = alpha;
        this.applyAlpha(this.allMaterials, alpha);
    }

    setContentVisible(visible: boolean): void {
        if (this.content) {
            this.content.enabled = visible;
        }
    }

    /** Takes in a new game: the spy wears the traitor's colour, and each round hides this game's truth. */
    setStory(story: Story): void {
        for (let i = 0; i < this.traitorLooks.length; i++) {
            this.traitorLooks[i].object.enabled = this.traitorLooks[i].general === story.traitor;
        }
        this.truths = story.truths.slice();
        for (let i = 0; i < this.variantGroups.length; i++) {
            this.variantGroups[i].A.enabled = this.truths[i] === "A";
            this.variantGroups[i].B.enabled = this.truths[i] === "B";
            this.placeEvidence(i);
        }
        print(LOG_PREFIX + " board: spy wears " + story.traitor + "'s colour, truths " + this.truths.join(""));
    }

    /** The round on the board as this game has it, or null while none is shown. */
    getRoundSet(): RoundSet | null {
        return this.roundIndex < 0 ? null : roundSet(this.roundIndex, this.truths[this.roundIndex]);
    }

    showRoundSet(roundIndex: number): void {
        this.hideRoundSet();
        const group = this.roundGroups[roundIndex];
        if (!group) {
            print(LOG_PREFIX + " WARNING: no round set for index " + roundIndex + "; showing none.");
            return;
        }
        group.enabled = true;
        this.roundIndex = roundIndex;
        this.setOccludersVisible(true);
        this.evidenceTicks[roundIndex].enabled = false;
        const saboteurTick = this.saboteurTicks[roundIndex];
        if (saboteurTick) {
            saboteurTick.enabled = false;
        }
        this.placeAmbush(roundSet(roundIndex, this.truths[roundIndex]).ambushSpots);
        this.setCollapse(0);
    }

    getAmbushCount(): number {
        const set = this.getRoundSet();
        return set ? set.ambushSpots.length : 0;
    }

    getCollapse(): Collapse | null {
        const set = this.getRoundSet();
        return set && set.collapse ? set.collapse : null;
    }

    /** The small tick above the round's evidence clue, shown once it is marked. */
    showEvidenceTick(roundIndex: number): void {
        if (this.evidenceTicks[roundIndex]) {
            this.evidenceTicks[roundIndex].enabled = true;
        }
    }

    /** The small tick above the round's saboteur, shown once he is found. */
    showSaboteurTick(roundIndex: number): void {
        const tick = this.saboteurTicks[roundIndex];
        if (tick) {
            tick.enabled = true;
        }
    }

    setCollapse(progress: number): void {
        // The saboteur slips away once the span above him starts to fall.
        const saboteur = this.saboteurObjects[this.roundIndex];
        if (saboteur) {
            saboteur.enabled = progress < 0.05;
            this.saboteurTargets[this.roundIndex]!.enabled = saboteur.enabled;
        }
        for (let i = 0; i < this.hinges.length; i++) {
            const hinge = this.hinges[i];
            if (hinge.round !== this.roundIndex) {
                continue;
            }
            const transform = hinge.object.getTransform();
            const pivot = hinge.swing.pivot;
            transform.setLocalPosition(this.toVec3(swingPoint(hinge.swing, progress, pivot)));
            const angle = (hinge.swing.angleDeg * progress * Math.PI) / 180;
            transform.setLocalRotation(quat.angleAxis(angle, vec3.forward()));
        }
    }

    /** Moves the hidden red soldiers to the place this round's trap springs from. */
    private placeAmbush(spots: Vec3Like[]): void {
        for (let i = 0; i < this.ambushUnits.length && i < spots.length; i++) {
            const unit = this.ambushUnits[i];
            unit.home = this.toVec3(spots[i]);
            unit.object.getTransform().setLocalPosition(this.toVec3(spots[i]));
        }
    }

    setOccludersVisible(visible: boolean): void {
        const pieces = this.occluderObjects[this.roundIndex] || [];
        for (let i = 0; i < pieces.length; i++) {
            pieces[i].enabled = visible;
        }
    }

    hideRoundSet(): void {
        for (let i = 0; i < this.roundGroups.length; i++) {
            this.roundGroups[i].enabled = false;
        }
        this.roundIndex = -1;
    }

    /** Player soldiers in ARMY_SLOTS order, which is the fall order. */
    getAllyUnits(): UnitHandle[] {
        return this.allyUnits.slice();
    }

    /** Ambush soldiers in AMBUSH_SLOTS order. */
    getAmbushUnits(): UnitHandle[] {
        return this.ambushUnits.slice();
    }

    getEnabledCluePartIds(): string[] {
        return this.clueObjects.filter((clue) => clue.object.isEnabledInHierarchy).map((clue) => clue.id);
    }

    /** -1 when no round set is shown. */
    getRoundIndex(): number {
        return this.roundIndex;
    }

    private buildGenerals(parent: SceneObject, materials: Map<string, Material>): void {
        for (let i = 0; i < GENERALS.length; i++) {
            const general = GENERALS[i];
            const figure = this.createChild(general.id + "Figure", parent);
            figure.getTransform().setLocalPosition(this.toVec3(general.position));
            this.addSolids(this.createChild("Shadow", figure), GENERAL_SHADOW, NEUTRAL_OWNER, materials);
            this.addSolids(this.createChild("Body", figure), GENERAL_BODY_PARTS, general.id, materials);
            // The head turns on its own about the neck.
            const head = this.createChild("Head", figure);
            head.getTransform().setLocalPosition(this.toVec3(GENERAL_HEAD_PIVOT));
            this.addSolids(head, GENERAL_HEAD_PARTS, general.id, materials);
            this.living.generalHeads.push(head);
        }
    }

    /** Table edge, flags, ground detail, shadows and the animated pieces of each round. */
    private buildDecor(content: SceneObject, materials: Map<string, Material>): void {
        this.addSolids(this.createChild("TableEdge", content), tableEdge(), NEUTRAL_OWNER, materials);
        this.addSolids(this.createChild("Backdrop", content), backdrop(), NEUTRAL_OWNER, materials);
        this.addSolids(this.createChild("SideProps", content), sideProps(), NEUTRAL_OWNER, materials);

        for (let i = 0; i < FLAG_SLOTS.length; i++) {
            const slot = FLAG_SLOTS[i];
            const root = this.createChild("Flag_" + slot.general, content);
            root.getTransform().setLocalPosition(new vec3(slot.x, 0, slot.z));
            this.addSolids(this.createChild("Pole", root), FLAG_POLE, NEUTRAL_OWNER, materials);
            // The cloth hangs from a hinge just below the pole's top and waves outward.
            let parent = this.createChild("Cloth", root);
            parent.getTransform().setLocalPosition(new vec3(slot.side * 0.15, 7.2, 0));
            if (slot.side < 0) {
                parent.getTransform().setLocalRotation(quat.angleAxis(Math.PI, vec3.up()));
            }
            const segments: SceneObject[] = [];
            for (let k = 0; k < FLAG_SEGMENTS; k++) {
                const segment = this.createChild("Segment" + k, parent);
                if (k > 0) {
                    segment.getTransform().setLocalPosition(new vec3(FLAG_SEGMENT_WIDTH, 0, 0));
                }
                this.addSolids(segment, flagSegment(k), slot.general, materials);
                segments.push(segment);
                parent = segment;
            }
            this.living.flags.push(segments);
        }

        for (let i = 0; i < ROUND_DECOR.length; i++) {
            const group = this.roundGroups[i];
            const decor = ROUND_DECOR[i];
            this.addSolids(this.createChild("Ground", group), decor.ground, NEUTRAL_OWNER, materials);
            this.addSolids(this.createChild("Shadows", group), decor.shadows, NEUTRAL_OWNER, materials);
            for (let j = 0; j < decor.pieces.length; j++) {
                this.createRoundPiece(i, decor.pieces[j], group, materials);
            }
            for (const truth of ["A", "B"] as Truth[]) {
                const pieces = (decor.variants && decor.variants[truth]) || [];
                for (let j = 0; j < pieces.length; j++) {
                    this.createRoundPiece(i, pieces[j], this.variantGroups[i][truth], materials);
                }
            }
        }
        // Only round 1's variant A has a burning fire.
        this.buildCampFireLife(this.variantGroups[0].A, materials);
        this.buildRiverRipples(this.roundGroups[1], materials);
    }

    /** Flickering flame tongues and a soft orange light on the ground at the camp fire. */
    private buildCampFireLife(group: SceneObject, materials: Map<string, Material>): void {
        for (let i = 0; i < FLAME_TONGUES.length; i++) {
            const tongue = FLAME_TONGUES[i];
            const object = this.createChild("FlameTongue" + i, group);
            object.getTransform().setLocalPosition(this.toVec3(FIRE_FOOT));
            this.addSolids(object, tongue.solids, NEUTRAL_OWNER, materials);
            this.living.flames.push({ object: object, phase: tongue.phase, speed: tongue.speed });
        }
        for (let i = 0; i < FIRE_GLOW_RINGS.length; i++) {
            const ring = FIRE_GLOW_RINGS[i];
            const object = this.createChild("FireLight" + i, group);
            const visual = object.createComponent("Component.RenderMeshVisual");
            visual.mesh = this.createMesh(solidFaces(glowRing(ring.radius, 0.045 + i * 0.004)), 0);
            const handle = this.createGlow(FIRE_GLOW_RGB, ring.alpha);
            visual.mainMaterial = handle.material;
            this.living.fireGlow.push(handle);
        }
    }

    /** Slow ripple streaks drifting down the river. */
    private buildRiverRipples(group: SceneObject, materials: Map<string, Material>): void {
        for (let i = 0; i < RIPPLES.length; i++) {
            const ripple = RIPPLES[i];
            const object = this.createChild("Ripple" + i, group);
            object.getTransform().setLocalPosition(new vec3(ripple.x, 0.15, ripple.z0));
            this.addSolids(object, [{ solid: box(0, 0, 0, ripple.width, 0.05, ripple.length), color: "foam" }], NEUTRAL_OWNER, materials);
            this.living.ripples.push({ object: object, x: ripple.x, z0: ripple.z0, length: ripple.length, speed: ripple.speed });
        }
    }

    /** A see-through material the idle motion drives (it is not part of the opaque fade list). */
    private createGlow(rgb: number[], alpha: number): GlowHandle {
        const material = this.baseMaterial.clone();
        const pass = material.mainPass;
        pass.blendMode = BlendMode.Normal;
        pass.depthTest = true;
        pass.depthWrite = false;
        pass.baseColor = new vec4(rgb[0], rgb[1], rgb[2], alpha * this.fadeLevel);
        const handle: GlowHandle = { material: material, rgb: rgb };
        this.glows.push({ handle: handle, alpha: alpha });
        return handle;
    }

    private buildRoundSets(parent: SceneObject, materials: Map<string, Material>): void {
        for (let i = 0; i < ROUND_SCENES.length; i++) {
            const scene = ROUND_SCENES[i];
            const group = this.createChild("RoundSet" + (i + 1), parent);
            group.enabled = false;
            this.roundGroups.push(group);

            const scenery = scene.terrain.concat(scene.occluders);
            this.occluderObjects.push([]);
            for (let j = 0; j < scenery.length; j++) {
                const piece = this.createRoundPiece(i, scenery[j], group, materials);
                if (j >= scene.terrain.length) {
                    this.occluderObjects[i].push(piece);
                }
            }
            const variants = { A: this.createChild("VariantA", group), B: this.createChild("VariantB", group) };
            this.variantGroups.push(variants);
            for (const truth of ["A", "B"] as Truth[]) {
                variants[truth].enabled = truth === "A";
                const parts = scene.variants[truth].clueParts;
                for (let j = 0; j < parts.length; j++) {
                    const object = this.createRoundPiece(i, parts[j], variants[truth], materials);
                    this.clueObjects.push({ id: parts[j].id, object: object });
                }
            }
            // One pinch target and one tick per round; placeEvidence moves them onto this game's clue.
            this.evidenceTargets.push(this.createPinchTarget("evidenceR" + (i + 1), group, () => this.onEvidencePinched && this.onEvidencePinched(i)));
            this.evidenceTicks.push(this.createTick("evidenceTickR" + (i + 1), scene.variants.A.tick, group, materials));
            this.placeEvidence(i);
            if (scene.bonus) {
                this.saboteurObjects.push(this.createRoundPiece(i, scene.bonus, group, materials));
                const target = this.createPinchTarget("saboteurR" + (i + 1), group, () => this.onSaboteurPinched && this.onSaboteurPinched(i));
                this.fitPinchTarget(target, scene.bonus);
                this.saboteurTargets.push(target);
                this.saboteurTicks.push(this.createTick("saboteurTickR" + (i + 1), scene.bonusTick!, group, materials));
            } else {
                this.saboteurObjects.push(null);
                this.saboteurTargets.push(null);
                this.saboteurTicks.push(null);
            }
        }
    }

    /** Puts a round's pinch target and tick on the evidence clue of this game's truth. */
    private placeEvidence(round: number): void {
        const set = roundSet(round, this.truths[round]);
        this.fitPinchTarget(this.evidenceTargets[round], set.clueParts.filter((part) => part.id === set.evidenceId)[0]);
        this.evidenceTicks[round].getTransform().setLocalPosition(this.toVec3(set.tick));
    }

    /** Extra room around a clue's own box, so a pinch aimed near it still lands. */
    private static readonly PINCH_MARGIN_CM = 1.5;

    /** A pinchable box; it exists only while the round's set is shown, and never glows. */
    private createPinchTarget(name: string, group: SceneObject, onPinch: () => void): SceneObject {
        const target = this.createChild(name, group);
        const collider = target.createComponent("Physics.ColliderComponent");
        collider.shape = Shape.createBoxShape();
        collider.fitVisual = false;
        const interactable = target.createComponent(Interactable.getTypeName()) as Interactable;
        interactable.targetingMode = TargetingMode.Direct | TargetingMode.Indirect;
        interactable.onTriggerEnd.add(onPinch);
        return target;
    }

    /** Moves and sizes a pinch target around a clue. */
    private fitPinchTarget(target: SceneObject, part: CluePart): void {
        const margin = WarTableSceneBuilder.PINCH_MARGIN_CM * 2;
        const bounds: BoxSolid = part.pinch || part.bounds;
        const extra = part.pinch ? 0 : margin;
        target.getTransform().setLocalPosition(this.toVec3(bounds.center));
        const shape = Shape.createBoxShape();
        shape.size = new vec3(bounds.size.x + extra, bounds.size.y + extra, bounds.size.z + extra);
        target.getComponent("Physics.ColliderComponent").shape = shape;
    }

    /** The check mark that appears above a clue once it is marked; starts hidden. */
    private createTick(name: string, at: Vec3Like, group: SceneObject, materials: Map<string, Material>): SceneObject {
        const tick = this.createChild(name, group);
        tick.getTransform().setLocalPosition(this.toVec3(at));
        this.addSolids(tick, TICK, NEUTRAL_OWNER, materials);
        tick.enabled = false;
        return tick;
    }

    /** A piece that swings hangs from a hinge at its pivot, so it can be posed later. */
    private createRoundPiece(
        round: number,
        piece: Piece,
        group: SceneObject,
        materials: Map<string, Material>
    ): SceneObject {
        if (!piece.swing) {
            return this.createPiece(piece.id, piece, group, materials);
        }
        const pivot = this.toVec3(piece.swing.pivot);
        const hinge = this.createChild(piece.id + "Hinge", group);
        hinge.getTransform().setLocalPosition(pivot);
        const object = this.createPiece(piece.id, piece, hinge, materials);
        object.getTransform().setLocalPosition(pivot.uniformScale(-1));
        this.hinges.push({ round: round, swing: piece.swing, object: hinge });
        return object;
    }

    /** A static piece: its solids are already in board-local coordinates. */
    private createPiece(
        name: string,
        piece: Piece,
        parent: SceneObject,
        materials: Map<string, Material>
    ): SceneObject {
        const object = this.createChild(name, parent);
        if (!piece.traitorColors) {
            this.addSolids(object, piece.solids, NEUTRAL_OWNER, materials);
            return object;
        }
        for (let i = 0; i < GENERALS.length; i++) {
            const general = GENERALS[i].id;
            const look = this.createChild(general + "Colors", object);
            this.addSolids(look, piece.solids, general, materials);
            look.enabled = false;
            this.traitorLooks.push({ general: general, object: look });
        }
        return object;
    }

    /** A soldier owns its material clones so it can fade on its own. */
    private createSoldier(slot: ArmySlot, owner: OwnerKey, parent: SceneObject): UnitHandle {
        const object = this.createChild(slot.id, parent);
        object.getTransform().setLocalPosition(this.toVec3(slot.position));
        const materials = new Map<string, Material>();
        // The shadow stays put; the body shifts its weight on top of the army's walk.
        this.addSolids(this.createChild("Shadow", object), SOLDIER_SHADOW, NEUTRAL_OWNER, materials);
        const body = this.createChild("Body", object);
        this.addSolids(body, SOLDIER_PARTS, owner, materials);
        this.living.soldierBodies.push(body);
        const owned = Array.from(materials.values());
        return {
            id: slot.id,
            object: object,
            body: body,
            home: this.toVec3(slot.position),
            setAlpha: (alpha: number) => this.applyAlpha(owned, alpha),
        };
    }

    private applyAlpha(materials: Material[], alpha: number): void {
        const clamped = Math.max(0, Math.min(1, alpha));
        const opaque = clamped >= 1;
        for (let i = 0; i < materials.length; i++) {
            const pass = materials[i].mainPass;
            const color: vec4 = pass.baseColor;
            pass.blendMode = opaque ? BlendMode.Disabled : BlendMode.Normal;
            pass.depthWrite = true;
            pass.baseColor = new vec4(color.r, color.g, color.b, clamped);
        }
    }

    private createChild(name: string, parent: SceneObject): SceneObject {
        const object = global.scene.createSceneObject(name);
        object.setParent(parent);
        object.layer = parent.layer;
        return object;
    }

    /** Adds one visual per final colour and texture so faces of equal look share a draw call. */
    private addSolids(
        object: SceneObject,
        solids: ColoredSolid[],
        owner: OwnerKey,
        materials: Map<string, Material>
    ): void {
        const batches = new Map<string, FaceBatch>();
        for (let i = 0; i < solids.length; i++) {
            const base = this.baseRgb(solids[i].color, owner);
            const texture = this.textureFor(solids[i].color);
            const faces = solidFaces(solids[i].solid);
            for (let j = 0; j < faces.length; j++) {
                const tone = this.faceTone(faces[j].normal);
                const rgb = [base[0] * tone[0], base[1] * tone[1], base[2] * tone[2]];
                const key = rgb.map((channel) => channel.toFixed(4)).join(",") + "|" + (texture ? texture.name : "");
                let batch = batches.get(key);
                if (!batch) {
                    batch = { rgb: rgb, faces: [], texture: texture ? texture.name : "", tileCm: texture ? texture.tileCm : 0 };
                    batches.set(key, batch);
                }
                batch.faces.push(faces[j]);
            }
        }

        batches.forEach((batch, key) => {
            let material = materials.get(key);
            if (!material) {
                material = this.createMaterial(batch.rgb, batch.texture);
                materials.set(key, material);
            }
            const visual = object.createComponent("Component.RenderMeshVisual");
            visual.mesh = this.createMesh(batch.faces, batch.tileCm);
            visual.mainMaterial = material;
        });
    }

    /** The texture a colour carries, when it has one and the asset loaded. */
    private textureFor(key: ColorKey): { name: string; tileCm: number } | null {
        const entry = TEXTURE_OF[key];
        if (!entry || !this.texturedBase || !this.textures[entry.name]) {
            return null;
        }
        return entry;
    }

    private baseRgb(key: ColorKey, owner: OwnerKey): number[] {
        if (key === "teamDark") {
            return this.baseRgb("team", owner).map((channel) => channel * 0.72);
        }
        const resolved: OwnerKey = key === "team" ? owner : key;
        switch (resolved) {
            case "terrain":
                return this.toRgb(this.terrainColor);
            case "ally":
                return this.toRgb(this.allyColor);
            case "enemy":
                return this.toRgb(this.enemyColor);
            case "rao":
                return this.toRgb(this.raoColor);
            case "meera":
                return this.toRgb(this.meeraColor);
            default:
                return FIXED_COLORS[resolved];
        }
    }

    /** Baked directional shading for the unlit material: brightness and warmth from the face normal. */
    private faceTone(normal: Vec3Like): number[] {
        const facing =
            normal.x * LIGHT_DIRECTION.x + normal.y * LIGHT_DIRECTION.y + normal.z * LIGHT_DIRECTION.z;
        const lit = Math.max(0, facing);
        const shade = Math.min(1, Math.round((SHADE_AMBIENT + SHADE_DIFFUSE * lit) / SHADE_STEP) * SHADE_STEP);
        const warm = Math.round(Math.min(1, lit) * 5) / 5;
        return [0, 1, 2].map((i) => shade * (COOL_SHADE[i] + (WARM_LIT[i] - COOL_SHADE[i]) * warm));
    }

    private createMaterial(rgb: number[], texture: string = ""): Material {
        const source = texture && this.texturedBase ? this.texturedBase : this.baseMaterial;
        const material = source.clone();
        this.allMaterials.push(material);
        const pass = material.mainPass;
        if (texture && this.textures[texture]) {
            pass.baseTex = this.textures[texture];
        }
        pass.blendMode = BlendMode.Disabled;
        pass.depthTest = true;
        pass.depthWrite = true;
        pass.baseColor = new vec4(rgb[0], rgb[1], rgb[2], 1);
        return material;
    }

    /** `tileCm` > 0 maps the faces to texture coordinates by projecting along their dominant axis. */
    private createMesh(faces: Face[], tileCm: number): RenderMesh {
        const builder = new MeshBuilder([
            { name: "position", components: 3 },
            { name: "normal", components: 3, normalized: true },
            { name: "texture0", components: 2 },
        ]);
        builder.topology = MeshTopology.Triangles;
        builder.indexType = MeshIndexType.UInt16;

        const vertices: number[] = [];
        const indices: number[] = [];
        let first = 0;
        for (let i = 0; i < faces.length; i++) {
            const normal = faces[i].normal;
            const corners = faces[i].vertices;
            for (let j = 0; j < corners.length; j++) {
                const corner = corners[j];
                let u = 0;
                let v = 0;
                if (tileCm > 0) {
                    const ax = Math.abs(normal.x);
                    const ay = Math.abs(normal.y);
                    const az = Math.abs(normal.z);
                    if (ay >= ax && ay >= az) {
                        u = corner.x / tileCm;
                        v = corner.z / tileCm;
                    } else if (ax >= az) {
                        u = corner.z / tileCm;
                        v = corner.y / tileCm;
                    } else {
                        u = corner.x / tileCm;
                        v = corner.y / tileCm;
                    }
                }
                vertices.push(corner.x, corner.y, corner.z, normal.x, normal.y, normal.z, u, v);
            }
            // Fan triangulation; the corners already run counter-clockwise from outside.
            for (let j = 1; j < corners.length - 1; j++) {
                indices.push(first, first + j, first + j + 1);
            }
            first += corners.length;
        }

        builder.appendVerticesInterleaved(vertices);
        builder.appendIndices(indices);
        builder.updateMesh();
        return builder.getMesh();
    }

    private toRgb(color: vec4): number[] {
        return [color.r, color.g, color.b];
    }

    private toVec3(value: Vec3Like): vec3 {
        return new vec3(value.x, value.y, value.z);
    }
}
