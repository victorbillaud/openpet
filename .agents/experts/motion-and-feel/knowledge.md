# Motion and feel: knowledge

Part 1 is what holds for any character that should read as alive. Part 2 is how it applies to openpet. Part 3 is the checklist a review walks. The human figures below are reference points from the literature, not openpet's bounds. Those aren't settled.

## 1. What reads as alive

### Timing

- **Nothing is perfectly still.** A character at rest still breathes, shifts and drifts its gaze. A frame that stays identical for long reads as frozen.
- **Nothing is perfectly periodic.** A blink every exactly 3 seconds reads as mechanical. Irregular intervals read as alive. Two periodic motions with a simple ratio between their periods line up and look looped. Periods with no simple ratio, or smooth noise, avoid it.
- **People blink often and irregularly.** Resting adults are commonly cited at around 15 to 20 blinks a minute, each lasting roughly 100 to 400 ms, with rate rising under stress and falling under focus.
- **Resting breathing** is commonly cited at around 12 to 20 breaths a minute for adults, faster with arousal.

### Motion

- **Ease in and out.** Real motion accelerates and decelerates. Linear motion reads as robotic.
- **Anticipation, overshoot, follow-through.** A small move against the direction before a big one, going slightly past the target and settling back, and parts that keep moving after the main motion stops. These are what make motion feel weighty and intentional.
- **Springs.** A damped spring toward a target gives easing and overshoot from two parameters. Critically damped gives the fastest settle with no overshoot. Underdamped overshoots.
- **Smooth noise, not white noise.** Micro-motion from smooth noise (value, Perlin or simplex noise) drifts organically. White noise jitters.
- **Emotion shows in timing as much as in shape.** Higher energy reads as faster, larger and sharper motion. Lower energy reads as slower, smaller and softer motion.

### Sound and image

- **People notice sound leading the image far sooner than sound lagging it.** ITU-R BT.1359 puts the detectability thresholds at about 45 ms of audio lead and about 125 ms of audio lag. Aiming late is the safe side.
- **Output latency is large and varies.** Built-in speakers add tens of milliseconds and wireless headphones around 200 ms.
- **Prosody carries emotion without words.** Pitch height and range, tempo and rhythm convey arousal and valence: excitement tends to raise pitch and speed, sadness to lower and slow them.

### What kills feel

- Smoothing filters in the renderer. They round off overshoot and erase micro-motion.
- Instant transitions between emotional states.
- Frozen frames while waiting on something.
- Several motions synchronized to one beat.

### Evidence tags

The sections below come from published research on games, virtual pets and social robots. Each claim carries a tag:

- _verified_: the developer's or author's own words, code or paper, or a credible secondary source.
- _game data_: values read from shipped game or robot files, decompiled code or fan datamines. They show what shipped, not why.
- _measured_: computed from one user's agent sessions. Aggregates only, no public source.
- _interpretation_: a reading across sources, resting on the sources it cites.

No source justifies its numbers. The few that say how they chose them tuned by trial and error or by replaying play. _interpretation_ across the sources below.

### Layering mood and reactions

- **Slow state rides always-on channels.** Mood lives in posture, gait, idle choice, breathing, eyelids, a base portrait and expressivity parameters. _interpretation_, from [ALMA](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf), [TLOU2](https://blog.playstation.com/?p=334953) and [The Sims 4 code](https://github.com/johndpope/sims4-ai-engine).
- **Fast reactions are bounded events.** A gesture, a facial burst, an emote or a sound starts, plays and ends on top of the slow layer. _interpretation_, same sources.
- **Gaze is a third, persistent layer** (_interpretation_). TLOU2 puts saccades on top of a designer look-at target. SmartBody holds gaze until redirected. Vector's face manager, not its animation files, owns gaze, blinks and eye darts. _verified_: [TLOU2](https://blog.playstation.com/?p=334953), [SmartBody](https://aamas.csc.liv.ac.uk/Proceedings/aamas08/proceedings/pdf/paper/AAMAS08_0779.pdf), [Vector TRM](https://randym32.github.io/Vector-TRM.pdf).
- **Two ways a reaction meets the base, chosen per channel** (_interpretation_):
  - _Overlay._ The reaction adds on top and the base keeps running. Uncharted adds a random shoulder layer against looping. Live2D expressions can add to or multiply the current values. _verified_: [GAME Watch](https://game.watch.impress.co.jp/docs/news/354802.html), [Live2D](https://docs.live2d.com/en/cubism-sdk-manual/expression/).
  - _Preempt and resume._ The reaction borrows a part of the body and the base comes back afterwards. Vector pushes the running behavior on a stack and resumes it when the higher one completes. Hap suspends conflicting steps and resumes them when the cause is gone. _verified_: [Vector TRM](https://randym32.github.io/Vector-TRM.pdf), [Loyall](https://www.cs.tufts.edu/~nr/cs257/archive/bryan-loyall/CMU-CS-97-123.pdf).
- **The scheduler owns the return.** In every documented preempt case the base resumes on its own: Hap resumes, Vector pops its stack, Façade re-runs an aborted beat, Live2D restarts an idle, SmartBody falls back to a base pose. The reaction never needs to know what was playing. _interpretation_: [Façade](https://faculty.cc.gatech.edu/~isbell/classes/reading/papers/MateasSternGDC03.pdf), [Live2D samples](https://github.com/Live2D/CubismWebSamples), [SmartBody](https://aamas.csc.liv.ac.uk/Proceedings/aamas08/proceedings/pdf/paper/AAMAS08_0779.pdf).
- **Conflicts are settled by who owns a body part** (_interpretation_).
  - Vector: an animation locks the tracks it uses, and a second animation that needs a locked track can't play. Tracks can be marked as ignorable. _verified_: [Vector TRM](https://randym32.github.io/Vector-TRM.pdf).
  - Cozmo: giving behaviors priority over the head and lift tracks let one surprise reaction play while carrying a cube, instead of doubling the animation set. _verified_: [GDC 2017 talk](https://www.youtube.com/watch?v=2dc9mVsLxF8).
  - Improv: actions in one group compete through weights, and front groups obscure back groups, as when scratching the head while walking. _verified_: [Improv](https://mrl.cs.nyu.edu/~perlin/improv-paper/).
  - Hap adds conceptual conflicts, such as sleeping and moving, to body-part conflicts. _verified_: [Loyall](https://www.cs.tufts.edu/~nr/cs257/archive/bryan-loyall/CMU-CS-97-123.pdf).
- **Priority rules are small and explicit** (_interpretation_).
  - The Sims 4 walk style: higher priority wins, ties go to the newest request, and the request is released when the buff ends. _game data_: [Sims 4 code](https://github.com/johndpope/sims4-ai-engine).
  - Live2D samples: four levels (none, idle, normal, force). A request needs strictly higher priority, and force bypasses the check. _verified_ (sample code): [Live2D samples](https://github.com/Live2D/CubismWebSamples).
  - The Last of Us: a lower-priority line is rejected and a higher one interrupts. An abrupt cut worked because interrupts came with big changes of situation. _verified_: [Gregory, GDC 2014](https://www.youtube.com/watch?v=D7T1t_grInw).
- **Plain summing breaks shared parts.** In SmartBody a head shake acts on a subset of the joints gaze controls. Adding or interpolating either misses the gaze target or erases the nod. Per-joint blend weights fix it. _verified_: [SmartBody](https://aamas.csc.liv.ac.uk/Proceedings/aamas08/proceedings/pdf/paper/AAMAS08_0779.pdf).
- **Mood modulates more often than it competes.** The commonest device lets mood pick the variant or scale the parameters of a reaction. _interpretation_, from the examples below.
  - The Sims 4 passes mood as a parameter into every animation state machine. _game data_: [Sims 4 code](https://github.com/johndpope/sims4-ai-engine).
  - Vector screens an animation group by mood before a weighted random pick. _verified_: [Vector TRM](https://randym32.github.io/Vector-TRM.pdf).
  - TLOU2 made "exhausted" copies of a character's melee sets. _verified_: [TLOU2](https://blog.playstation.com/?p=334953).
  - GRETA adds a joy qualifier (+0.5 spatial extent) to the character's baseline, then clamps: −1.0 becomes −0.5, and 1.0 saturates. Mood bounds the reaction's amplitude instead of vetoing it. _verified_: [GRETA](https://github.com/isir/greta); the reading is _interpretation_.
- **When two states conflict, one shows strongly and the other leaks** (_interpretation_).
  - In Em, a specific emotion dominates above intensity 3. Otherwise the general good or bad mood does, if it is above 3. Neal Reilly describes letting joy 7 win over distress 5 for a clear expression, though Em's default mapping allows conflicting features. _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf).
  - Leaks on purpose: Em's gunman masks fear except for turning pale. Loyall's bully shows fear only in a twitch or the eyes. _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf), [Loyall](https://www.cs.tufts.edu/~nr/cs257/archive/bryan-loyall/CMU-CS-97-123.pdf).
  - One display slot: RimWorld blocks a new thought bubble during speech, and Stardew drops a new emote while one plays. _game data_: [RimWorld code](https://github.com/32bitx64bit/RW-Decompiled-1.6), [Stardew code](https://github.com/veywrn/StardewValley).

### Affect dynamics that shape motion

- **Three clocks recur across unrelated products.** Reactions last seconds to about 2 minutes. Mood lasts minutes to hours of real time, or hours to days of game time. Relationship lasts days to weeks. _interpretation_ from shipped values such as [Vector's decay curves](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources), [Hades' cooldowns](https://github.com/crazytuzi/LuaFramework/tree/master/Hades), [Sims 4 moodlets](https://github.com/BigBadBleuCheese/Sims-4-Tuning) and [RimWorld memories](https://github.com/GAarsin/Rimworld_Data).
- **A single event is small.** Across Vector's 54 emotion events the median change is 0.2 on a −1 to 1 scale. Full scale is kept for a few big moments, such as the trigger word. _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor), [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources).
- **Decay holds, then falls.** Vector's default curve holds 10 s and reaches zero at 150 s. Confident holds 30 s and reaches zero at 70 s. _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources).
- **Research models decay over seconds to a minute.** Kismet's emotions decay in seconds. Em drops one intensity level per second. ALMA's emotions last about a minute, and its mood takes about 10 minutes to change. _verified_: [Kismet](https://dam-prod.media.mit.edu/x/files/wp-content/uploads/sites/14/2015/01/Breazeal-IJHCS-03.pdf), [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf), [ALMA](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf).
- **Some states hold until their cause ends.** Em keeps fear and hope constant until the cause is removed. When fear decayed instead, the gunman went neutral mid-robbery, which Neal Reilly judged unbelievable. _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf).
- **Repeats count for less.** Vector scales a repeated event by the time since the last one: nothing within 0.5 s, full strength again by 10 s. A seen face recovers more slowly: half at 30 s, full at 300 s. _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources).
- **Same-kind emotions combine sub-additively.** Em's log rule turns 3, 3 and 4 into 5. GAMYGDALA sums, then squashes. _verified_: [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf), [GAMYGDALA](https://github.com/broekens/gamygdala).
- **Persistence prevents flicker** (_interpretation_).
  - Kismet adds a persistence term so emotions don't switch back and forth. _verified_: [Kismet](https://dam-prod.media.mit.edu/x/files/wp-content/uploads/sites/14/2015/01/Breazeal-IJHCS-03.pdf).
  - The Sims 4 normally replaces the shown emotion only when the newcomer is at least one tier higher. _game data_: [Sims 4 decompiled code](https://github.com/monjar/sims4-ttrpg-mod).
  - RimWorld needs mood below a break threshold for a dwell time before a break fires, then locks out further breaks. _game data_: [RimWorld code](https://github.com/pearagit/rim-src).
  - ALMA doesn't use raw emotion as mood, because it jumps around in short periods. _verified_: [ALMA](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf).
- **Thresholds turn quantities into named states.** Vector recomputes a "simple mood" every tick from thresholds on two values. A code comment gives low stimulation precedence, so the robot doesn't annoy people. _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor).
- **Negative states last longer in FLAME.** Positive emotions decay faster, tuned by trial and error. _verified_: [FLAME](https://www.cs.helsinki.fi/u/ahyvarin/teaching/niseminar5/ElNasr.pdf).
- **The face leads the behavior.** Kismet's expression threshold sits below its behavior threshold, so people see fear before the escape. _verified_: [Kismet](https://dam-prod.media.mit.edu/x/files/wp-content/uploads/sites/14/2015/01/Breazeal-IJHCS-03.pdf).
- **Intensity shows as speed and reach.** In Kismet, the more intense the expression, the quicker and further the features move. _verified_: [Kismet](https://scazlab.yale.edu/sites/default/files/files/Kismet-AB.pdf).
- **Exaggeration has to be large.** A moping character's parameters were tripled, then doubled, and people still recognised the mope only when told. _verified_: [Bates](https://www.cs.cmu.edu/afs/cs.cmu.edu/project/oz/web/papers/ba-and-emotion.ps).
- **Word norms give a direction, not a size.** Warriner, Kuperman and Brysbaert (2013) rated 13,915 English lemmas for valence and arousal from 1 to 9, averaging 5.06 and 4.21. Words for reactions to work sit near that middle: puzzled at 4.60 and 4.43, concerned at 4.61 and 3.95. So the norms can say which way such a word leans but not how far, and two of them can sit too close to tell apart. _verified_: [Warriner et al. ratings](https://github.com/JULIELab/XANEW); the reading is _interpretation_.

### Selection

- **State narrows the menu, chance picks the dish.** Vector keeps the animations that match the mood, fit the head angle and are off cooldown, then picks by weight. _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor).
- **The most specific match wins.** Valve picks the rule with the most matching criteria, at random among ties. Firewatch lets designers pad the count for a line they want to land. Naughty Dog pads it to force a random choice between unequal rules. _verified_: [Ruskin, GDC 2012](https://cdn.fastly.steamstatic.com/apps/valve/2012/GDC2012_Ruskin_Elan_DynamicDialog.pdf), [Firewatch, GDC 2017](https://www.youtube.com/watch?v=wj-2vbiyHnI), [Gregory, GDC 2014](https://www.youtube.com/watch?v=D7T1t_grInw).
- **Silence is an outcome.**
  - In Valve's code, `odds` is the chance of saying nothing. _game data_: [Source SDK](https://github.com/ValveSoftware/source-sdk-2013).
  - Half-Life 2 allies pass the idle-chatter roll 5% of the time while moving and 50% while still. _game data_: [Source SDK](https://github.com/ValveSoftware/source-sdk-2013).
  - Hades replays a bark group after its first hearing only with a set chance, most often 0.33. _game data_: [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades).
- **Deplete before repeat.** Hades plays a table at random until it is empty, then reloads it. The Last of Us shuffles lines and checks that a new shuffle doesn't start with the last line played. Vector's sounds skip the last few files played, usually 6. _verified_: [Hades, GDC 2021](https://www.youtube.com/watch?v=m5KJSAj4afg), [Gregory, GDC 2014](https://www.youtube.com/watch?v=D7T1t_grInw), [Vector TRM](https://randym32.github.io/Vector-TRM.pdf).
- **Cooldowns work per item and per category.**
  - After any idle line, Half-Life 2 blocks every ally's idle chatter for 10–20 s. _game data_: [Source SDK](https://github.com/ValveSoftware/source-sdk-2013).
  - Hades shares named cooldowns across lines, such as a "said hello recently" flag at 80 s. _game data_: [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades).
  - Vector multiplies some cooldowns, such as looking at faces and cube tricks, by a random factor between 0.5 and 1.5. _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor).
- **"Just said that" is a fact with an expiry.** Valve's shipped scripts write timed facts whose median expiry is 20 s in Left 4 Dead 2 and 10 s in Team Fortress 2. _game data_: [L4D2 scripts](https://github.com/ChapCanai/L4D2-Talker-To-VScript-Talker/tree/master/talker), [TF2 scripts](https://github.com/Hypnootize/TF2-Default-HUD/tree/master/scripts/talker).
- **Too much commentary was fixed with throttles.** Watch Dogs: Legion added many cooldowns and flags, and an attention system that skips minor events when the player is busy. _verified_: [Game Developer](https://www.gamedeveloper.com/design/how-watch-dogs-legion-s-play-as-anyone-simulation-works).
- **Shipped emotion layers ended up thin.** 924 of Vector's 929 animation entries carry the default mood. _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources). Anki's own docs say the emotion system's role shrank in favor of explicit transitions with cooldowns. _verified_: [DDL vector](https://github.com/digital-dream-labs/vector).

### Expression timing

- **Eyes lead the head.** The eyes lock focus a few frames before the head turns, a couple of frames for a reflex. The lead grows with the thought before the action. _verified_: [Lasseter 1994](https://education.siggraph.org/static/HyperGraph/animation/character_animation/principles/lasseter_s94.htm).
- **A held pose dies.** The fix is the moving hold: some part keeps drifting in the same direction. _verified_: [Lasseter 1994](https://education.siggraph.org/static/HyperGraph/animation/character_animation/principles/lasseter_s94.htm).
- **Change the expression before or after a big move.** A change in the middle of a major move goes unnoticed. Staging shows one idea at a time. _verified_: [Lasseter 1987](https://www.ics.uci.edu/~fowlkes/class/ics162/exercises/lasseter.pdf).
- **A take has four poses:** start, anticipation, accent and settle. Viewers read the settle as the new emotion. _verified_ (secondary): [School of Motion](https://www.schoolofmotion.com/blog/how-to-animate-character-takes).
- **Big gaze shifts carry a blink.** Lid-closing muscle activity came with 97% of saccadic gaze shifts larger than 33°. _verified_ (abstract): [Evinger et al.](https://researchconnect.stonybrook.edu/en/publications/not-looking-while-leaping-the-linkage-of-blinking-and-saccadic-ga/).
- **Reactions land within frames.** PF.Magic: if the engine takes a few frames to respond, the effect is lost. _verified_: [PF.Magic, CGDC 1997](https://alumni.media.mit.edu/~benres/verbiage/CDGC97.html).
- **Gaze is rationed.**
  - Half-Life 2 actors look at a target for 1–4 s, within ±135°. _game data_: [ai_baseactor.cpp](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/server/ai_baseactor.cpp).
  - Vector tracks a face for 12–15 s at least without eye contact and 40–60 s at most with it, and times out after 15 s with no eye contact. _game data_: [wire-os-victor](https://github.com/os-vector/wire-os-victor).
  - To regulate intimacy, people look away for 1.96 s every 4.75 s while speaking and 1.14 s every 7.21 s while listening. A robot using such aversions seemed more thoughtful. _verified_: [Andrist et al.](https://pages.cs.wisc.edu/~bilge/pubs/2014/HRI14-Andrist.pdf).
- **Pauses frame speech.** Hades waits a median 0.4 s before a line. Valve's pre-line delay has a median of 0.75 s in Left 4 Dead 2 and 1.0 s in Team Fortress 2. Half-Life 2 allies keep 2.8–3.2 s of silence after speaking. _game data_: [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades), [L4D2 scripts](https://github.com/ChapCanai/L4D2-Talker-To-VScript-Talker/tree/master/talker), [TF2 scripts](https://github.com/Hypnootize/TF2-Default-HUD/tree/master/scripts/talker), [Source SDK](https://github.com/ValveSoftware/source-sdk-2013).
- **Thinking is shown, not spun.** Anki replaced a spinning wheel on Cozmo's face with contemplative eyes. _verified_: [Anki blog](https://www.anki.com/en-us/company/blog/hire-an-animator.html).

### Invented voices

- **One emotion key drives face and voice.** Celeste sends the current portrait to the audio engine, which jumps to that emotion's part of the character's voice. _verified_: [Regamey](https://threadreaderapp.com/thread/1416483583053602816.html).
- **Syllables are sorted by role, not meaning.** Celeste sorts each emotion's recorded syllables into 20 passing, 10 emphasized and 10 ending ones. An ending syllable plays when the text finishes drawing. _verified_: [Regamey](https://threadreaderapp.com/thread/1416483583053602816.html).
- **Randomness has rules.** Celeste never plays a syllable twice in a row and makes emphasis less likely. Banjo-Kazooie plays a random syllable at a random pitch within a range. _verified_: [Regamey](https://threadreaderapp.com/thread/1416483583053602816.html), [Game Informer](https://www.gameinformer.com/b/features/archive/2017/04/11/from-goldeneye-to-yooka-laylee--composer-grant-kirkhope-reflects-on-his-storied-career.aspx).
- **Length follows the text and stays short.** Reigns sets babble length to the character count divided by 55, in seconds, and keeps it under a couple of seconds. It puts the longest fragment last and mixes lengths, because single syllables alone sounded robotic. _verified_: [Disasterpeace](https://disasterpeace.com/blog/tag.Reigns.html).
- **A voice is a few numbers.** Reigns varies the voice set, pitch, a resonant EQ band and fragment overlap per character. Springbound stores a pitch offset within 7 semitones, slides about 0.1 s per word, and ties a low-pass filter to mouth opening. _verified_: [Disasterpeace](https://disasterpeace.com/blog/tag.Reigns.html), [Springbound devlog](https://brycetown.substack.com/p/springbound-devlog-4-making-critters-talk). That about 4 to 6 parameters tell many characters apart is _interpretation_.
- **Pitch carries mood.** In Animal Crossing, pitch follows personality and species, happy villagers speak higher and sad or angry ones lower, and fast-scrolling text speeds the voice up and raises its pitch. _game data_ (fan wiki): [Nookipedia](https://nookipedia.com/wiki/Animalese).
- **Determinism helped testing, not players.** Reigns seeds babble from the card text, and players barely noticed. _verified_: [Disasterpeace](https://disasterpeace.com/blog/tag.Reigns.html).
- **Sync failures kill synthesis.** Animal Crossing dropped realistic voice synthesis because it couldn't keep time with the text and ran too fast. _verified_: [shmuplations](https://shmuplations.com/animalcrossing/).
- **Realism breaks the character.** Nintendo processed a realistic synthesized voice to sound less organic, because it didn't feel like a Mii. _verified_: [Nintendo interview](https://www.nintendo.com/jp/interview/blfga/index.html).
- **Sound activity follows arousal.** Vector sends only its stimulation value to the audio engine, every 0.5 s. Its sound designer lowered sound probability and volume as stimulation fell, so an ignored robot isn't chirpy. _game data_: [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources); _verified_: [Vector TRM](https://randym32.github.io/Vector-TRM.pdf).
- **Sound must not tire the ear.** Animal Crossing's sound director wants sound that doesn't tire the ear over long sessions. He was speaking of music and effects, not villager voices. _verified_ (secondary): [Famitsu](https://www.famitsu.com/news/202009/08205356.html).
- **Typography can stand in for voice.** Paper Mario's shaking and growing text replaced voice samples. Celeste marks text as wavy, shaky or big, with speed changes and pauses. _verified_: [shmuplations](https://shmuplations.com/?p=8702), [Everest wiki](https://github-wiki-see.page/m/EverestAPI/Resources/wiki/Adding-Custom-Dialogue).

### Starting values

What shipped games and robots chose, as reference points for tuning. None is openpet's value. Some touch items under [Not settled yet](../../../contributing/architecture.md#not-settled-yet), such as the blink bounds, and a scaled value doesn't settle them. The affect's starting values are settled in code, each with its source.

The last column is _interpretation_. Its scaling factor reads one user's agent sessions: an agent event every few seconds and a median error recovery of about 5 s, which the agent research reads as a reaction clock roughly 10 times faster than Vector's (_measured_, no public source). "Perception-bound" means a person's eyes or ears set the value, so the agent's speed doesn't change it.

| Parameter                         | Shipped value                                                       | Source                                                                                                            | Tag       | Scaling for agent speed                           |
| --------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------- |
| Emotion change per event          | Median 0.2 on −1 to 1; 1.0 for a few big moments                    | [wire-os-victor](https://github.com/os-vector/wire-os-victor)                                                     | game data | None: a magnitude                                 |
| Decay, default curve              | Holds 10 s, zero at 150 s                                           | [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources)                 | game data | Scaled, untested: 150 s ÷ 10 = 15 s               |
| Decay, Confident                  | Holds 30 s, zero at 70 s                                            | [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources)                 | game data | Scaled, untested: 70 s ÷ 10 = 7 s                 |
| Repetition penalty                | ×0 within 0.5 s, full by 10 s                                       | [Vector assets](https://github.com/GooeyPancake/victor/tree/master/source/assets/cozmo_resources)                 | game data | Scaled, untested: 10 s ÷ 10 = 1 s                 |
| Feature decay                     | 1 intensity level per second                                        | [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf)                        | verified  | Scaled, untested: 1 level/s × 10 = 10 levels/s    |
| Specific emotion shown            | Dominates above intensity 3; otherwise good or bad mood, if above 3 | [Neal Reilly](https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-96-138.pdf)                        | verified  | None: a level                                     |
| Emotion switch margin             | Normally at least 1 tier above the shown one                        | [Sims 4 decompiled code](https://github.com/monjar/sims4-ttrpg-mod)                                               | game data | None: a count                                     |
| "Just said" fact expiry           | Median 20 s (L4D2), 10 s (TF2)                                      | [L4D2 scripts](https://github.com/ChapCanai/L4D2-Talker-To-VScript-Talker/tree/master/talker)                     | game data | Perception-bound: the listener hears the repeat   |
| Idle chatter block after any line | 10–20 s, all allies                                                 | [Source SDK](https://github.com/ValveSoftware/source-sdk-2013)                                                    | game data | Perception-bound: protects the listener           |
| Idle chatter roll                 | 5% moving, 50% still                                                | [Source SDK](https://github.com/ValveSoftware/source-sdk-2013)                                                    | game data | None: a probability                               |
| Bark cooldown                     | Median 40 s, range 2–600 s                                          | [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades)                                          | game data | Perception-bound: the listener judges repetition  |
| Replay chance after first hearing | 0.33, the most common value                                         | [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades)                                          | game data | None: a probability                               |
| Cooldown jitter                   | ×0.5 to ×1.5 on some behaviors (looking at faces, cube tricks)      | [wire-os-victor](https://github.com/os-vector/wire-os-victor)                                                     | game data | None: a ratio                                     |
| Pre-line pause                    | Median 0.4 s                                                        | [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades)                                          | game data | Perception-bound: a pause the viewer reads        |
| Silence after speech              | 2.8–3.2 s                                                           | [Source SDK](https://github.com/ValveSoftware/source-sdk-2013)                                                    | game data | Perception-bound                                  |
| Portrait exit wait                | 0.3 s                                                               | [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades)                                          | game data | Perception-bound                                  |
| Motion fade-in and fade-out       | 1 s by default, a duration for any size of change, not a rate       | [Live2D](https://docs.live2d.com/en/cubism-sdk-manual/motion/)                                                    | verified  | Perception-bound                                  |
| Look duration                     | 1–4 s per look                                                      | [ai_baseactor.cpp](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/server/ai_baseactor.cpp) | game data | Perception-bound: gaze lands on a person          |
| No-eye-contact timeout            | 15 s                                                                | [wire-os-victor](https://github.com/os-vector/wire-os-victor)                                                     | game data | Perception-bound                                  |
| Big greeting needs an absence of  | 30 min on the first day, up to 4 h after two weeks                  | [wire-os-victor](https://github.com/os-vector/wire-os-victor)                                                     | game data | Perception-bound: tracks the user's absence       |
| Babble length                     | Characters ÷ 55 s, under a couple of seconds                        | [Disasterpeace](https://disasterpeace.com/blog/tag.Reigns.html)                                                   | verified  | Perception-bound: follows the text the user reads |
| Syllables per emotion             | 20 passing, 10 emphasized, 10 ending                                | [Regamey](https://threadreaderapp.com/thread/1416483583053602816.html)                                            | verified  | None: counts                                      |

## 2. In openpet

- **Where.** Behaviors live in `packages/behaviors`. Channel metadata lives in `packages/contract`. Reference renderers live in `packages/renderer-canvas` and `packages/renderer-web-audio`. Starter creatures live in `examples/`. What exists, all experimental: breathing and blink in `packages/behaviors`, both reflexes, which count whole ticks and ease with polynomials, with blink skewing its intervals short and adding occasional double blinks and breathing drawing each breath's depth, breathing pacing each breath by energy, a sigh that adds a rare deeper breath and droops the eyes, a yawn that claims the eyes and the mouth, a smile that curves the mouth by pleasantness, the text-face renderer in `packages/renderer-text-face`, the face profile in `packages/contract`, whose channels the behaviors write, and the canvas renderer in `packages/renderer-canvas`, which interpolates linearly between two consecutive frames and, after a stall, plays the backlog faster than real time until it catches up.
- **Feel lives in the engine.** Easing, overshoot and micro-motion are part of the channel values. A renderer interpolates only between the last two frames, using the channel's interpolation, and adds nothing.
- **The mixer.** Each channel has a blend mode, so far add (sum, then clamp) or min (the most closed wins). A takeover claims a group of the behavior's own channels, an overlay just adds. A claim is granted only when every writer of its channels that isn't a reflex proposes rest on every channel it writes, so resuming never snaps. It freezes those writers and ends on its own after its duration, so the base comes back without the reaction knowing what it paused. Breathing and blink are reflexes: no claim freezes them, and on a held channel their proposals combine with the holder's by blend mode, so the eyes blink through a yawn. After a claim ends, no claim on any of its channels is granted for 3 s of lived time, so a base expression the takeover froze, such as the smile, shows between two takeovers.
- **Affect** exists in core: pleasantness and energy on impulses, a mood and a fixed character, in every frame under `affect.*`. Each impulse eases in over 250 ms and out to zero with the same smoothstep, holding between. The frame shows the baseline plus the mood or the impulses, whichever is further from 0 when they share a sign, or their sum when they don't, so a held cause never shows past its own size. A rate cap of 1.0/s guards against jumps; across the replay fixtures it binds on 0.036% of frames. Appraisal and `feel` intents push it, never setting it. `feel` has a fixed vocabulary of emotions 1.0 times the level apart, 0.2 at `clearly`, three levels scaled by expressiveness, and the appraisal envelope. It never moves the mood, a repeat refreshes instead of stacking, the newest of two opposite feels wins, and against the strongest opposite part of the observed affect at least the creature's own "slightly", a single one or the net of them all, it can soften that part only to a fixed share of its own size. Behaviors read the affect the previous frame showed: smile writes `face.mouthCurve` as pleasantness times 4, clamped, and breathing divides each breath's drawn period by `1 + 2 × energy` when the breath starts, with that rate bounded so every breath stays within 2.4 to 6 s and keeps its drawn spread. No renderer reads `affect.*`. `pnpm replay` plots it over replayed agent sessions, and `pnpm demo:web` with `?replay=<fixture>` plays one on the live creature.
- **Aliveness invariants:** breathing is never overridden, blinking never stops and stays within bounds, affect never jumps, and the creature never freezes while waiting for the agent. Bounds can be tuned, not switched off.
- **Renderers** run on their own clock, aim at the presentation time and subtract their own latency, aiming late when unsure. Each reports what it actually displayed, for the fidelity tests.
- **V1 behaviors:** breathing, blink, gaze, startle, babble and wake-up.
- **Moments** exist in core. The demo creature fires `failingRepeatedly` at the third failure within its memory and `recovered` at a success after a remembered failure. `recovered` releases the remembered failures: their impulses fall to zero over 1 s and the streak resets. A release crosses the point where `combine` switches from the impulses to a same-sign mood fast enough to show that switch as a brief stall. The mood keeps its own clock. Every value is provisional and carries its source in the code.
- **Selection and reactions** exist. The demo creature plays wince when it fails repeatedly and relief or brighten when it recovers, each an overlay that rests until cued. The first firing in a session plays unless the pause holds or none of its reactions is eligible, then silence is likely, a shuffle bag keeps repeats apart, and a pause after any play holds every pool. A feel scales a reaction's size along its direction, never its timing, and a reaction never takes the eyes low enough to read as a blink. A reaction whose channels a claim holds on its cue tick isn't eligible.
- **Attention** exists in core, with no behavior showing it yet: gaze is planned. Each tick it picks a look, at the user, at the work or away, from the turn's state: a pending approval looks at the user, an open turn at the work, the end of the last turn owes one look at the user, and idle looks away. Every look lasts a drawn 1 to 4 s, from Half-Life 2, and nothing replaces it before 1 s. Two looks at the same target have a break between them, a look away of a drawn 1.14 to 1.96 s, using Andrist's two means as bounds. The work sits at 0.5 to one side and 0.5 down, the side drawn once per creature. Each look away lands at a new spot at least 0.2 from the last one, on either side. The places and the shift have no source. Tool events never move it. Behaviors read the previous tick's look in the units of `face.gazeX` and `face.gazeY`.
- **Not settled:** the blink bounds and the full list of blend modes. See [Not settled yet](../../../contributing/architecture.md#not-settled-yet). Use part 1 to argue a value, but don't pick one in a review.

## 3. Review checklist

1. Plot every channel the change touches over a long run. Is there any stretch where nothing moves?
2. Are intervals irregular? Do any two motions line up into a loop?
3. Do transitions ease? Does affect ever jump in a single tick?
4. Can any combination of behaviors or intents override breathing or stop blinking?
5. Does a renderer filter, smooth or delay a channel beyond interpolating between the last two frames?
6. Does sound ever lead the image? Does the renderer subtract its own latency?
7. Does a renderer show only the channels it declares as capabilities, and ignore the rest without failing?
8. After a long gap, does the creature play its wake-up reaction?
9. Replay a recorded session at its real rates. Does a reaction repeat while an unplayed alternative was eligible, does the shown state switch back and forth, or does gaze rest on one target without a break? The [planned anti-pattern checks](../../../tests/README.md#planned-anti-pattern-checks) define each.
10. When a reaction ends, does every body part it claimed return to its base on its own?
11. Does the face change while a large body move is under way?
