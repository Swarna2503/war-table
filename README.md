# The War Table

**One of your generals is lying. Lean in and find out who.**

A battlefield lies before you. Two generals stand ready to advise their king. One is loyal. The other has secretly sworn allegiance to the enemy.

But neither will confess.

In **The War Table**, you are the king of a miniature battlefield brought to life on your table through AR. Each round, your generals, Rao and Meera, offer conflicting advice. Somewhere among the tents, bridges, and hills lies the truth.

You cannot solve this war by simply choosing who sounds convincing.

You must move. Lean around the terrain. Find what the generals have left out. Gather evidence. And decide whose orders your army should follow.

**Your battlefield. Your judgment. Your kingdom.**

> **Demo video:** https://youtube.com/shorts/CDZIHIsSW6Y?feature=share

---

## The Game

The War Table is a short AR strategy and deduction game built for **Snap SPECS**.

The battlefield appears as a miniature world in front of you. Each round presents a new tactical decision, a hidden clue, and a choice between your two generals.

Your task is to survive three rounds, uncover the truth, and identify the traitor. Every game is drawn afresh, so memorising clues or lines does not help: you have to look.

### How to Play

1. Read the story and instructions, then pinch **Begin**.
2. Listen to Rao and Meera. They give opposite orders, and either may speak first.
3. Lean around the miniature terrain to investigate. The board stays anchored while you search.
4. Find hidden clues and pinch them to collect evidence.
5. Choose a general's order by pinching their banner.
6. Watch your army follow the chosen route as the battlefield moves in front of you.
7. After three rounds, accuse the traitor.

You will receive a verdict, score, rank, and a recap explaining what each clue revealed.

### The Three Rounds

| Round | The Question | What You Might Find Behind It |
|---|---|---|
| **1. The Camp** (tent) | March in, or wait? | An enemy crouching by a fire, or a cold abandoned camp with a dropped spear. |
| **2. The River** (pine) | Use the bridge, or wade across? | A snapped bridge support, or a sound bridge and a sunken cart in white rapids. A hidden saboteur offers bonus points. |
| **3. The Hill** (boulder) | Take the hill, or the valley? | The traitor's man and enemies waiting on the hill, or the traitor's man sending them down to the valley. |

The clues are not placed in front of you. You must change your viewpoint to discover them.

### What Changes Every Game

- Who the traitor is.
- What is hidden in each round.
- Which of rounds 1 and 2 the traitor lies in; the loyal general is honestly wrong in the other.
- Who speaks first, and how each claim is worded.

In round 3 the traitor always gives the wrong order, and the spy behind the boulder wears the traitor's colour.

### Scoring

Your score rewards both strategic decisions and careful investigation.

| Action | Points |
|---|---:|
| Follow a safe order | +100 |
| Collect a clue | +50 |
| Find the hidden saboteur | +100 |
| Correctly accuse the traitor with at least 2 clues | +300 |
| Correctly accuse the traitor without enough proof | +100 |

Your final rank is one of:

- Recruit
- Captain
- Master Strategist

**Master Strategist requires proof.** A lucky guess is not enough to earn the highest rank.

---

## Why AR Glasses?

The War Table was designed around a simple idea:

**What if the evidence could only be found by looking at the world from a different angle?**

### Your viewpoint is the evidence

The clues are physically hidden behind miniature objects. You have to lean around a tent, bridge, or rock to discover what is really happening.

The player's movement is part of the investigation, not just a way to control the game.

### A battlefield in your room

The battlefield is a miniature world that stays anchored in your space. You can move around it and inspect the terrain as though it were a physical object.

### Designed for comfort

The board is placed level, at a fixed distance below eye level, while you investigate.

After an order is chosen, and at the start of each round, the battlefield repositions in front of you for animations and important information.

The investigation stays spatial. The important moments stay visible.

---

## Try It in Lens Studio

You don't need Snap SPECS glasses to play. The game can be explored in the Lens Studio preview.

### Requirements

- Lens Studio 5.25 or later
- Windows 11 or macOS 12+
- A computer capable of running Lens Studio

Download Lens Studio from [the official Snap website](https://ar.snap.com/download).

### Run the Project

1. Clone or download this repository.
2. Open `Base Template.esproj` in Lens Studio.
3. Go to the **Preview** panel.
4. Select the SPECS device and switch to **Interactive** mode.
5. Play using the preview controls below.

### Preview Controls

| Control | Action |
|---|---|
| Click | Pinch |
| W / A / S / D | Move |
| Q / E | Move down / up |
| Shift + mouse or trackpad movement | Look around |
| Circular reset arrow | Return to the starting view |

---

## How It Was Built

The War Table was created for **Learn AR with SPECS (Round 2)** on Devpost.

The project was planned using the Devpost Learn skill pack and built with an AI coding agent through CLAD in Lens Studio.

### From Idea to Game

**1. Planned**

The `plan-lens` skill interviewed me about the game concept and produced the design brief.

See [`devpost/design-brief.md`](devpost/design-brief.md).

**2. Built**

Claude Code drove Lens Studio through the CLAD plugin and Lens Studio MCP.

**3. Tested and Iterated**

The game went through repeated playtests with friends, including people playing for the first time.

Testing changed several important parts of the experience:

- **Players guessed instead of investigating.** Evidence now needs to be pinched, results no longer give away the answer (the recap explains it at the end), and the scoring rewards proof.
- **Players couldn't identify clues.** Clue figures were redesigned and the text was rewritten in simpler English.
- **Players missed animations after leaning.** The board now repositions in front of the player after each order and at the start of every round.
- **The battlefield felt flat.** Terrain, a castle backdrop, commanders, fire, idle motion, and sound were added to give the miniature world more life.

The goal was not just to make a battlefield appear in AR, but to make players want to look closer.

---

## Project Structure

| Path | Description |
|---|---|
| `Assets/Scripts/WarTable*.ts` | Game flow, rules, rounds, placement, scene building, and UI |
| `Assets/Scripts/WarTableRules.ts` | Game text, the random story draw, round definitions, and scoring |
| `Assets/Scripts/WarTableRoundSets.ts` | The hidden scenes of each round, in both variants |
| `Assets/Scripts/LeafTests/` | LEAF test scenarios |
| `Assets/Scripts/WarTableAutoplay.ts` | Development-only autoplay for testing placement and panels |
| `tools/check-detail-visibility.ts` | Checks that every hidden variant is unseen from the start and readable from the side |
| `devpost/design-brief.md` | Design brief created during planning |
| `devpost/audio-credits.md` | Sound source credits |

Autoplay is disabled by default.

---

## Testing

The project includes several ways to check the game beyond simply playing through it.

- **Manual playtesting:** Played in the Lens Studio preview, including first-time players.
- **Autoplay mode:** Runs complete games, moves the camera, and logs board and panel positions to help catch placement and clipping issues. Game `V` plays four fixed stories that cover every variant and checks claims, clue visibility, results, reactions and recaps.
- **Debug story flag:** `DEBUG_STORY` in `WarTableLayout.ts` fixes any part of the random draw; the LEAF scenarios use it.
- **Visibility checks:** Verify that both variants of every clue are hidden from the starting position and can be recognised from approximately 30 cm to the side.
- **LEAF scenarios:** Test scenarios are included for the main game flows.

The LEAF runner frequently timed out in my environment, so not all scenarios completed successfully.

---

## Known Limitations

This is an early version of the game, and there are a few things I haven't been able to verify yet.

- Tested in Lens Studio preview only, not on physical SPECS hardware.
- Comfort, readability, and hand-pinch interactions on real glasses are not yet verified.
- The battlefield uses a virtual tabletop and does not detect a real physical table.
- The three rounds and their two variants are scripted; each game only chooses among them.
- Some sound cues, including ambience, marching, and splash sounds, are wired but silent. Only UI sounds currently play.

---

## What's Next?

The current version establishes the core experience: investigate a miniature battlefield, gather evidence, and make a strategic decision.

Future improvements could make the battlefield more unpredictable.

- **AI generals:** Give each general independent motives, loyalty, and the ability to refuse orders.
- **More variants:** More hidden truths and rounds to draw from.
- **Real-world tabletop placement:** Place the battlefield directly on a physical table.
- **Voiced generals:** Give Rao and Meera distinct voices and personalities.

The long-term idea is to make every battlefield feel like a new mystery.

---

## Credits & Disclosure

- Built using the Lens Studio Base Template.
- Snap packages used: Interaction Kit, UI Kit, Motion, Icons, and LEAF.
- Sound effects: UI SFX Pack from the Lens Studio Asset Library. See [`devpost/audio-credits.md`](devpost/audio-credits.md).
- No other pre-existing code was used.
