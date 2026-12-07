/**
 * WarTableAudio
 * Owns: every sound cue of the experience - quiet ambience, button clicks, the clue chime,
 *   marching, river splash, bridge crack and crash, the ambush horn and the win and lose stings -
 *   and when each plays. Cues follow the game's phase, evidence and move; nothing here decides
 *   the game.
 * Inputs: the object to hang its AudioComponents on; `update` is called every frame with the
 *   flow's current state.
 * Must not: hold game rules, or use any sound that is not a free Lens Studio Asset Library asset
 *   (see devpost/audio-credits.md). A cue whose track is null stays silent.
 */
import { BadEffect, LOG_PREFIX, MovePlan, Phase } from "./WarTableContracts";

export type Cue = "ambience" | "click" | "chime" | "win" | "lose" | "march" | "splash" | "crash" | "horn";

/** What the audio needs to know each frame. */
export interface AudioState {
    placed: boolean;
    phase: Phase;
    evidence: number;
    saboteurFound: boolean;
    won: boolean | null;
    /** The route being walked while the phase is "movement". */
    plan: MovePlan | null;
    /** What the order just given brings; null when it was safe. */
    effect: BadEffect | null;
    movementSeconds: number;
}

/**
 * Tracks from the free "UI SFX Pack" of the Lens Studio Asset Library. The library holds no
 * battlefield ambience, marching, splash, crash or horn recordings, so those cues have no track.
 */
const CLICK_TRACK = loadTrack(() => requireAsset("../UISFX  PLACE IN OBJECTS PANEL/UI SFX Pack Resources/tap_click4.mp3") as AudioTrackAsset);
const CHIME_TRACK = loadTrack(() => requireAsset("../UISFX  PLACE IN OBJECTS PANEL/UI SFX Pack Resources/notification1.mp3") as AudioTrackAsset);
const WIN_TRACK = loadTrack(() => requireAsset("../UISFX  PLACE IN OBJECTS PANEL/UI SFX Pack Resources/upgrade.mp3") as AudioTrackAsset);
const LOSE_TRACK = loadTrack(() => requireAsset("../UISFX  PLACE IN OBJECTS PANEL/UI SFX Pack Resources/bubble_low.mp3") as AudioTrackAsset);

function loadTrack(load: () => AudioTrackAsset): AudioTrackAsset | null {
    try {
        return load() || null;
    } catch (error) {
        print(LOG_PREFIX + " audio track missing: " + error);
        return null;
    }
}

const TRACKS: { [cue: string]: AudioTrackAsset | null } = {
    ambience: null,
    click: CLICK_TRACK,
    chime: CHIME_TRACK,
    win: WIN_TRACK,
    lose: LOSE_TRACK,
    march: null,
    splash: null,
    crash: null,
    horn: null,
};

/** Quiet by design: it sits under a spoken-over demo video. */
const VOLUMES: { [cue: string]: number } = {
    ambience: 0.18,
    click: 0.35,
    chime: 0.5,
    win: 0.6,
    lose: 0.55,
    march: 0.3,
    splash: 0.4,
    crash: 0.6,
    horn: 0.5,
};

/** Phases that arrive by themselves, so they do not click. */
const SILENT_ENTRY: Phase[] = ["placing", "roundLabel", "result"];

export class WarTableAudio {
    private readonly components: { [cue: string]: AudioComponent } = {};
    private previous: Phase = "placing";
    private evidence = 0;
    private saboteur = false;
    private started = false;
    private clock = 0;
    private pending: { at: number; cue: Cue; stop: boolean }[] = [];

    constructor(host: SceneObject) {
        const names: Cue[] = ["ambience", "click", "chime", "win", "lose", "march", "splash", "crash", "horn"];
        for (let i = 0; i < names.length; i++) {
            const track = TRACKS[names[i]];
            if (!track) {
                continue;
            }
            const object = global.scene.createSceneObject("Audio_" + names[i]);
            object.setParent(host);
            const audio = object.createComponent("Component.AudioComponent") as AudioComponent;
            audio.audioTrack = track;
            audio.volume = VOLUMES[names[i]];
            this.components[names[i]] = audio;
        }
    }

    update(dt: number, state: AudioState): void {
        this.clock += dt;
        if (state.placed && !this.started) {
            this.started = true;
            this.loop("ambience");
        }
        if (state.phase !== this.previous) {
            this.enter(state.phase, state);
            this.previous = state.phase;
        }
        if (state.evidence > this.evidence || (state.saboteurFound && !this.saboteur)) {
            this.play("chime");
        }
        this.evidence = state.evidence;
        this.saboteur = state.saboteurFound;

        for (let i = this.pending.length - 1; i >= 0; i--) {
            const due = this.pending[i];
            if (this.clock >= due.at) {
                this.pending.splice(i, 1);
                if (due.stop) {
                    this.stop(due.cue);
                } else {
                    this.play(due.cue);
                }
            }
        }
    }

    private enter(phase: Phase, state: AudioState): void {
        if (SILENT_ENTRY.indexOf(phase) < 0 && phase !== "movement") {
            this.play("click");
        }
        if (phase === "movement") {
            this.play("click");
            this.startMove(state);
        } else if (phase === "verdict") {
            this.play(state.won ? "win" : "lose");
        } else if (phase === "opening") {
            this.pending = [];
        }
    }

    /** Marching for any walk, plus the splash, the crack and crash, or the ambush horn at their moments. */
    private startMove(state: AudioState): void {
        const d = state.movementSeconds;
        const plan = state.plan;
        if (plan && plan !== "stay") {
            this.loop("march");
            this.later(d * 0.9, "march", true);
        }
        if (plan === "river") {
            this.later(d * 0.2, "splash");
            this.later(d * 0.4, "splash");
            this.later(d * 0.75, "splash");
        } else if (state.effect === "collapse") {
            this.later(d * 0.5, "crash");
            this.later(d * 0.58, "crash");
        } else if (state.effect === "ambush") {
            this.later(d * 0.33, "horn");
        }
    }

    private later(seconds: number, cue: Cue, stop: boolean = false): void {
        this.pending.push({ at: this.clock + seconds, cue: cue, stop: stop });
    }

    private play(cue: Cue): void {
        const audio = this.components[cue];
        if (audio) {
            audio.play(1);
        }
    }

    private stop(cue: Cue): void {
        const audio = this.components[cue];
        if (audio) {
            audio.stop(true);
        }
    }

    private loop(cue: Cue): void {
        const audio = this.components[cue];
        if (audio) {
            audio.play(-1);
        }
    }
}
