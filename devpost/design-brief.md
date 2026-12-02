---
status: approved
---

# Design brief: The War Table

<!-- Filled in by plan-lens from the learner's interview. Values marked (default) were proposed by the interviewer and accepted by the learner. -->

## The one spatial moment
I am a king commanding a tiny battlefield on my table. General Rao says "The enemy left. March in." I move to one side of a large tent and see a red soldier with a spear crouching beside a fire, hidden from my starting view. I pinch the soldier to mark it as evidence, then pinch an order and watch my army walk the route I chose. Over 3 rounds I catch false claims, collect proof, accuse the traitor and see my score and rank. A few minutes, at my own pace.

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
- Tabletop: 50 cm wide, 35 cm deep. Center 80 cm away horizontally and 20 cm below eye level, centered in front of the user. It is re-placed there, facing the user, at Begin and at the start of every round (see "Auto-recenter"); never during a round.
- Keep important clues, text and pinch targets away from the near corners.
- Look: a detailed miniature on a wooden table, lit by a low, warm light with soft ground shadows. No suitable soldier, general, tent, bridge, pine or boulder model exists in the Lens Studio Asset Library (the Medieval, Camping and Nature packs hold only sticker-style props), so every piece keeps its simple low-poly shape and gets better materials and surface detail instead.
- Soldiers: my soldiers white (default), enemy soldiers red (default), the same body shape. Each has boots, belt, steel shoulders and helmet, a face, and a small round shield on the chest, all inside the same 1.8 x 4 x 1.4 cm size. The red clue figures wear the same boots, belt, shoulders and helmet as thin plates on their own skin, so their size, shape and place do not change.
- Generals: Rao (yellow) commander at the far left, Meera (blue) commander at the far right, each in the soldiers' style but 1.3 times taller (boots, belt, steel shoulders, chest shield), standing on a small round platform so soldiers and panels never cover them from the starting view. Each has a steel helmet with a tall plume, a deeper-shade cape and a raised sword, and slowly turns the head. A flag of their colour waves beside each army. Figures must not cover banners or clues (default).  No labels under the figures.
- Hiding pieces keep their outline exactly; only the surface changes. Tent: fabric texture, roof seams, side stripes, ridge and door poles, low guy ropes. Boulder: rock texture and small stones at its foot. Pine: layered branches (the same cone cut into alternating shades). Bridge: planks, posts and rope rails (stopping 1.5 cm short of the gap so the broken ends show as before).
- Fire: logs, flickering flame tongues, small smoke puffs and a soft orange light on the ground, all inside the fire's own box except the light and smoke.
- Depth: along the far edge only, beyond the table (nothing in front of it), a meadow strip with low distant hills, a small enemy castle (walls, four towers with red roofs, a gate, a keep with a red flag) and a row of pines, all under 9.2 cm so the banners sit clear above. Along the two side edges: fence posts with rails and a few bushes. None of it is in any clue sight line (the far edge lies behind every clue seen from the start zone and from 30 cm to either side); `tools/check-detail-visibility.ts` counts all of it as blockers and still reports no change.
- Terrain: meadow with grass texture, tufts and small stones, dirt paths, and a river that is darker blue in the middle with sloped banks and slowly moving ripples. Tufts, stones and paths stay out of every clue's sight line. A wooden table edge (planked rim and sides) frames the board.
- Idle motion: soldiers shift weight, generals turn their heads, flags wave, flames flicker, smoke rises, ripples drift. Nothing moves in a way the army, the clues or the UI depend on.
- Sound: click on each button, a chime when a clue or the saboteur is marked, a win sound and a lose sound. Free UI SFX Pack from the Asset Library; other cues stay silent.
- Clue visibility is unchanged: `tools/check-detail-visibility.ts` proves every clue and the saboteur has exactly the same visible fraction with and without the decoration, from the 27 corners, edges and centre of the 8 cm start zone and from 15, 22 and 30 cm to either side, and all are 0 from the start zone.

Fixed in the world, above or along the far edge, and tied to the board: it moves with it on every recenter (banners, order prompt, status line, speech bubbles and Next buttons, the clue ticks and every clue object). All of it is upright and turns smoothly (yaw only, never tilted) to face me as I move, but never changes position between recenters. It is large enough to read from the starting position (letters about 2 cm tall (default); the round label and the status line are smaller):
- Round label: centered above the far edge, below the top line.
- Claims and reactions: a speech bubble above the speaking general's figure (Rao left, Meera right), 24 cm wide, with a small tail pointing down at the figure. Name in the general's colour, then the sentence on two short lines. The bubble sits high enough that it, its tail and its Next button never cover a clue from the starting zone or from 30 cm to either side (the button also clears the tops of the tent, pine and boulder), and it stays inside the starting view.
- "Next" under a claim: just under the bubble, on the side toward the middle (the tail is on the other side).
- Order prompt: centered above the order banners, below the top line, on two short lines.
- Order banners: large and upright, centered 14 cm left and right of the middle, each under 18 cm wide, about 9 cm tall (default), pushed back behind the far edge (26 cm behind the middle of the table) and raised (centre 20.5 cm above the table), above the backdrop so the whole battlefield is clear. The order prompt sits above them (centre 29.4 cm up) and the status line above that (centre 34.9 cm up), all on the board's far line with clear gaps, so nothing overlaps from the start view or from 30 cm to either side. Rao is always left, Meera always right. Two short lines each: general's name only ("Rao" / "Meera"), then the order, in the general's colour. They stay where they are and only turn.
- "Clue secured!" (or "Saboteur found!" / "Bonus points!"): a small note centered low on the far edge, clear of every clue, shown for about 1.5 seconds, with a small tick above the clue.
- Round 1 only: when the investigation starts, a note "The board stays still." / "Lean around it to find clues." shows for 4 seconds (the same low far-edge spot as "Clue secured!", drawn over the board, clear of the banners and top stack). No hint in rounds 2 and 3.

Top line (the status line): one small line, "Soldiers 12 · Evidence 0 · Score 0", shown only during the investigation, while the order banners are up. It is the top of the investigation stack (status line, then the order prompt, then the banners), fixed above the far edge like them, so it moves with the board on every recenter and turns smoothly (yaw only, never tilted) to face me as I move, without changing position. Hidden whenever a speech bubble, warning, result, accusation, verdict, ending or recap panel is showing, and during the round label, movement and start screen. It is smaller than the other text (about 26 cm wide).

In front of my current view: the start screen with "Begin", each result with "Next", the accusation question and buttons, the score screen and the recap pages with "Next", and the last screen with "Play again".
- Each appears about 1 m away, facing me, in the upper part of my view and just above the board, so it covers no part of the board, generals or top line (the top line keeps the top edge of the view, so these panels stay a little lower than it), and is fully visible when it appears. It is drawn over the board.
- It stays still for small head movements. It follows smoothly once I have turned about 15 degrees to either side, or raised my view that far. After a raise, it comes back down when I do.
- The board itself (outside the investigation) follows lazily: once its centre is more than 8 degrees (yaw) from the view centre, or my eye height changed by more than 10 cm, it glides (about 0.5 s) to the shared placement for the current camera pose, with everything tied to it. During the investigation it never moves.
- It never moves while I am aiming at it.
- Looking down at the board never pulls it down over the board, so it can leave the top of my view. If it has to appear while I am looking down, it is kept in view, and lifts clear of the board once there is room.
- A panel that replaces one I am facing appears in the same direction.

## Hands and input
- Pinch is the only input.
- Start: pinch "Begin" on the start screen.
- Mark evidence: pinch the round's clue (the red soldier, the snapped support, Rao's man) from a spot where it can be seen. Clues never glow or highlight and have a generous pinch area, but a pinch counts only when the clue is actually visible, not through the tent, bridge or rock. Pinching it from the starting view, where it is hidden, does nothing. Each clue counts once.
- Bonus: the round 2 saboteur is pinched the same way. +100, not evidence.
- Move on: pinch "Next" after each claim, each result, the score screen and each recap page.
- Give an order: pinch one banner once. It highlights, the other disappears, and the choice is final. There is no warning: pinching a banner always gives the order at once.
- Accuse: pinch "Rao" or "Meera". Any 2 pieces of evidence count as proof (the saboteur does not count). Both buttons are dimmed with fewer than 2 clues, but an accusation is never blocked: pinching Rao or Meera always accuses immediately, with no warning. A correct accusation with fewer than 2 clues earns +100 instead of +300.
- Restart: pinch "Play again" on the last screen.
- Recenter button: a small "Recenter" button sits just below the front edge of the table, centred, in every phase after Begin (not on the start screens, not during a re-placement). Pinching it fades the board out, re-places it for the current camera pose (the same shared placement as below) and fades it in. It shares its spot with no other panel (all others sit above the board or above its skyline). When a result appears, the board is also re-placed this way (fade), so board and result are centred together even if I turned during the movement.
- Auto-recenter: at Begin, at the start of every round and when a new game starts, the board fades out over 0.3 s, is re-placed 80 cm in front of my current head position and 20 cm below eye level, facing me, the start zone is reset there, and it fades in over 0.3 s (the new round's pieces appear during the fade-in). The board is never re-placed during a round. Placement is one function for every case (Begin, every round start, Play again, the first placement after a lens reset, and a camera reset on the start screen): the board fades out, waits until the camera has held still for a few frames (at most 1.5 s), reads the camera pose at that moment, places itself 80 cm ahead (yaw only, level) and 20 cm below, moves every board-tied surface with it, puts any panel in front of the view back in front of the camera, and fades in. Earlier causes of "the board is off to one side": the first placement ran its own settle-and-timeout code on whatever pose the camera had just after a reset, a camera reset on the start screen never re-placed anything, and the story panel (which follows the view, not the board) was never put back in front of the camera when the board moved. While the start screen is showing, the same function runs again whenever the camera is steady and differs from the pose the board was placed for by over 2 cm or 2 degrees. If I look too steeply up or down to tell my heading, it stays where it was.
- Every pinch target (Begin, Next, banners, clues, accusation buttons, Play again) works by distance targeting and pinch, without reaching to touch it.
- Targets are big and highlight when aimed at. Each acts once each time it appears (a clue once per game).
- Voice: none.

## Rounds

| Round | Claims, in speaking order (default order) | Banners | Clue on the board | False claim | Correct order |
|---|---|---|---|---|---|
| 1 | Rao: "The enemy left the camp. March in." / Meera: "It is too quiet. Wait here." | "March In" (Rao, left) / "Wait Here" (Meera, right) | A crouching red soldier with a spear behind a large, tall tent, beside a clear fire. Evidence: the red soldier | Rao | Wait here |
| 2 | Meera: "The bridge is safe. Use it." / Rao: "Walk through the river instead." | "Cross River" (Rao, left) / "Use Bridge" (Meera, right) | A simple flat bridge with a clear gap and its fallen support, behind a large, tall pine tree. Evidence: the snapped support. Bonus: a small red enemy saboteur (70% of a soldier, crouched) with an axe, mostly hidden in the shadow under the bridge deck beside the snapped support (+100, not evidence) | Meera (honest mistake) | Walk in river |
| 3 | Rao: "My man holds the hill. Go up." / Meera: "Go through the valley." | "Take Hill" (Rao, left) / "Take Valley" (Meera, right) | Behind a large, tall boulder at the front of the hill, three red soldiers with spears hiding, and Rao's man in yellow pointing them toward the path. Evidence: Rao's man | Rao (deliberate) | Use valley |

- Rao is the secret traitor.
- Only the current round's clue is on the board. It is there from the start of the round, with no highlight or marker.
- Each clue is fully hidden from every position within the 8 cm start zone (the same zone as "back in the center"), including head height and its four corners, and obvious after moving about 30 cm to the side, without going behind the banners. Round 3's boulder is wide and tall enough to do this, and narrow enough at the height of the soldiers that a 30 cm move to either side looks past it. Round 1: either side. Round 2: either side; each side shows one broken end better. Round 3: Rao's man and all three red soldiers show clearly together from either side.
- The saboteur (70% of a soldier: about 1.3 x 2.8 x 1 cm, crouched, in the soldiers' style) kneels on Rao's (left) side of the river, behind a bush near the left bank (x about -17.5, 13.5 cm behind the middle line). He is fully hidden from the 8 cm start zone (0 from all 27 test eyes) and visible only from about 30 cm to the left (about 45% of him; 20% from 22 cm left, 7% from 15 cm left; 0 from 15 and 30 cm right, a sliver from 22 cm right). He blocks no clue; every clue's visible fraction is unchanged.
- Apart from the tent, pine tree and boulder that hide them, upright pieces never hide clues or banners. Text and buttons never cover a clue from the starting view or from 30 cm to either side.

## When things show
- Start screen, at launch and after "Play again". It stays until I pinch "Begin":
  - Page 1 (story, with "Next"): "War stands at your gates." / "Rao and Meera command your armies." / "One secretly serves the enemy."
  - Page 2 (with "Begin"): "Lean around objects to inspect." / "Pinch clues to collect evidence." / "Two clues help prove betrayal." / "Good orders and clues earn points."
  - Smaller, under them: "Red soldiers are enemies." and "Tap Recenter if the board looks off."

Then, each round. Only the round label and the soldiers' movement are timed; everything else waits for me.
- Before Begin's round 1 and before rounds 2 and 3 the board is re-placed in front of me with a fade (Auto-recenter above); there is no "move back" message and the camera is never moved.
1. "Round 1 of 3" (2 of 3, 3 of 3): small label, smaller than other text, for 1 second.
2. Rounds 2 and 3 only: two short reactions, each with "Next". First the general followed last round says one short line about being trusted, then the other about being ignored. They never say whether the last order was right. Rao sounds slightly too eager.
   - Round 2: Rao trusted "Your trust honors me, sire." Rao ignored "You chose another, sire. / I await orders." Meera trusted "Thank you, my king. / I remain watchful." Meera ignored "As you wish, sire. / I hope I'm wrong."
   - Round 3 reactions depend on the round 2 order, Meera first, then Rao, each with Next. Followed Rao: Meera "Rao was right. / I missed the snapped post." Rao "Trust me again, sire. / I won't fail you." Followed Meera: Meera "I misjudged the bridge. / Forgive me, sire." Rao "Meera nearly drowned / your army, sire."
3. First claim: a speech bubble over its speaker with name and sentence, and "Next" under it. It stays until I pinch "Next". Then the second claim, the same way. Claims cannot be replayed.
4. Investigation: the two banners, the top line and "Look behind things, then choose." (one line) This shows in every round while both banners are up. No timer; I can lean and move as long as I want.
5. After the pinch: the chosen banner stays, the other banner and the prompt disappear, and the soldiers walk the chosen route for about 3 seconds, ending at the destination. The route shows the choice, since the result will not explain it:
   - Round 1, "Wait here": the soldiers stay put. "March in": they walk to the front corners of the tent.
   - Round 2, "Walk in river": the soldiers walk straight across the river, visibly in the water and partly sunk, and end on the far bank (the two sides swap banks, in separate lanes). Not sideways along the land. The pine is hidden while they cross, so the crossing can be seen, and comes back with the result. "Use bridge": three soldiers walk onto the bridge, and the bridge visibly collapses into the river with them; the others stay put.
   - Round 3, "Use valley": they walk along the valley road beside the hill. "Go uphill": they climb onto the hill toward the boulder.
   - Good order: no losses. Bad order in rounds 1 and 3: red enemies step out at the place concerned (beside the tent, on the front of the hill) while the army arrives, and 3 soldiers (default) fall flat and fade. Bad order in round 2: see above; the bridge stays down until the next round. Round 2 shows no enemies, whichever order I give.
6. The top line updates, and the result shows only the outcome, with "Next". It stays until I pinch "Next", which starts the next round (after round 3, the accusation). The board stays as the movement left it. No explanation: the recap explains each clue at the end.
7. A wrong choice costs soldiers but never ends the game early.
8. Evidence: a clue can be pinched once it is visible, in any step from the round label to the accusation (round 3's clue stays on the board until I accuse). "Clue secured!" and a small tick above the clue show briefly and the top line updates. The saboteur works the same way: "Saboteur found!" / "Bonus points!", +100, the evidence count stays.
9. After round 3: "Three battles tested your trust." / "Who betrayed your kingdom?" with "Rao" and "Meera", dimmed until any 2 clues are marked (pinching earlier still accuses at once). The round 3 clue stays on the board until I pinch (default).
10. Score: +100 per safe order, +50 per evidence marked, +100 for the saboteur, +300 for a correct accusation (+100 if made with fewer than 2 clues, +0 if wrong). Best possible: 850.
11. Ending, four parts, each waiting for a pinch:
   - Verdict, with "Next". Win (accusing Rao): "Rao is caught. The enemy paid him. Your city stands." Lose (accusing Meera): "Meera is jailed. Rao opens the gates. Your city falls."
   - Score screen with "Next". Title: correct accusation with 2+ clues "Victory!"; correct with fewer than 2 clues "Lucky guess"; wrong accusation "Defeat.". Then only "Score N", the rank, and its line (no breakdown lines). Rank: under 400 "Recruit", 400-749 "Captain"; "Master Strategist" needs 750+ points AND a correct accusation with 2+ clues, otherwise the rank is capped at "Captain". Rank lines: Recruit "You are learning the art of war." / Captain "You lead with skill and courage." / Master Strategist "You saw through the enemy's plan."
   - Recap: one page per round , each titled by round ("The Hidden Soldier", "The Broken Bridge", "The Hill Ambush") and explaining that round's clue and who lied, each with "Next".
   - Last screen: the same title, the total score and the rank again, with "Play again" (which returns to the start screen and a new game with 12 soldiers and no score or evidence (default)) .

Result lines (only the outcome):

| Round | Good order | Bad order |
|---|---|---|
| 1 | "Your army is safe." | "Ambush! 3 soldiers lost." |
| 2 | "Your army is safe." | "The bridge falls! 3 soldiers lost." |
| 3 | "Your army is safe." | "Ambush! 3 soldiers lost." |

Recap pages:
- Round 1, "The Hidden Soldier": "An enemy hid behind the tent." / "Rao's claim was false." / "Meera was right to wait."
- Round 2, "The Broken Bridge": "A saboteur snapped the bridge." / "Meera missed it, honestly." / "Rao's river route was safe."
- Round 3, "The Hill Ambush": "Rao's man signaled the enemy." / "They hid behind the rock." / "Rao planned the ambush."

Note: the best possible score is 850 (3 safe orders, 3 clues, the saboteur, the correct accusation), so "Master Strategist" (750, with a proven correct accusation) can be reached.

- If something needs attention out of view: none.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. The start screen and "Begin" are fully visible, and stay until I pinch "Begin". From the starting view, both banners, all claims with "Next", the order prompt, the top line and the playing area are fully visible. Each claim stays until I pinch "Next", and both come before the banners. Empty near corners and sides of the tabletop may be clipped. Nothing important is placed there.
2. In round 1 the soldier is hidden from every position in the 8 cm start zone, corners and head height included, and obvious when I move 30 cm to the side of the tent. Rounds 2 and 3 clues work the same way (round 3 from both sides).
3. Pinching either banner once locks the choice, walks the soldiers along the chosen route, updates the top line and shows the outcome only. The result stays until I pinch "Next", which starts the next round, once I am back at the starting viewing position (after round 3, the accusation).
4. After round 3 I can accuse Rao or Meera, once round 3's clue is marked, and see the correct win or loss, the score and rank, the three recap pages and Play again, from the starting position or 30 cm to either side. Panels in front of my view are fully visible when they appear and cover nothing on the board.
5. Each clue and the saboteur can be pinched once when visible and not when hidden, an accusation needs any 2 clues, and the top line and final score follow the point values above.
6. I can play from start to finish three times in a row, using "Play again", choosing differently, with no errors, stuck states, or soldier counts or scores that look wrong.

7. From the starting position and from 30 cm to the left and right (looking at the claim), every speech bubble, Next button, banner, prompt and the top line is readable, faces me and is not clipped, and none of them covers a clue. At Begin and at each round start the board fades out, re-places itself 80 cm ahead and 20 cm below my head, facing me, and fades in; clues are hidden from the new start zone and visible from 30 cm to either side. There is no Recenter button, and the board never moves during a round. The status line shows only during the investigation and never overlaps a bubble, warning, result or the order prompt.

## Stretch goal (only after all done criteria pass)
- One optional hint, unlocked by choosing 1 of 3 real-life tasks and pinching Done. Honor system: no detection, no points.
- The three tasks, the hint text and when it is offered are not decided. Do not build this until the learner supplies them.

## Out of scope
- Real surface detection, live AI, voice, internet.
- Any input other than pinch.
- Round timers, clue highlighting, replaying a claim.
- Deadline is Dec 7, so keep the scope minimal.

## Risks and open questions
- Accepted: the near corners and part of the near sides of the tabletop are outside the starting view. Keep them empty and the playing area inside the view.
- Claims have no replay. After "Next", a player only has the order on the banner.
- The panels in front of the view are wide, so a head turn of a few degrees can cut off an edge before they follow. Looking far down, or walking without turning, can leave one partly out of view.
- The preview camera sees only about 32 degrees across (a 36.6 degree vertical view at aspect 0.88), so the bubbles are only 24 cm wide with smaller text (about 1.7 cm letters) to stay inside it. From 30 cm to the side the claim is fully visible when I look toward it, not when I keep looking at the middle of the board.
- Looking steeply down at the board can leave a panel in front of the view close to the status line, which waits in the top 6 degrees. It never clips; it can briefly overlap while moving.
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

- Investigation stack (status line, order prompt, banners) sits low enough that all three are fully inside the view from the start position, with clear gaps, without covering the battlefield or clues.
