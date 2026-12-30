# A pause no stop can divide, and a test that was red for another reason

**Problem.** On fine patterns (stripes of 2 px, a checkerboard of 4 px at 800 px) the page stood still for about 0.1 s now and then on a machine 4 times slower, in about 4 of 50 rounds. It was the browser's garbage collection. The test "no stretch of work between two stops is long" was red now and then as well, and the same cause was the guess.

**What failed.**

- Counting rare stalls. At 4 of 50 a clean run says nothing, and every version needs about 100 rounds.
- Forcing collections in Chrome over the debugging port. They get help from other threads and took 38 ms at most on code that stalled for 100.
- Fewer objects alone. With flat ordinary arrays there was almost nothing left to go through, and the stripes were still held up in 8 of 10 rounds.
- Keeping notes in the measuring script. A small array for each of millions of steps made collections of 280 ms, all of them the script's own.
- One limit for the whole run in the heap test. It came from the stitching, and the test hardly looked at the ordering, which has far fewer stops. Old code in `sewing-order.js` went unnoticed until it was put back on purpose.
- Two new stops for the flaky test. Taken out again, nothing changed.

**What worked.**

- Leaving the collector to the page's own thread: `--js-flags=--single-threaded-gc` for Chrome. The old code then stalled on the stripes in 13 of 13 rounds, so 10 rounds show whether a change helps.
- Typed arrays for whatever there are thousands of: steps along outlines, runs, stitches, places. Their numbers lie outside the heap that is walked and copied. A list of unknown length doubles when it is full (`numbers`).
- Naming a thing by its number, with its fields in arrays beside each other, where there was an object for each.
- Testing the heap in use after a forced collection, in MB. It is the same within 0.6 MB on a busy machine, where times are not.
- Taking the collections out of each step's time. The flaky test's slow step was still there: `for...of` over 640000 bytes of a typed array takes at least twice as long as counting by index.
- 14 busy processes beside a flaky test. It was red every time on the old code, where it had been 1 in 5.

**Limits.** A step or a collection may take about 42 ms at 4 times slower. The longest collection on the checkerboard is 25 to 39 ms, so it has the least room. The heap test does not notice the small objects for the ends of strokes coming back; only the check in Chrome does. Not run in Safari.

**Files.** `src/scripts/stitches.js` (`numbers`, `walk`, `column`, `rows`, `findDots`), `src/scripts/sewing-order.js` (`inOrder`, `grid`, `nearestNext`, `route`), `tests/stitches.test.js` ("little is left lying for the browser to clear away").
