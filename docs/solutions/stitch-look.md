# A moving marker that was never where the work was, and checks that a busy machine turned red

**Problem.** A needle is drawn over a patch while its stitches appear, about 760 a second on the badge. It has to be where they appear, and it must not tremble.

**What failed.**

- The needle's place as an average over about 40 stitches to each side. On large shapes that is smooth and right. Where the next stitch belongs to a piece far away, the average lies between the two, and thread appears at both ends with the needle over neither: on a crest with small outlines 5% of the satin was more than 96 px off, with a ring 26 px wide.
- Judging that on one easy picture. The check printed 10.4% for the crest and 4.2% for the badge. The crest's number was put down to the check's own formula, and only the badge was judged. The number was partly the formula and mostly true.
- Looking for the nearest piece among all pieces. It took 0.2 s for a crest and 22.7 s for a checkerboard with 5866 pieces.
- Running browser checks that judge time beside other work. At a load of 3 to 4 on 16 cores one was clean, at 12 to 35 it was red, on the same build.
- Running a page's clock three times faster to save time in a check. The page works in slices of 8 ms by that clock, so each became under 3 ms, and a picture that needs half a second took six.

**What worked.**

- Pieces. The order says where each begins. The average stays within a piece, and between two the needle travels while nothing is sewn.
- A grid of squares for the nearest piece: 0.16 s for the checkerboard. The first version of it was wrong and passed the tests for the order. A fingerprint of the result before and after showed it, and a comparison with a plain search on random points found where.
- Timing a red check again with the load written beside each run, before calling it a fault of the page or of the machine.
- Showing thread sizes side by side as real renders, at page size and close up, before changing one.

**Files.** `src/scripts/sewing-order.js` (`inOrder`, `needleWay`, `grid`), `src/scripts/stitch-it.js` (`plan`, `due`, `course`), `tests/sewing-order.test.js`.
