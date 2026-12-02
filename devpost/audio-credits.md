# Audio credits

All sounds come from the free **Lens Studio Asset Library** ("UI SFX Pack", installed with the
library's own installer; files in `Assets/UISFX  PLACE IN OBJECTS PANEL/UI SFX Pack Resources/`).
The pack is published by Snap for use in Lenses. No other source is used.

| Cue | File | Status |
|---|---|---|
| Soft button click (every pinch that changes the screen) | `tap_click4.mp3` | in use, volume 0.35 |
| Clue chime (evidence or saboteur marked) | `notification1.mp3` | in use, volume 0.5 |
| Win sting (verdict, Rao caught) | `upgrade.mp3` | in use, volume 0.6 |
| Lose sting (verdict, Meera jailed) | `bubble_low.mp3` | stand-in, volume 0.55 (not yet listened to) |
| Quiet battlefield ambience (loop) | none | **no free library sound found** |
| Marching | none | **no free library sound found** |
| River splash | none | **no free library sound found** |
| Bridge crack and crash | none | **no free library sound found** |
| Ambush horn | none | **no free library sound found** |

The five cues without a file are already wired in `Assets/Scripts/WarTableAudio.ts` (timing,
volume, looping, stop). They stay silent until a track is assigned in `TRACKS`.
The Asset Library's music section holds commercial songs; none of those are used.
