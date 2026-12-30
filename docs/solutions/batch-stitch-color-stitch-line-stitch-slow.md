# A page that froze where nobody had looked, a light row with two causes, and a color rule that is not about size

**Problem.** Working out a picture held the page up for up to 0.6 s on a machine 4 times slower. A plain area had faint light rows along the stitches. A small mark in a logo, red dots around a navy disc, was sewn in the color beside it.

**What failed.**

- Adding stops (`yield`) to the loops the task named. The longest stretches were elsewhere: a last look at 100000 corners, a counter that started again with each shape, and the packing of all stitches in the task that uploads them.
- More stops against garbage collection. 100000 points as small arrays are cleared away in one go, and no stop divides that.
- A check that ended where the work ended. It stopped 1 ms before the hand-over to the graphics card and reported 0 stalls, while 11 of 30 rounds stalled at that moment.
- One clean run as proof. A stall that comes in 1 of 12 rounds needs many rounds, and the same pictures in the same order.
- Calling light rows chance because the eye did not see them. Brightness followed how far a row lies on top of its neighbours, with a correlation of 0.86.
- Mixing stitches at the border of two bands at random. It takes the bright row away and leaves a wider, fainter stripe.
- Averaging along straight lines to check a wavy border. Light that follows the wave does not show there. A plan checker found that.

**What worked.**

- Timing every step between two stops, with the source line in the `yield`. The slow place then has a name.
- Keeping the fastest time of each step over several rounds. The same picture always goes through the same steps, and a busy machine only makes a step slower. Such a test holds at a load of 70.
- Flat lists of numbers for points, and comparing the result of 56 pictures byte by byte before and after.
- Taking each new stop out alone. Five of them did nothing and went.
- The unbroken copy among the deliberate breaks. It was red, and that led to the two stalls left.
- Chrome's profiler over CDP (`Tracing.start` with `devtools.timeline` and `disabled-by-default-devtools.timeline`) to see what is inside a long task. With more categories it slowed the page so much that the stall did not come.
- The shift of a row's start for each stitch and not for each row, and a border between bands that goes up and down slowly.
- A small color counts when it is not a mix of two others (distance to the line between them in CIELAB). Noise and soft edges are mixes. Size alone could not tell a red dot at 0.33% from a shade at 1.5%.

**Limits.** On the finest patterns, on a machine 4 times slower, garbage collection held the page up for about 0.1 s now and then until stitch-garbage: up to 86 MB of small objects and lists were in use at once. Along the wavy border the rows are about 2 of 256 levels lighter, half of before. A dot under about 5 px at 800 px gets no thread of its own, and neither does a mark whose color lies between two others. Measured in headless Chrome without a graphics card. Not run in Safari.

**Files.** `src/scripts/stitches.js` (`readColors`, `isMix`, `outlines`, `smooth`, `walk`, `shapesOf`, `sewColor`), `src/scripts/sewing-order.js` (`bandOf`, `inOrder`, `route`, `strokes`), `src/scripts/thread-gl.js` (`pack`, `load`), `src/scripts/stitch-it.js` (`take`, `plan`), `tests/stitches.test.js` ("no stretch of work between two stops is long"), `tests/sewing-order.test.js` ("no row lies on top of its neighbours all along").
