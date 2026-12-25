# A long calculation on a page that must not freeze, and a rule that kept failing at its edge

**Problem.** A visitor's picture is turned into up to 180000 stitches in the browser. In one piece that holds the page up for longer than the 50 ms a task may take, and so does drawing them. Small details of the picture have to survive, dust in it does not matter.

**What failed.**

- 8 ms of drawing commands a frame. The browser needs several times that to paint them, and tasks of 51 and 52 ms came out. 4 ms was enough.
- Telling dust from small dots. "Drop a speck with nothing beside it" lost whole patterns. "Unless nothing else is left" lost some of a set of equal dots, because shrinking a picture gives equal dots different pixel counts. "Unless they are 2% of the picture" lost a ring of dots around a logo. Each fix passed its tests and failed on the next picture.
- `DOMParser` to give an SVG a size. For a broken file it makes an error page with inline styles, and the CSP reports them.
- `new IntersectionObserver(([entry]) => ...)`. The first notice of a batch can be stale: "off" and "on" arrive together after a quick scroll, and the patch stayed paused. It showed up as one failure in six runs.
- Freezing the page through the debugger to test a hidden tab. Headless Chrome leaves it hidden afterwards. A second tab in front works.
- Timing an animation in a Chrome window that is not in front. It paints once a second, so the page looks far too slow. Count the frames beside the time.

**What worked.**

- The calculation is a generator with a `yield` at least every row, and a loop that runs it for 8 ms at a time. No web worker, so no second file whose name can be missing during a deploy. A 13 megapixel photo is worked out in about 0.15 s, 0.6 s at 4 times slower, with no long task.
- Taking the rule out. A speck that touches a color joins it, one that lies alone stays.
- A region that a speck joins keeps its color for that round. Without that a checkerboard swaps its colors until nothing is left.
- Tests that state the rule for many sizes ("only a picture without a solid pixel gives nothing") found cases that single examples had missed.
- Seventeen seeded breaks, each of which has to fail one browser check.

Measured in headless Chrome and seen in Chrome on the live site. Not run in Safari or Firefox.

**Limits.** On a colored ground, details under about 1.2% of the picture's width may be lost, in `calm`.

**Files.** `src/scripts/stitches.js` (`stitch`, `joinSpecks`, `edges`), `src/scripts/stitch-it.js` (`take`, `run`, `readDrawing`), `src/scripts/threads.js`, `tools/polyneon.py`.
