# The Flutter coach: body

The coach has a physical presence on the board: a small, white, glowing butterfly, about 38×32 px. His words appear in sky-blue Newsreader serif wherever he writes, and the butterfly is *him*: where he is, what he's attending to, and what mood he's in. The current implementation is the `BF` engine in `app/chalkboard.html` (originally `butterfly-lab.html`).

## What the body can do today

| Gesture | What it looks like | What it means |
|---|---|---|
| **Rest** | Slow wingbeats, sometimes holding the wings open (basking), a small looping drift; now and then flutters off a little and comes back. | Present, watching, not interrupting. |
| **Read** | Hovers near the block you just wrote while a soft sweep of light passes over it. | "I'm reading what you wrote." |
| **Think** | Fast, shallow wing shiver; the glow brightens and pulses. | Weighing whether and how to speak. |
| **Write** | Hovers in the gap beside its note, moving down line by line as the words appear. | Speaking. |
| **Fly** | A curved path that lifts and drops in, with irregular flaps, a mid-air glide, banking into turns, and a soft landing; a faint light trail and a few motes. | Moving its attention somewhere. |
| **Point** | Perches beside your column, turns to face a token, and shines a thin beam of light onto it; the token glows. | "This, exactly." |
| **Ride** | Follows a moving thing in a diagram (a node sliding, a coin moving through states, a token through dice). | "Watch this with me." |
| **Rest beside** | After writing, settles just outside its note, never on text. | Done speaking, still here. |

The anatomy is animated: forewings and hindwings move out of phase, the wings fold in perspective and their tips flex, the abdomen trails turns and pumps with each beat, the antennae lag behind motion, and the glow breathes.

On the night board the butterfly is also a light source. A wide, soft pool of light drifts slowly after it, so whatever it attends to is a little brighter.

## Rules the body follows

- It never sits on text.
- It never jumps or teleports. It always flies.
- It goes quiet when the user is in flow.
- Its mood comes from the coach's state (resting, reading, thinking, writing). It isn't decoration.

## Open questions about the body

- Should it have more gestures: nodding agreement, a doubtful hover, landing on an idea to "hold" it, carrying something from one place to another, or a "look back" gesture that revisits earlier work?
- Should the user be able to call it, wave it off, or move it?
- How should it express uncertainty, delight, or "I was wrong"?
- Should it change over time with the user (for example, brighter as they need it less)?
