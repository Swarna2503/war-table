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
import { BoardPort, HazardPort, LOG_PREFIX, UnitHandle, Vec3Like } from "./WarTableContracts";
import {
    AMBUSH_SLOTS,
    ARMY_SLOTS,
    ArmySlot,
    Collapse,
    CluePart,
    ColoredSolid,
    ColorKey,
    Face,
    FIXED_COLORS,
    GENERAL_PARTS,
    GENERALS,
    Piece,
    SOLDIER_PARTS,
    solidFaces,
    Swing,
    swingPoint,
    TABLETOP,
    TABLETOP_NAME,
    TICK,
} from "./WarTableLayout";
import { ROUND_SETS } from "./WarTableRoundSets";

/** A colour key that names a concrete colour; what "team" resolves to. */
type OwnerKey = Exclude<ColorKey, "team">;

/** Faces that end up with the same final colour and therefore share one mesh. */
interface FaceBatch {
    rgb: number[];
    faces: Face[];
}

/** Owner used by pieces that belong to no side. */
const NEUTRAL_OWNER: OwnerKey = "trim";

/** Unit direction toward the imagined light: above, left of and in front of the table. */
const LIGHT_DIRECTION: Vec3Like = { x: -0.62, y: 0.7, z: 0.355 };
/** Brightness of faces turned away from the light; kept high for the additive display. */
const SHADE_AMBIENT = 0.56;
const SHADE_DIFFUSE = 0.62;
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
    private clueObjects: { id: string; object: SceneObject }[] = [];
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
    private evidenceTicks: SceneObject[] = [];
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
    }

    /** Fades every board piece together: 1 is fully solid, 0 fully gone. */
    setFade(alpha: number): void {
        this.applyAlpha(this.allMaterials, alpha);
    }

    setContentVisible(visible: boolean): void {
        if (this.content) {
            this.content.enabled = visible;
        }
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
        this.placeAmbush(ROUND_SETS[roundIndex].ambushSpots);
        this.setCollapse(0);
    }

    getAmbushCount(): number {
        const set = ROUND_SETS[this.roundIndex];
        return set ? set.ambushSpots.length : 0;
    }

    getCollapse(): Collapse | null {
        const set = ROUND_SETS[this.roundIndex];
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
            this.addSolids(figure, GENERAL_PARTS, general.id, materials);
        }
    }

    private buildRoundSets(parent: SceneObject, materials: Map<string, Material>): void {
        for (let i = 0; i < ROUND_SETS.length; i++) {
            const set = ROUND_SETS[i];
            const group = this.createChild("RoundSet" + (i + 1), parent);
            group.enabled = false;
            this.roundGroups.push(group);

            const scenery = set.terrain.concat(set.occluders);
            this.occluderObjects.push([]);
            for (let j = 0; j < scenery.length; j++) {
                const piece = this.createRoundPiece(i, scenery[j], group, materials);
                if (j >= set.terrain.length) {
                    this.occluderObjects[i].push(piece);
                }
            }
            for (let j = 0; j < set.clueParts.length; j++) {
                const part = set.clueParts[j];
                const object = this.createRoundPiece(i, part, group, materials);
                this.clueObjects.push({ id: part.id, object: object });
                if (part.id === set.evidenceId) {
                    this.createPinchTarget("evidenceR" + (i + 1), part, group, () => this.onEvidencePinched && this.onEvidencePinched(i));
                }
            }
            this.evidenceTicks.push(this.createTick("evidenceTickR" + (i + 1), set.tick, group, materials));
            if (set.bonus) {
                this.saboteurObjects.push(this.createRoundPiece(i, set.bonus, group, materials));
                this.saboteurTargets.push(
                    this.createPinchTarget("saboteurR" + (i + 1), set.bonus, group, () => this.onSaboteurPinched && this.onSaboteurPinched(i))
                );
                this.saboteurTicks.push(this.createTick("saboteurTickR" + (i + 1), set.bonusTick || set.tick, group, materials));
            } else {
                this.saboteurObjects.push(null);
                this.saboteurTargets.push(null);
                this.saboteurTicks.push(null);
            }
        }
    }

    /** Extra room around a clue's own box, so a pinch aimed near it still lands. */
    private static readonly PINCH_MARGIN_CM = 1.5;

    /** A pinchable box around a clue; it exists only while the round's set is shown, and never glows. */
    private createPinchTarget(name: string, part: CluePart, group: SceneObject, onPinch: () => void): SceneObject {
        const margin = WarTableSceneBuilder.PINCH_MARGIN_CM * 2;
        const bounds = part.pinch || part.bounds;
        const extra = part.pinch ? 0 : margin;
        const target = this.createChild(name, group);
        target.getTransform().setLocalPosition(this.toVec3(bounds.center));
        const collider = target.createComponent("Physics.ColliderComponent");
        const shape = Shape.createBoxShape();
        shape.size = new vec3(bounds.size.x + extra, bounds.size.y + extra, bounds.size.z + extra);
        collider.shape = shape;
        collider.fitVisual = false;
        const interactable = target.createComponent(Interactable.getTypeName()) as Interactable;
        interactable.targetingMode = TargetingMode.Direct | TargetingMode.Indirect;
        interactable.onTriggerEnd.add(onPinch);
        return target;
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
        this.addSolids(object, piece.solids, NEUTRAL_OWNER, materials);
        return object;
    }

    /** A soldier owns its material clones so it can fade on its own. */
    private createSoldier(slot: ArmySlot, owner: OwnerKey, parent: SceneObject): UnitHandle {
        const object = this.createChild(slot.id, parent);
        object.getTransform().setLocalPosition(this.toVec3(slot.position));
        const materials = new Map<string, Material>();
        this.addSolids(object, SOLDIER_PARTS, owner, materials);
        const owned = Array.from(materials.values());
        return {
            id: slot.id,
            object: object,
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

    /** Adds one visual per final colour so faces of equal colour share a draw call. */
    private addSolids(
        object: SceneObject,
        solids: ColoredSolid[],
        owner: OwnerKey,
        materials: Map<string, Material>
    ): void {
        const batches = new Map<string, FaceBatch>();
        for (let i = 0; i < solids.length; i++) {
            const base = this.baseRgb(solids[i].color, owner);
            const faces = solidFaces(solids[i].solid);
            for (let j = 0; j < faces.length; j++) {
                const shade = this.faceShade(faces[j].normal);
                const rgb = [base[0] * shade, base[1] * shade, base[2] * shade];
                const key = rgb.map((channel) => channel.toFixed(4)).join(",");
                let batch = batches.get(key);
                if (!batch) {
                    batch = { rgb: rgb, faces: [] };
                    batches.set(key, batch);
                }
                batch.faces.push(faces[j]);
            }
        }

        batches.forEach((batch, key) => {
            let material = materials.get(key);
            if (!material) {
                material = this.createMaterial(batch.rgb);
                materials.set(key, material);
            }
            const visual = object.createComponent("Component.RenderMeshVisual");
            visual.mesh = this.createMesh(batch.faces);
            visual.mainMaterial = material;
        });
    }

    private baseRgb(key: ColorKey, owner: OwnerKey): number[] {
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

    /** Baked directional shading for the unlit material, from the face normal. */
    private faceShade(normal: Vec3Like): number {
        const facing =
            normal.x * LIGHT_DIRECTION.x + normal.y * LIGHT_DIRECTION.y + normal.z * LIGHT_DIRECTION.z;
        const shade = SHADE_AMBIENT + SHADE_DIFFUSE * Math.max(0, facing);
        return Math.min(1, Math.round(shade / SHADE_STEP) * SHADE_STEP);
    }

    private createMaterial(rgb: number[]): Material {
        const material = this.baseMaterial.clone();
        this.allMaterials.push(material);
        const pass = material.mainPass;
        pass.blendMode = BlendMode.Disabled;
        pass.depthTest = true;
        pass.depthWrite = true;
        pass.baseColor = new vec4(rgb[0], rgb[1], rgb[2], 1);
        return material;
    }

    private createMesh(faces: Face[]): RenderMesh {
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
                vertices.push(corner.x, corner.y, corner.z, normal.x, normal.y, normal.z, 0, 0);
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
