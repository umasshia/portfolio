# Focus that falls off a hidden button, and a table that is as wide as its longest word

**Problem.** When the browser takes the WebGL drawing away, the buttons under the patch are hidden, and the keyboard focus on one of them falls to the page's body. It stayed there after the drawing had come back. And from 768 px to about 1030 px the home page and the case study were wider than the window, because the thread table stood beside the patch without room for it.

**What failed.**

- Clearing the remembered button only on `focusin`. The browser moves the focus off a hidden button at its next turn, not at once. When the drawing is back before that, `focus()` changes nothing and fires no `focusin`, so the button stayed remembered and a later loss could pull the person back to it. All 26 checks passed with this fault; a plan checker found it by trying the case.
- Waiting for that quick return to happen by itself in a test. On the case study it came within a few tries, on the home page in none of 25. Sending the "lost" and "restored" events right after each other makes it certain.
- Taking the one width in the task (770 px) for the fault. It was a range, on four pages, and with a photo's thread names it reached 60 px further than with the badge's.
- Measuring after a screenshot in headless Chrome. Taking one of more than the window hides the scroll bar, and the page is 15 px wider afterwards.
- Counting a green check as proof whatever the machine is doing. Some checks pass because something has not happened yet, and a busy machine keeps it from happening.

**What worked.**

- `flat` remembers the button only when the focus is on one, and otherwise leaves what it has. It runs again when the window is resized while the drawing is gone, and the focus is on the body by then.
- `focusin` alone to notice that someone has moved on. A click on text fires it too, because `main` has `tabindex="-1"`.
- `focus({ preventScroll: true })`. Without it the page jumped by 1546 px when the person had scrolled away.
- Putting all 413 thread names into the table and reading its width: 393.6 px. With the patch, the gap, the gutters and a scroll bar that is a window of 1033 to 1035 px, so the table stands under the patch up to 1039.
- A breakpoint by the window's width. A layout by the table's content would change with each picture.

**Limits.** At 1040 px the table has 7.4 px to spare with a scroll bar of 15 px. The focus and the widths were seen in Chrome only, the focus also on a real card (Radeon RX 9070 XT). A click on the bare margin outside `main` while the drawing is gone does not count as moving on; that is argued from the code, not measured. No test in `tests/` holds either fix.

**Files.** `src/scripts/stitch-it.js` (`place`, `flat`, the listener `webglcontextrestored`), `src/styles/global.css` (`.stitch` and its block for 1039px).
