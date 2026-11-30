---
status: approved
---

# Design brief: The War Table

<!-- Filled in by plan-lens from the learner's interview. Values marked (default) were proposed by the interviewer and accepted by the learner. -->

## The one spatial moment
I am a king commanding a tiny battlefield on my table. General Rao says "The enemy left. March in." I lean around a large tent and see a red soldier with a spear crouching beside a fire, hidden from my starting view. Then I pinch an order. Over 3 rounds I catch false claims, accuse the traitor and see win or loss. About 2 minutes.

## Why it belongs on glasses
- Uses: draws in the world; leaves your body free.
- Why it's better than the phone or laptop version: the battlefield sits on a table in front of me, and I physically lean and move around it to check each general's claim against clues on the map.

## Product or overlay
- Type: product. The virtual battlefield is the experience.
- What the real version would sense: my real table.
- Stand-in for the preview: a simple flat virtual tabletop. No surface detection.
- Scripted dialogue only. No live AI and no internet.

## Where things live
- Where the user is looking during the main task: at the battlefield, leaning in and around it.
- Tabletop: 50 cm wide, 35 cm deep. Center 80 cm away horizontally and 20 cm below eye level, centered in front of the user at start, then fixed in the world.
- Keep important clues, text and pinch targets away from the near corners.
- Terrain and soldiers: simple shapes. My soldiers white (default), enemy soldiers red (default). Enemy soldiers have the same body shape as mine.
- Generals: Rao (yellow) figure at the far left, Meera (blue) figure at the far right, each on a small stand so both are fully visible from the starting view (soldiers never cover them). Figures must not cover banners or clues (default).
- Claims: centered above the far edge, above the banner area, with the whole panel inside the starting view.
- Order banners: large and upright along the far edge, centered 14 cm left and right of the middle, each under 18 cm wide, about 9 cm tall (default). Rao is always left, Meera always right. Two short lines each: general's name, then the order, in the general's colour.
- Soldier counter: small, centered below the banners, without covering clues. Reads "Soldiers: 12" (default).
- Fixed on the table: opening lines, round label, claims, order banners and the soldier counter. This text is upright, turns to face me, and is large enough to read from the starting position (letters about 2 cm tall (default); the round label is smaller).
- In front of my current view: result lines, the accusation question and buttons, the ending text and "Play again". Each appears centered in whatever I am looking at, about 1 m away, facing me, drawn over the board. It stays still, and follows smoothly only when part of it leaves my view, until it is all on screen again.
- Clues can be revealed by moving about 30 cm to the left or right, without going behind the banners.

## Hands and input
- Pinch is the only input.
- Give an order: pinch one banner once. It highlights, the other disappears, and the choice is final.
- Accuse: pinch "Rao" or "Meera" (same positions as the banners (default)).
- Restart: pinch "Play again" on the end screen.
- All pinch targets (banners, accusation buttons, Play again) must work by distance targeting and pinch, without reaching to touch them.
- Order banners stay fixed on the table.
- Targets are big and highlight when aimed at.
- Voice: none.

## Rounds

| Round | Claims, in speaking order (default order) | Banners | Clue on the board | False claim | Correct order |
|---|---|---|---|---|---|
| 1 | Rao: "The enemy left. March in." / Meera: "It's too quiet. Wait here." | "March in" (Rao, left) / "Wait here" (Meera, right) | A crouching red soldier with a spear behind a large tent, beside a clear fire | Rao | Wait here |
| 2 | Meera: "The bridge is safe. Use it." / Rao: "Walk through the river instead." | "Walk in river" (Rao, left) / "Use bridge" (Meera, right) | A simple flat bridge with a clear gap and its fallen support, behind a pine tree | Meera (honest mistake) | Walk in river |
| 3 | Rao: "My man holds the hill. Go up." / Meera: "Go through the valley." | "Go uphill" (Rao, left) / "Use valley" (Meera, right) | Behind a large rock on the hill, three red soldiers with spears hiding, and Rao's man in yellow pointing them toward the path | Rao (deliberate) | Use valley |

- Rao is the secret traitor.
- Only the current round's clue is visible. It is on the board from the start of the round, with no highlight or marker.
- Each clue is hidden or unnoticeable from the starting view, and obvious after moving 30 cm to at least one side (rounds 1 and 2: either side; round 3: the right side). Apart from the tent, tree and rock that hide them, upright pieces never hide clues or banners.

## When things show
- Opening, before round 1 (including after "Play again" (default)): "One general is a traitor." appears alone for 3 seconds, then "Red soldiers are enemies." appears alone for 3 seconds.

Then, each round:
1. "Round 1 of 3" (2 of 3, 3 of 3): small label, smaller than other text, for 1 second.
2. First claim: name and sentence for 4 seconds, then disappears. Then the second claim, the same way.
3. Round 1 only: "Look closer, then pinch" appears alone for 3 seconds, after Meera's claim and before the banners.
4. Investigation: only the two banners and the soldier counter show. No timer; I can lean and move as long as I want.
5. After the pinch: soldiers move for about 3 seconds. Good order: they stay safe or gain ground, no losses.
   - Bad order in rounds 1 and 3: red enemies appear at the place concerned (beside the tent, on the front of the hill), and 3 soldiers (default) fall flat and fade.
   - Bad order in round 2: 3 soldiers (default) walk onto the bridge, the bridge visibly collapses into the river, and the soldiers on it fall with it and fade. The bridge stays down until the next round.
   - Round 2 shows no enemies, whichever order I give.
6. The counter updates and one short line says what happened, in front of my current view, for 4 seconds. The next round starts automatically.
7. A wrong choice costs soldiers but never ends the game early.
8. After round 3: "Who is the traitor?" (default) with "Rao" and "Meera", in front of my current view. The round 3 clue stays on the board until I pinch (default).
9. End screen, in front of my current view: accusing Rao wins; accusing Meera loses. Either way one short line explains the yellow soldier: "Rao's man helped the enemy." Then "Play again", which restarts from round 1 with 12 soldiers (default).

Result lines:

| Round | Good order | Bad order |
|---|---|---|
| 1 | "Safe! An enemy hid behind the tent." | "Ambush! An enemy hid behind the tent." |
| 2 | "Safe! The bridge was broken." | "The broken bridge fell!" |
| 3 | "Safe! Enemies waited on the hill." | "Ambush! Enemies waited on the hill." |

- Table text and banners must never cover the clue from the starting view or the leaning view. The surfaces shown in front of my view may cover part of the board.
- If something needs attention out of view: none.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. From the starting view, both banners, all claims, the counter and the playing area are fully visible, and each claim is readable before the banners show. Empty near corners may be clipped. Nothing important is placed there.
2. In round 1 the soldier is hidden from the starting view and obvious when I move 30 cm to the side of the tent. Rounds 2 and 3 clues work the same way (round 3 from the right).
3. Pinching either banner once locks the choice, moves the soldiers, updates the counter, and starts the next round automatically (after round 3, the accusation).
4. After round 3 I can accuse Rao or Meera, see the correct win or loss screen with the explanation centered in my current view, even from a side angle, and nothing gets cut off at the edges.
5. I can play from start to finish three times in a row, using "Play again", choosing differently, with no errors, stuck states or soldier counts that look wrong.

## Stretch goal (only after all done criteria pass)
- One optional hint, unlocked by choosing 1 of 3 real-life tasks and pinching Done. Honor system: no detection, no points.
- The three tasks, the hint text and when it is offered are not decided. Do not build this until the learner supplies them.

## Out of scope
- Real surface detection, live AI, voice, internet.
- Any input other than pinch.
- Round timers, clue highlighting, points.
- Deadline is Dec 7, so keep the scope minimal.

## Risks and open questions
- Accepted: about 7 cm of each near corner of the tabletop is likely to be outside the starting view. Keep those corners empty and the playing area inside the view.
- Claims disappear after 4 seconds with no replay. A player who glances away only has the order on the banner.
- Feel unproven without glasses: text readability, pinching banners about 1 m away, comfort while leaning and moving.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
