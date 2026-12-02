# The War Table

**One of your generals is lying. Lean in and find out who.**

The War Table is a short AR strategy game for Snap SPECS. A tiny battlefield appears on a table in front of you. You are the king. Each round your two generals, Rao and Meera, give you conflicting advice, and one of them is secretly working for the enemy. The only way to know who to trust is to move: lean around the tent, the bridge and the rock to find the evidence they don't mention.

Built for **Learn AR with SPECS (Round 2)** on Devpost, planned with the Devpost Learn skill pack and built by an AI coding agent through CLAD in Lens Studio.

> Demo video: _add YouTube link_

---

## How to play

1. Read the short story and instructions, then pinch **Begin**.
2. Each round, both generals make a claim in a speech bubble.
3. **Lean around objects** on the board to check those claims. The board stays still while you search.
4. When you spot something suspicious (a hidden enemy, a snapped support, a spy), **pinch it** to collect it as evidence.
5. **Pinch an order** banner to follow Rao or Meera. The board moves in front of you and you watch your army take that route.
6. After three rounds, **accuse the traitor**.
7. You get a verdict, a score and a rank, then a recap of what each clue meant.

| Round | The claim | What you can find by leaning |
|---|---|---|
| 1. The camp | "The enemy left the camp." | An enemy crouching behind the tent |
| 2. The bridge | "The bridge is safe." | A snapped support, and a hidden saboteur (bonus) |
| 3. The hill | "My man holds the hill." | The general's man signalling enemy soldiers behind the rock |

**Scoring:** +100 per safe order, +50 per clue, +100 for the saboteur, +300 for a correct accusation with at least 2 clues (+100 if you guess correctly without proof). Ranks: Recruit, Captain, Master Strategist. Master Strategist requires proof.

---

## Why it belongs on glasses

- **Your viewpoint is the evidence.** Clues are physically hidden behind objects. You find them by leaning and moving around the battlefield, which a laptop screen can't do.
- **It draws in the world.** The battlefield is a miniature that stays anchored in your room like a real object, so you can walk around it.
- **It respects comfort.** The board is placed level, at a fixed distance below eye level. It stays still while you investigate, then moves in front of you for animations and results so you never miss them.

---

## Run it

You don't need SPECS glasses. Everything runs in the Lens Studio preview.

1. Install **Lens Studio 5.25** or later (free, Windows 11 or macOS 12+) from [ar.snap.com/download](https://ar.snap.com/download).
2. Clone or download this repository and open `Base Template.esproj`.
3. In the **Preview** panel, use the SPECS device in **Interactive** mode.
4. Controls in the preview:
   - Click = pinch
   - **W A S D** = move, **Q / E** = down / up
   - Hold **Shift** and move the mouse or trackpad = look around
   - The circular reset arrow returns the camera to the start view

---

## How it was built

1. **Planned** with the Devpost Learn `plan-lens` skill, which interviewed me and wrote the design brief in [`devpost/design-brief.md`](devpost/design-brief.md).
2. **Built** with Claude Code driving Lens Studio through the CLAD plugin and the Lens Studio MCP.
3. **Iterated** through many playtests with friends. Key changes that came from testing:
   - Players guessed instead of looking, so evidence must be pinched, results stopped explaining the answer, and the score rewards proof.
   - Players couldn't tell what clues were, so clue figures were redesigned and text was rewritten in simple English.
   - Players missed animations after leaning, so the board now re-places in front of the player after every order and at every round start, always level.
   - The block world felt flat, so the battlefield got terrain, a backdrop castle, commanders, fire, idle motion and sound.

### Project layout

| Path | What it is |
|---|---|
| `Assets/Scripts/WarTable*.ts` | Game code: flow, rules, rounds, placement, scene building, UI |
| `Assets/Scripts/WarTableRules.ts` | All game text, rounds and scoring |
| `Assets/Scripts/LeafTests/` | LEAF test scenarios |
| `Assets/Scripts/WarTableAutoplay.ts` | Dev-only autoplay mode used to test placement and panels (off by default) |
| `tools/check-detail-visibility.ts` | Checks that decoration never changes what each clue reveals |
| `devpost/design-brief.md` | Design brief written by the skill pack |
| `devpost/audio-credits.md` | Sound sources |

---

## Testing

- **Manual playtesting** in the Lens Studio preview, including first-time players.
- **Autoplay mode** that plays full games from inside the Lens, moves the camera and logs board and panel positions to catch placement and clipping bugs.
- **Visibility checks** that every clue is fully hidden from the starting position and visible from about 30 cm to the side.
- **LEAF scenarios** are included for the main flows. In my environment the LEAF runner often timed out, so these were not all run to completion.

---

## Known limitations

- Tested in the Lens Studio preview only, not on SPECS hardware. Comfort, readability and hand pinching on real glasses are unproven.
- The battlefield sits on a virtual tabletop; it does not detect your real table.
- Rounds are scripted, and Rao is always the traitor in this version.
- Some sound cues (ambience, marching, splash) are wired but silent; only UI sounds are included.

## What's next

- **AI generals:** generals with their own loyalty and motives who can refuse your orders, and a traitor chosen at random each game.
- Placing the battlefield on your real table.
- Voiced generals.

---

## Credits and disclosure

- Built on the Lens Studio **Base Template** with Snap packages (Interaction Kit, UI Kit, Motion, Icons, LEAF).
- Sounds: UI SFX Pack from the Lens Studio Asset Library (see `devpost/audio-credits.md`).
- No other pre-existing code is used. All game code was written during the submission period, generated by Claude Code through CLAD from my design and direction.
