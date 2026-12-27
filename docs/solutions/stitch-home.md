# A page that starts something by itself must not move, and a start that nobody asks for again

**Problem.** The patch sews itself once half of it is on screen, on the home page and the case study. Nobody pressed anything, so nothing around it may move, and it has to start in every case where it is in view and idle.

**What failed.**

- Checking the layout at 390 and 1280 px only. The line under the patch had one line of height above 640 px, but its column is 327 px wide at a 641 px window and has its full 480 px only from about 807. Between 641 and 768 px the text went from two lines to one and back, and the buttons and screenshots moved 24 px each time. Seventeen green browser checks missed it; the reviewer found it by trying the widths between.
- A button whose label changes. "Sew it", "Finish" and "Sew again" have different widths, and in Georgian at 390 px the longest one pushed the second button to a new row, 72 px of page. As long as a press caused it nobody minded.
- Relying on the `IntersectionObserver` alone to start. It reports a change of what is in view. When a visitor's file fails while the patch is already in view, nothing changes, no notice comes, and the badge never starts.
- `dragCancel` through the debugger, to test a file taken out of the window. Headless Chrome sends the page no event for it. Moving the pointer to a point outside the window gives a real `dragleave`.

**What worked.**

- Working out from which window width the longest text fits on one line, and keeping two lines below that (820 px). Then all 413 thread names at 21 widths, not two.
- `data-widest` on the button: a hidden `::after` holds the longest label at height 0. It needs `visibility: hidden`, or a screen reader reads "Sew it Sew again".
- One function, `greet`, that asks whether everything is ready to start. The observer calls it, and so does the end of a file that gave no patch.
- Breaking the page on purpose, one thing at a time, and an unbroken copy through the same checks first, so that a break is not counted when the copy itself fails.

**Limits.** Esc during a drag is not tested. Not run in Safari.

**Files.** `src/scripts/stitch-it.js` (`greet`, the observer, the drop handlers), `src/styles/global.css` (`.stitch-now`, `.button[data-widest]`), `src/components/Button.astro`, `src/components/StitchIt.astro`.
