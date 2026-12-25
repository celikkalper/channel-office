# Clips in which hands and tools do something

Read this before the first moving clip of a video. Video models draw what usually looks alike, not what works: blades that pass through wood, tools that change hands, sparks without contact. A detailed prompt makes this rarer, it never rules it out. So: plan the action, write it exactly, look at the result, and have a safe shot ready.

## 1. Decide first whether it has to move

| The sentence is about | Make |
| --- | --- |
| A place, a person, weather, an animal, smoke, fire, water | A clip: slow, natural movement works well |
| One simple contact (a hand lays a branch down, a knife rests in a cut and draws back once) | A clip, written as below |
| A technique with several steps, small parts or a changing object (striking a fire, lashing, carving a notch, felling a tree) | Two or three shots: **before** (tool in place, not moving) · **detail** (the one moment of contact, or a still) · **result** (the finished cut, the glowing ember). The cut between them tells the action |
| A mechanism or a cross-section | A drawn clip (Explainer), if the brief says yes, or a still |

A correct still with slow camera motion is better than a clip that does it wrong.

## 2. Work it out before you write

Answer these from `research.md`; if it does not say how the thing is done, ask the main session for the researcher instead of guessing.
1. Which tool exactly, of which time? What does it look like, and what does it never look like?
2. Left hand: what does it hold, how, where? Right hand: the same. Where is every finger in relation to the edge?
3. Which part of the tool touches which part of the material, at what angle?
4. In which direction does it move, how far, how often? Once is best.
5. What does the material do at that moment, and what is different afterwards?
6. What is the wrong version that a model likes to draw?

## 3. The prompt

One clip, one action, one camera move, 4 to 8 seconds. Whole sentences, in this order:

1. **Shot:** size, angle, lens feeling, fixed or one slow movement. For hands: close-up, camera fixed, both hands and the point of contact in frame the whole time.
2. **Start:** what is where in the first frame, hand by hand.
3. **Action:** the single movement, with contact, direction and speed ("draws the blade once, slowly, away from the left hand").
4. **Reaction:** what the material does because of it, at the same moment.
5. **End:** the last frame, visibly different from the first.
6. **Constant:** two hands with five fingers each, the tool keeps its shape and stays in the same hand, nothing appears or disappears, objects do not pass through each other, time runs forward only.
7. **Place, light, style** from `style.md` and the palette. No writing in the picture.

Say what is there rather than what is not; keep the "not" sentences to the one or two mistakes that are likely. Words such as "epic", "dynamic" or "using the knife skilfully" say nothing: name the movement.

**Start from a picture.** Make the first frame as a still, open it, and check grip, edge and tool. Only when it is right use it as the clip's first frame (Flow: `first_frame`), and let the prompt describe the movement alone. This prevents most mistakes, and pictures cost less than clips (in Flow usually nothing). For an action with a clear end also give the last frame (`last_frame`), if the result was drawn right.

## 4. Examples

**Flint and steel** (three shots; the steel gives the sparks, the ember is small and has no flame):
- *Before, still:* "Close-up at hand height. The left hand holds a grey flint the size of a matchbox between thumb and bent forefinger, its sharp edge pointing up and to the right. A thumbnail-sized piece of black charred cloth lies on top of the flint, held by the thumb, its edge level with the sharp edge. The right hand holds a C-shaped steel striker, knuckles inside the curve, its flat outer face ready just above the flint's edge."
- *Contact, clip of 4 seconds from that still:* "The camera is fixed. The right hand moves the striker down once in a short, quick, glancing stroke, so that its flat face scrapes along the sharp edge of the flint. At the moment of contact, and only there, a few short orange sparks spring from the edge; one lands on the black cloth and leaves a pinpoint of glowing red. The left hand and the flint do not move. The striker stops below the flint."
- *Result, clip or still:* "Macro shot. A small red glow creeps slowly outward across the black charred cloth, which lies in a nest of dry shredded bark. A thin thread of smoke rises. There is no flame yet."
- Likely mistakes: a flame straight from the flint, a stone struck on a stone, a modern ferro rod, sparks in the air without contact.

**Axe on a tree** (never the whole felling in one clip):
- *Clip:* "Medium shot from the side, fixed camera. A man stands with feet apart beside an upright pine as thick as a thigh. Both hands are on the axe handle, the left at its end, the right just above it. A V-shaped notch with pale fresh wood is already cut at knee height on the side facing us. The axe comes down once at a slant and its sharp edge bites into the upper face of the notch and stays there. One pale chip flies off to the front. The trunk shivers, a little snow falls from the branches, the tree stays standing."
- Then a separate shot of the notch grown to a third of the trunk, and one of the tree lying in the snow.
- Likely mistakes: the blunt back of the axe hits the wood, the blade passes through the trunk, a cut without a notch, the tree falls after one blow.

**Knife, cutting a slice:**
- "Close-up from slightly above, fixed camera. The left hand holds the dark block down at its left end, fingertips curled back, a hand's width away from the blade. The right hand holds the wooden handle; the sharp edge points straight down into the block, the blunt back of the blade up. The blade is already halfway through. The right hand presses down slowly once until the blade touches the board; a finger-thick slice leans away to the right and lies down. The rest of the block has become shorter by that slice."
- Likely mistakes: the edge points up, the blade lies flat on top, the slice grows back.

**Knife, peeling bark:** "The left hand holds the branch still, behind the blade. The right hand pushes the blade away from the left hand, almost flat along the wood. One long strip of bark curls up in front of the edge and stays attached at its far end; behind the blade the wood is pale and bare." Likely mistakes: a strip that hovers beside the knife, a blade drawn towards the hand that holds the wood.

**Walking:** "He walks from left to right, away from the camera, leading the horse by a rope: the man is in front, the horse behind him. Every step leaves a new print in the snow." Likely mistakes: the man behind the horse, feet that slide, no footprints.

## 5. Length: one shot, one use

- A clip or picture is used **once** in a video. Never play a clip again, backwards, or forwards and back; never lengthen one with ffmpeg, and never cut one clip in two to fill two places.
- Count first: the length of the narration of a scene (about 2.3 words a second until the voice exists) divided by 5 to 8 seconds is the number of shots it needs. A scene of 75 words needs about five shots, not one clip.
- Different shots of one thing count as different: wide, hands, face, detail, the view he sees, the result. Change place, size or angle, not only the wording.
- When a shot has to run on, make new footage that continues it, from its last frame (Flow: `chain_previous`, `first_frame` with the clip, or `flow_extend`), and describe what happens **next**.
- The render slows a clip down a little (to 85 % at most) when it is slightly short. What is missing beyond that is reported, and needs one more shot.

## 6. Look at every clip

`npm run visuals -- "<video folder>"` costs nothing and writes `output/check/visuals.md` and `clips-*.png`: eight frames of every clip in a row, from start to end. Open them, and for a hand or tool clip also look at the clip's single frames in full size when something is unclear. Ask of every row:
- Right tool, held by the right end, edge towards the material?
- Is there contact at the moment something happens, and does it happen because of it?
- Do cut, chip, slice or ember stay in the following frames?
- Hands: two, five fingers, the same hand holds the same thing? Is anybody walking backwards, is anything growing back?

When it is wrong: name the mistake in one sentence, change the prompt (or the first frame) at exactly that point, and make it again. At most two new tries for a shot, and only within the approved credits. Still wrong: replace it with a before-and-result pair or a correct still, and say so in your final message. Never pass on a clip you know to be wrong.
