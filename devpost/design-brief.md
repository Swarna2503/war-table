---
status: approved
---

# Design brief: The War Table

<!-- Filled in by plan-lens from the learner's interview. Values marked (default) were proposed by the interviewer and accepted by the learner. -->

## The one spatial moment
I am a king commanding a tiny battlefield on my table. General Rao says "The enemy left. March in." I move to one side of a large tent and see a red soldier with a spear crouching beside a fire, hidden from my starting view. Then I pinch an order. Over 3 rounds I catch false claims, accuse the traitor and see win or loss. A few minutes, at my own pace.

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
- Generals: Rao (yellow) figure at the far left, Meera (blue) figure at the far right, each on a small stand so soldiers and panels never cover them from the starting view. Figures must not cover banners or clues (default).

Fixed on the table, above or along the far edge. This text is upright, turns to face me, and is large enough to read from the starting position (letters about 2 cm tall (default); the round label is smaller):
- Round label and claims: centered above the far edge, with the whole claim panel inside the starting view. Each claim sentence is on two short lines under the name.
- "Next" under a claim: centered, below the claim panel.
- Order prompt: centered above the order banners, on two short lines.
- Order banners: large and upright, centered 14 cm left and right of the middle, each under 18 cm wide, about 9 cm tall (default). Rao is always left, Meera always right. Two short lines each: general's name, then the order, in the general's colour. They stay fixed on the table.
- Soldier counter: small, centered below the banners. Reads "Soldiers: 12" (default).

In front of my current view: the start screen with "Begin", "Move back to the center.", each result with "Next", the accusation question and buttons, and the ending text with "Play again".
- Each appears about 1 m away, facing me, in the upper part of my view and just above the board, so it covers no part of the board, generals or counter, and is fully visible when it appears. It is drawn over the board.
- It stays still for small head movements. It follows smoothly once I have turned about 15 degrees to either side, or raised my view that far. After a raise, it comes back down when I do.
- It never moves while I am aiming at it.
- Looking down at the board never pulls it down over the board, so it can leave the top of my view. If it has to appear while I am looking down, it is kept in view, and lifts clear of the board once there is room.
- A panel that replaces one I am facing appears in the same direction.

## Hands and input
- Pinch is the only input.
- Start: pinch "Begin" on the start screen.
- Move on: pinch "Next" after each claim and after each result.
- Give an order: pinch one banner once. It highlights, the other disappears, and the choice is final.
- Accuse: pinch "Rao" or "Meera".
- Restart: pinch "Play again" on the end screen.
- Every pinch target (Begin, Next, banners, accusation buttons, Play again) works by distance targeting and pinch, without reaching to touch it.
- Targets are big and highlight when aimed at. Each acts once each time it appears.
- Voice: none.

## Rounds

| Round | Claims, in speaking order (default order) | Banners | Clue on the board | False claim | Correct order |
|---|---|---|---|---|---|
| 1 | Rao: "The enemy left. March in." / Meera: "It's too quiet. Wait here." | "March in" (Rao, left) / "Wait here" (Meera, right) | A crouching red soldier with a spear behind a large tent, beside a clear fire | Rao | Wait here |
| 2 | Meera: "The bridge is safe. Use it." / Rao: "Walk through the river instead." | "Walk in river" (Rao, left) / "Use bridge" (Meera, right) | A simple flat bridge with a clear gap and its fallen support, behind a pine tree | Meera (honest mistake) | Walk in river |
| 3 | Rao: "My man holds the hill. Go up." / Meera: "Go through the valley." | "Go uphill" (Rao, left) / "Use valley" (Meera, right) | Behind a large rock on the hill, three red soldiers with spears hiding, and Rao's man in yellow pointing them toward the path | Rao (deliberate) | Use valley |

- Rao is the secret traitor.
- Only the current round's clue is on the board. It is there from the start of the round, with no highlight or marker.
- Each clue is hidden from the starting view and obvious after moving about 30 cm to the side, without going behind the banners. Round 1: either side. Round 2: either side; each side shows one broken end better. Round 3: Rao's man and all three red soldiers show clearly together from either side.
- Apart from the tent, pine tree and rock that hide them, upright pieces never hide clues or banners. Text and buttons never cover a clue from the starting view or from 30 cm to either side.

## When things show
- Start screen, at launch and after "Play again". It stays until I pinch "Begin":
  - "One general is a traitor."
  - "Move left or right to find clues."
  - "Then choose who to trust."
  - Smaller, under them: "Red soldiers are enemies."

Then, each round. Only the round label and the soldiers' movement are timed; everything else waits for me.
- At the start of rounds 2 and 3, if I am more than about 8 cm from the starting viewing position, that round's board objects stay hidden and "Move back to the center." shows. The round appears once I am back. The camera is never moved, and leaning afterwards does not hide it.
1. "Round 1 of 3" (2 of 3, 3 of 3): small label, smaller than other text, for 1 second.
2. First claim: name and sentence, with "Next". It stays until I pinch "Next". Then the second claim, the same way. Claims cannot be replayed.
3. Investigation: the two banners, the soldier counter and "Check both sides. Then pick an order." This shows in every round while both banners are up. No timer; I can lean and move as long as I want.
4. After the pinch: the chosen banner stays, the other banner and the prompt disappear, and soldiers move for about 3 seconds. Good order: they stay safe or gain ground, no losses.
   - Bad order in rounds 1 and 3: red enemies appear at the place concerned (beside the tent, on the front of the hill), and 3 soldiers (default) fall flat and fade.
   - Bad order in round 2: 3 soldiers (default) walk onto the bridge, the bridge visibly collapses into the river, and the soldiers on it fall with it and fade. The bridge stays down until the next round.
   - Round 2 shows no enemies, whichever order I give.
5. The counter updates, and one short line says what happened, with "Next". It stays until I pinch "Next", which starts the next round (after round 3, the accusation). The board stays as the movement left it.
6. A wrong choice costs soldiers but never ends the game early.
7. After round 3: "Who is the traitor?" (default) with "Rao" and "Meera". The round 3 clue stays on the board until I pinch (default).
8. End screen: accusing Rao shows "You win!", accusing Meera shows "You lose." Either way one short line explains the yellow soldier: "Rao's man helped the enemy." Then "Play again", which returns to the start screen and a new game with 12 soldiers (default).

Result lines:

| Round | Good order | Bad order |
|---|---|---|
| 1 | "Safe! An enemy hid behind the tent." | "Ambush! An enemy hid behind the tent." |
| 2 | "Safe! The bridge was broken." | "The broken bridge fell!" |
| 3 | "Safe! Enemies hid behind the rock." | "Ambush! Enemies hid behind the rock." |

- If something needs attention out of view: none.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. The start screen and "Begin" are fully visible, and stay until I pinch "Begin". From the starting view, both banners, all claims with "Next", the order prompt, the counter and the playing area are fully visible. Each claim stays until I pinch "Next", and both come before the banners. Empty near corners and sides of the tabletop may be clipped. Nothing important is placed there.
2. In round 1 the soldier is hidden from the starting view and obvious when I move 30 cm to the side of the tent. Rounds 2 and 3 clues work the same way (round 3 from both sides).
3. Pinching either banner once locks the choice, moves the soldiers, updates the counter and shows the result. The result stays until I pinch "Next", which starts the next round, once I am back at the starting viewing position (after round 3, the accusation).
4. After round 3 I can accuse Rao or Meera and see the correct win or loss screen with the explanation, from the starting position or 30 cm to either side. Panels in front of my view are fully visible when they appear and cover nothing on the board.
5. I can play from start to finish three times in a row, using "Play again", choosing differently, with no errors, stuck states or soldier counts that look wrong.

## Stretch goal (only after all done criteria pass)
- One optional hint, unlocked by choosing 1 of 3 real-life tasks and pinching Done. Honor system: no detection, no points.
- The three tasks, the hint text and when it is offered are not decided. Do not build this until the learner supplies them.

## Out of scope
- Real surface detection, live AI, voice, internet.
- Any input other than pinch.
- Round timers, clue highlighting, points, replaying a claim.
- Deadline is Dec 7, so keep the scope minimal.

## Risks and open questions
- Accepted: the near corners and part of the near sides of the tabletop are outside the starting view. Keep them empty and the playing area inside the view.
- Claims have no replay. After "Next", a player only has the order on the banner.
- The panels in front of the view are wide, so a head turn of a few degrees can cut off an edge before they follow. Looking far down, or walking without turning, can leave one partly out of view.
- Feel unproven without glasses: text readability, pinching targets about 1 m away, comfort while leaning and moving, panels drawn over the board.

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
