# ВОРМ (Vorm)

## Owner console update

**Setup (once per owner browser/headset):**
1. Upload the contents of the game ZIP to your HTTPS GitHub Pages site. **Do not upload the separately delivered private owner key file.**
2. On your Quest browser, open the same deployed site with `/owner-setup.html` at the end of the repository path. Choose the private owner key text file, or paste only its private token. Select **Verify this device**.
3. Open the game, go to the Grasslands computer, select **CODES**, type `OISH54T6`, and press ENTER. The owner menu opens only if the cryptographic device check succeeds.
4. Use the right stick click to toggle the menu and the right controller trigger to select buttons. Left stick click remains the regular settings menu. Lock Owner Menu requires entering the code again.

### Menu
- **Spawns:** summon Mimic or Blood on the current level, reposition/restore the Siphus pair in Poolrooms, trigger the Roamer watcher in Vents or Poolrooms, clear active monsters, restore normal spawns. Existing NPC limits are preserved; commands do not create unlimited duplicates.
- **Teleports:** yourself to each level spawn or the current exit. Existing door fades are used; unsafe destinations fall back to a safe nearby point or spawn.
- **Global teleports:** send everyone in your current room to a level spawn, your location, or current exit. Press the same button twice within six seconds to confirm.
- **Events:** black screen, everyone looks, copy, level-specific event, end events.
- **Music and sounds:** two new original looping ambient tracks (Vorm Drift / Vorm Tension), existing game sound effects, stop music and stop owner audio. Playback respects each player's game volume.
- **Global messages:** preset room messages or a custom message. For a custom message, choose Compose on the owner panel in Grasslands, type up to 72 characters at the computer with its SPACE and DEL keys, and press ENTER. The message appears on a separate HUD for the room.

### Verification and limitations
The computer code is a UI unlock, not a password. Owner setup imports a private device credential into nonextractable browser key storage; the public game contains only a P-256 verification key. Every remote admin command contains an authenticated room, sender ID, timestamp, random command ID and validated payload. Peers verify the signature and reject expired, tampered, replayed, out-of-room, or invalid commands. Commands are sent within the current room using Vorm's existing network transports (including reliable-channel duplication where available). They are not sent across every independent room, and disconnected/late-joining clients may miss one-time commands. No backend is needed.

Treat the separate key as private: anyone who obtains it can authorize a device. Do not upload it, share it, or paste it into a public link. If it is exposed, rotate the key and publish a new verification key before relying on owner verification again. Use both headsets on this updated build when testing. The original client-hosted game still has no trusted server; a modified client can ignore commands or tamper with its own game, but cannot sign a new command accepted by normal clients without the private key. Verify device clocks and HTTPS support. The scope is explicitly the current room.

Tests: `node owner-tests.cjs` runs authentication and menu/room-routing regression checks with temporary test keys; `node mimic-tests.cjs` still runs the Mimic regressions.

---

## Mimic Intelligence Update

This version is a drop-in replacement for the previous project. The three maps, models, game mechanics, recorded audio and other monsters remain in place. Upload **all** files from this ZIP to the repository root, then open the updated HTTPS build on both headsets. Do not mix builds in the same room.

Changes:
- **Movement:** adjusts arm spacing, stride timing and relaxed controller posture based on nearby players; improved acceleration, braking, obstacle avoidance, speaker-facing and reduced idle fidgeting. The NPC still uses the same collision/hand locomotion system as real players.
- **Speech:** timed adaptive voice detection, pre-roll audio capture, longer sentence boundaries, browser intermediate/final results tied to their utterance, cached-device Whisper fallback, serialized inference, and duplicate/echo suppression. The installed speech model is still the small English Whisper model, not a new speech service.
- **Conversation:** separate queues and expectations per player ID, context-aware intents, gaze at the moment speech starts, direct answers to common questions, and clear follow/wait/stop/jump behaviors. Unknown requests use the recorded clarification lines rather than pretending to know the answer.
- **Multiplayer:** retried semantic speech events, a reliable-channel copy where available, older pose packets cannot overwrite newer speech state, player-specific deduplication, and disguise recovery/acknowledgments during authority changes. An interrupted hunt may restart instead of resuming exactly.
- **Privacy:** MIC OFF now actually mutes both game voice chat and NPC recognition. Speech text/audio is not sent in the NPC event payload; the attached events contain intent labels, timing and a short-lived gaze/position snapshot. WebRTC voice chat still delivers your microphone audio to connected players when unmuted. A browser's native speech recognizer may use its own online service. Whisper fallback processes its audio on-device after model download.

### Test it with two headsets
1. Put both headsets on the same updated HTTPS build; join the same private test room.
2. Turn MIC on and wait until the in-game computer shows words are understood. Say “Can you hear me?” and check the local HEARD display.
3. One player looks at Mimic and asks “Where are you?” while the other asks a different question; check that it turns toward the relevant speaker.
4. Test “Follow me,” “Wait for me,” “Stop following me,” “Can you jump?” and walking beside it. Try chatting with the other player while the NPC is nearby; it should not constantly interrupt.
5. Have the current host leave; the remaining player should retain the visible disguise if a recent snapshot exists. If experimenting with new builds, use a fresh room code.
6. Toggle MIC OFF and confirm both the computer status and voice chat reflect muting.

Offline regression tests: run `node mimic-tests.cjs` with Node.js. These simulate recognition results, overlapping speech, event ordering and collision-based movement across all three maps. They do not replace a real Quest microphone/WebXR or Internet multiplayer test.

---

A Gorilla Tag style VR horror game that runs in the browser. VR only. Milestone 1: rig + movement, and the Big Grassland map.

## Put it on GitHub Pages
1. Make a new repository and upload every file from this zip to the top level (no folders needed).
2. Settings > Pages > Source: "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
3. Open `https://YOUR-NAME.github.io/REPO-NAME/` in the Meta Quest browser. It shows a black screen with a tree while it loads, then drops you into VR. If the browser wants a press first, pull the trigger anywhere on the black screen.

## Files
- `index.html` - the loading screen (black, one tree)
- `main.js` - loading, getting into VR, the game loop
- `loco.js` - Gorilla Tag movement (hands stick, body moves, fling to jump)
- `rig.js` - poses your rig: head, two-bone arms, hands, finger triggers
- `glb.js` - reads `Vorm_Rig.glb` (swap in a new rig with the same bone names)
- `world.js` - the Big Grassland and its collision
- `gfx.js`, `scene.js`, `tex.js` - the renderer and the washed-out Kord look: every level texture is ruined on purpose (half resolution so it stretches, smeared, grime streaks, dark blots, drained colour), and in the shader the textures stretch and wobble across the world with dark stains and drips crawling over everything
- `net.js` - multiplayer and voice chat, `audio.js` - sounds, `ui.js` - the in-VR settings panel
- `computer.js` - the computer by spawn (join rooms, change name, colour, mic on/off)
- `vents.js` - Level 2: the vent maze, its dreidels and doors
- `poolrooms.js` - Level 3: the Poolrooms, plus the valve, bucket and fish models
- `poolgame.js` - Level 3 gameplay: valves, fish, the bucket, pikes
- `monsters.js` - Blood and Siphus
- `mimic.js` - the Mimic: disguise, brain, chase, its true form
- `ears.js` - microphone: when you talk, and what you say
- `lines.js` - the Mimic's voicelines (add a row here for each new .mp3). Newest: "No problem" (when you thank it), "I'm right here" (you ask where it is and it's close), "What's your name?" (it asks, and is pleased when you answer), "Wait, what?", "Follow me" (now and then it leads you somewhere, waits and calls "Over here!" if you fall behind), "Let's go", "Nice!" (dreidels, valves, fish), "Where's the last one?" (one left), "Did you hear that?" / "What was that?" (Blood's scream, Siphus' footsteps, the black screen, the grey event), "Don't touch that thing" (a Siphus close by), "I don't like it here" (vents and Poolrooms), "Stop looking at me" (when you stare), "You sound different today" (a rare slip) and "It's my turn to be you" (sometimes, right before it shows what it is)
- `Mimic.glb` + the `.mp3` files - the Mimic's true form, its voice, and the game's sounds
- `Blood.glb`, `Siphus.glb` - Blood and Siphus (both rigged; they have no animations, the game animates them)
- `rig_data.js`, `mimic_data.js`, `blood_data.js`, `siphus_data.js` - backup copies of the models, used only if a .glb can't load

- `Roamer.glb` - the watchers' body (the Roamer); `roamer_data.js` is the same model as text, for the artifact (where .glb files can't be served)

## Movement and height
When you enter VR, stand up straight for 2 seconds: the game reads your real floor and your eye height, then sets you up so your hands reach the ground the way they do in Gorilla Tag. You stand a little lower than before and arms are longer by default, so the ground is easy to reach. Your visible arms stretch to wherever your hand really is, so the hand you see is always exactly where it touches things. Re-measure any time from the settings panel (click the **left stick**). Height, turning, hand angle, arm length and volume are there too.

## Multiplayer and voice chat
Up to 10 players per room. Everyone starts in room VORM. To change room, use the **computer** next to spawn (or add a code to the end of the link, like `.../REPO-NAME/#bobsroom`).

How players connect:
1. Everyone in a room meets on two free public relay servers at once (EMQX and HiveMQ, secure WebSocket). Movement always gets through the relay, even on networks that block direct connections.
2. Through the relay, every pair of players opens a direct WebRTC link: faster movement and **voice chat**. Voices come from each player's head and get quieter with distance; you can't hear someone who is on the other level.
3. If neither relay can be reached, it falls back to the free PeerJS cloud server.

The computer screen shows what is happening: how many players, and how many are connected directly or through the relay. Voice chat needs the GitHub version (the Claude test page blocks the microphone and direct links). No Claude login is needed on the GitHub version.

## The computer
A desk with a monitor and keyboard just left of spawn, Gorilla Tag style. Lift your hand over the keyboard and press a key down.
- **ROOM**, then type a code and press **ENTER** to join that room.
- **NAME**, then type a name and press **ENTER**.
- **COLOR**, then press **R**, **G** or **B** and a number **0-9** for how much of it. Everyone sees your new colour straight away (9 9 9 is the rig's own colours). The Mimic copies the colour of whoever it pretends to be.
- **MIC** turns voice chat and Mimic microphone recognition on or off together.
- **DEL** deletes a letter.

## The Mimic
**It remembers you.** It remembers recent recognized conversation topics per player during a session, between its appearances too, and it builds trust in each player: thanking it, compliments, saying hi, saying sorry, laughing and walking together build trust; insults, accusations, telling it to leave, running from it and staring at it lose trust. Ask it the same thing twice and it knows you already asked. It only asks your name once. Accuse it often enough over time and it stops pretending. Trust changes everything: it follows and leads people it trusts, refuses orders from people it doesn't, waits longer before revealing itself when people are nice to it, and when it does reveal itself it goes for the person it trusts least. **It lies, rarely** (more to people it doesn't trust): asked "did you hear that?" it might say no when it did; asked where the door, the dreidels or the valves are, it says "follow me" and sometimes leads you the wrong way, somewhere far and empty, and if you followed it out there alone that's when it strikes.

**Can it understand you?** The in-game computer displays recognition status and the last locally recognized words. If browser recognition is available it uses that first; if unreliable it tries the small downloadable on-device Whisper model. When words cannot be recognized, Mimic can ask you to repeat rather than guessing what you said.
How it moves: like a Gorilla Tag player, one hand drags back along the ground while the other swings round through the air and lands in front, so it moves in one continuous flow instead of stop-start; every stroke is a different length, height and speed, the rhythm drifts, and running turns into flings with air time. Its arms and head move on springs, so every motion speeds up and slows down like a real arm or neck instead of snapping, and while walking it mostly looks ahead with glances to the side. Newest behaviour: it looks where you are looking if you stare at something (and sometimes asks "what is that?" pointing there), waves back when you wave at it, backs off if you get right in its face, looks away for a moment when it starts talking like people do, answers after a different pause every time, and its head and hands are never perfectly still (it breathes, its controllers shake a little).
Every 200-280 seconds a vorm walks in that looks like a player and wears a player's name (alone, it wears yours). It moves with the same Gorilla Tag physics as you, looks at whoever is talking, waits until you finish and answers with its voicelines. Sometimes it says something that makes no sense: that is how you can tell.

It moves like a real Gorilla Tag player, not a bot: every arm stroke is a bit different, it pushes in bursts and glides, leans into it, shuffles around its play space, fidgets when it stands (scratching, clapping, drumming, looking at its hand, little hops), snap-turns or smooth-turns, and its eyes jump between you, the path ahead and what is around it instead of locking on.

**Walk with it:** set off walking and it walks beside you at your pace (behind you in the narrow vents), keeps the conversation going, points things out ("what is that?" at a real tree, the door, the computer), and stops and turns to you when you stop. You don't need to look at it to talk to it on a walk.

**It notices what you do:** running away ("why are you running?" / "wait for me", then it runs after you and asks "why?" or "what did I do?" when it catches up), walking off while it is talking to you, rushing at it, big jumps (sometimes it jumps too), climbing a tree, and hiding (it goes looking: "where are you?").

It works out whether you are talking to it: its name, whether you are looking at it, how close you are, whether you are already talking with it, and whether you are actually looking at and talking with someone else. It answers like a person (quick to hellos, a moment's thought for questions), nods while you talk, faces you, waves, points, shrugs, shakes its head, flinches when hit, sometimes stops mid-sentence when you talk over it, and reacts to the black screen, the grey event and dreidels.

When it drops the disguise it is unescapable on purpose: always far faster than you, it climbs trees after you and reaches round trunks. It drops the disguise and hunts when someone is disrespectful (swears, slurs, threats, harassment; two milder insults also count), when it gets the right moment (someone alone, close, looking away and not talking to it), when it is found out, or at 120 seconds if nobody is doing anything with it (talking or walking with it buys time, up to 300 seconds). When it catches someone it vanishes until the next spawn.

**Microphone:** permission is requested during loading. Check the in-game computer and settings panel to see whether recognition is ready. Whisper needs an initial model download; if recognition fails, you may hear clarification lines. Loudness alone is not treated as an insult. The NPC-event payload never contains raw transcripts or recordings; WebRTC voice chat and browser-provided recognition have separate audio paths, as explained in the update notes above. Use MIC OFF to stop recognition and outgoing voice chat.

**If the word download is blocked on your network** you can host the speech model with the game (this one part needs folders):
- `whisper/transformers.min.js` and the `ort-wasm*.wasm` files from the `dist` folder of `@xenova/transformers@2.17.2`
- `whisper/models/Xenova/whisper-tiny.en/` with `config.json`, `generation_config.json`, `preprocessor_config.json`, `tokenizer.json`, `tokenizer_config.json` and `onnx/encoder_model_quantized.onnx`, `onnx/decoder_model_merged_quantized.onnx` from huggingface.co/Xenova/whisper-tiny.en
The game tries that copy first.

**Voicelines:** 56 of them. It keeps a conversation going: it remembers what it just said and answers what you say back ("so guess what" → you: "what?" → a joke line; "wanna hop on gilla...?" → yes or no). While hunting you it talks in its real voice: slowed down and rough.

**Adding voicelines:** put the .mp3 next to `index.html` and add a row to `lines.js` with tags saying when it fits (and `expect` if it asks something).

## Sounds
Only these recorded sounds are used, nothing is generated:
- `Grasslands_Ambience.mp3` - the field (2x louder than recorded in the field, 3x in the vents; copies overlap so it never cuts out)
- `Grass_Hit_Sound.mp3` - your hands hitting the ground in the field
- `wood_hit_sound.mp3` - your hands hitting anything wooden: trees (trunk, branches and leaves), logs, the door, the desk, signs. Bushes sound like grass.
- `poolrooms_hit_sound.mp3` - concrete: your hands hitting anything in the Poolrooms, and rocks in the field
- `splash.mp3` - your hands or head going into a pool, a fish dropped into the water or into the bucket
- `valve_turn.mp3` - every quarter turn of a valve (heard from the valve, also when someone else turns it), slower when it's done
- `keyboard_key_tap.mp3` - each key you press on the computer
- `Mimic_Untransform_Intentionally_Loud.mp3` - the disguise coming off: just as loud however far away you are, from its direction. Blood screams with it while it rushes at you.
- `plastic_hit_sound.mp3` - your hands hitting the computer monitor or the bucket
- `glass_hit_sound.mp3` - your hands hitting the computer screen or a ceiling light (vents and Poolrooms)
- `Mimic_Footstep_ONLY_when_unmimiced.mp3` - its footsteps, only in its true form (Blood and Siphus use it too)
- `Level_2_hit_sound.mp3` - metal: your hands hitting anything in the vents
- `spin_dreidel_.mp3` - a dreidel being spun (heard from where it is)
- `Open_Door.mp3` - going through a door
- `RepeatBlackscreenAudio.mp3` - repeats while the screen is black
- `everyone_looks_at_you_event.mp3` - the grey event
- `death_sound.mp3` - dying (`Major_Part_Comes_off.mp3` is no longer used)
Hit sounds (and the splash, key, valve and footstep) have the silence at the start of the file cut off when the game loads, so they play the instant your hand touches something, and they are evened out to the same loudness. To swap one, replace the file with the same name. File names are listed at the top of `audio.js`.

## Level 2: the vents
A door stands on its own somewhere far out in the field, behind where you start, hidden in a thicket of trees and bushes with its back to you. "enter the door" only shows once you are within about 15 m. Walk into it and you are in the vents: a dark maze of rusty ducts (the same 12 x 12 maze for everyone). Spin all 8 dreidels by touching them; they are in dead ends. The hatch at the far end says how many you have spun ("X dreidels") and only opens at 8, taking you on to the Poolrooms. The Mimic is down there too (it first turns up 70-110 s after you arrive, then every 200-280 s like above) and it knows its way round the ducts. Players in the vents share the dreidel count. If you go back down alone, the dreidels reset.

The ducts are rusty, wet and mostly black. Their lamps are steady white, steady red, red that slowly breathes, white that flickers, or dying ones that only stutter now and then. The flickering, breathing and dying ones really light the walls around them, so whole sections of duct flicker. Nothing is drawn or written on the walls, floors or ceilings: just the textures.

## Level 3: the Poolrooms
The hatch out of the vents now leads to the Poolrooms: filthy tiled rooms that go on and on (15 x 15 rooms), with archways, pillars and a dozen bodies of water, many spreading over several rooms. Most of the lights are dead, some flicker, and the dark swallows everything a few rooms away. To leave:
- Turn all **7 valves** (red wheels on the walls). Grab a wheel with the **grip button** and wind your hand round it **4 full turns**; it goes green when done.
- Put **4 fish** in the **bucket** by the exit: the **Clownfish**, the **Octopus**, the **Pike** and the **Pufferfish** (it blows up when you take it out of the water). They swim in the pools; grab one with the grip button and let go over the bucket.
- Pikes bite anything of yours that goes in their water. A bite makes everything go dark for a moment; sometimes it kills you. Reach in with your hand already closed (grip held) and a pike that comes for it gets caught instead. You can grab a pike anywhere along its body, and any of the pikes counts as the Pike. The one you carry sometimes bites your hand and gets dropped; pick it back up off the floor.
- The text over the exit shows "X/7 valves" and "X/4 fish". When both are done the exit takes you back to the field. Everyone in the Poolrooms shares the valves and the bucket.

The tiles are yellowed and grimy, with black grout, cracked and missing tiles, and water stains. The pools are murky green, so you can't see far into them. The working lights are a sick yellow, and the flickering ones really flicker the whole room (some are dying and mostly dark). Nothing is drawn on the walls, floors or ceilings.

## Watchers (vents and Poolrooms)
Every 40-90 seconds something stands at the end of a straight duct, or a few rooms away through the archways, and stares at you. It's the **Roamer** (`Roamer.glb`): a soot-black thing over 3 m tall, with arms down to its knees and a pale, smeared face with glinting pinpoint eyes. It barely moves: it breathes, its head turns to follow you, tipped to one side, and now and then something jerks. In the vents it stoops under the low ceiling with its head pushed forward at you. In the Poolrooms it stands at full height, sometimes waist-deep in a pool. It picks somewhere with light, and its pale face catches whatever light there is. Walk toward it, or stare back for about a second, and the lights blink and it's gone. In the vents something sometimes knocks off down the duct. Look away instead, and it isn't there when you look back. In the vents, each one stands a little closer than the last. In the Poolrooms it sometimes waits under the water of a nearby pool, its pale face looking up at you and its long arms reaching to the surface; get close and it goes under with a splash. Only you see them, never the other players. They don't appear during events, while the Mimic is hunting, or while you're dead.

## Blood and Siphus
- **Blood** (field, vents and Poolrooms; folded down smaller to fit in the ducts): every 110-125 seconds it is suddenly somewhere, screams the Mimic's scream, and rushes at one player extremely fast with the Mimic's footsteps. It's animated now: when it appears it rears up, twitching, its neck snapping round to stare at you; then its three legs scuttle in a frantic three-beat run, body hunched forward and neck whipping. When it reaches you it is gone. It never kills.
- **Siphus** (Poolrooms only, there are two of them): blind and deaf, so nothing you do changes where it goes. It wanders, stops to feel around, and sometimes runs. Its footsteps are the Mimic's. If you touch it, you die.
- **The Mimic** is in every level.
- When something that can kill you is close, the edges of your view go dark and pulse with a heartbeat in your hands, faster as it gets closer.

## Dying
Whatever got you is suddenly right in your face, the view shakes, the screen strobes black and grey like static, then it goes black with a pale "ТЫ УМЕР" twitching on it while your heartbeat thumps in the controllers, and you wake up back at the start of the level.

## Events
- Every 180-200 seconds your screen goes black for 8 seconds while `RepeatBlackscreenAudio.mp3` repeats.
- With 2 or more players, every 300-350 seconds everyone's face goes black. 10 seconds later the screen turns grey, everyone freezes where they are like statues (only their heads turn to stare at you, faces still black) for 15 seconds while `everyone_looks_at_you_event.mp3` plays. Then they come back to life and the black screen happens.
- **ТЫ** (works alone too): every 250-300 seconds the world goes silent and somewhere at the edge of your sight stands you: your body, your colours, your name, a black face, mirroring what you did a second ago. It never moves while you watch it. Every time you look away it is closer, and you hear one footstep. When it reaches you it looks into your face, and the lights go out for a moment. Everyone gets their own. It doesn't kill.
- **The fifth event** (works alone too, every 270-330 seconds, everyone at once; what you get depends on where you are):
  - **Field - ТУМАН (fog):** a thick fog rolls in over the field and the sky, the ambience dies, footsteps circle you in the fog getting closer, and a tall black shape stands at the edge of what you can see. Look at it for a moment and it's gone. 30 seconds.
  - **Vents - СТУК (knocking):** the lights die and something bangs its way through the ducts toward you, louder and faster, until it's right above you. Then the lights come back.
  - **Poolrooms - ПОТОП (flood):** every light goes mad and the water rises over all the floors (your hands splash in it), then drains away.
- One player's headset keeps the clock, so it happens to everyone at the same moment, whichever level they are on.

## If it gets stuck
- When the page opens, it checks that every script actually ran. Any that didn't (a broken copy cached by the headset, a cut-off download) are downloaded again fresh. If a file still fails, the black screen names it and says whether it's missing on the server or broken. Upload that file again.
- Nothing breaks silently any more. If loading fails, the reason is written under the tree on the black screen. If loading takes over 30 seconds, it says which step it is on.
- In the headset, every part of the game (the Mimic, monsters, events, speech, the computer) runs on its own. If one breaks, an `ERROR IN ...` line shows in front of you and the rest keeps going.
- If the game can't draw at all, it leaves VR and writes `Vorm stopped: ...` on the black screen. Press to go back in.
- Word recognition starts downloading 9 seconds after you're in, not while VR is opening. It gives up after 2 minutes with no progress. If it didn't finish the last two times, the game skips it once, says so, and tries again next visit.
- GitHub Pages and the Quest browser both cache files. After uploading, wait a minute, then reload the page with the browser's reload button.
