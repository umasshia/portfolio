# Equal dots that came out unequal, and a fix that held the page up

**Problem.** Of equal small dots in a picture, some were sewn and others joined the shape they lay on, and those that stayed came out in different widths. On navy, 438 of 841 dots of 4 px stayed.

**What failed.**

- Another threshold on pixel counts. A dot 4 px across covers 11 to 14 pixels depending on where it falls, so a count treats equal dots differently, and a new threshold only moves the size at which it shows.
- Asking for one color around a dot, on the map of thread numbers. Half cream and half navy is nearest to green, so with a green thread anywhere in the picture the dot had two colors around it and was skipped. All 60 test fields were good, since none had a third color.
- Adding a `yield` to the loop that took one step of 66 ms. One of 15.5 ms was left: a `Set` that grows copies itself, and 640000 entries make that slow. A `Uint8Array` with one byte for each pixel does not grow.
- Trusting the timing test in Node. It was green at a limit of 12 ms while the page still had a task of 51 to 61 ms at 4 times slower.
- Timing pictures without a dot in them. Every check was green while the picture this was built for held the page up for about 180 ms.

**What worked.**

- Measuring below the pixel. The pixels on a soft edge are partly dot and partly ground. Adding up those parts gives the true area and middle wherever the dot lies.
- Taking the dots off the map before it is evened out, and putting them back after that.
- Looking for dots on a copy of the map in which a pixel whose color lies between two beside it gets the nearer of those, then on the map itself. A third color wider than about 1.15 px around a dot is a drawn line and stays.
- Finding a long step in the page: in a copy, each `yield` hands out its line number, and the loop in `stitch-it.js` notes every step over 10 ms with the two numbers it lies between. It named three places in one run.
- Sorting band by band. A sort cannot stop halfway. The old one compared the band first, so sorting each band on its own gives the same order.
- Taking each new condition out once. One break went unnoticed, because the test pictures were too mild: the densest dots that count are 2 x 3 px every 3 x 4 px, 53333 of them.

**Limits.** Dots from 2.5 to 10 px across at 800 px, 25 or more from their ground in CIELAB. Equal dots can still differ in a JPEG with a thread close to one of the two colors, about 1 px from their neighbour, and at about 11 px, where the rows begin. A picture of 12 finely mixed colors takes up to 2.9 times as long as before.

**Files.** `src/scripts/stitches.js` (`liftDots`, `findDots`, `plainEdges`, `sewDot`), `src/scripts/sewing-order.js` (`route`), `tests/stitches.test.js`.
