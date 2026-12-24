# A brush for a page that has no cursor

**Problem.** The paint follows `pointermove`. On a phone the browser takes the finger over as soon as it scrolls: about two moves get through, then `pointercancel`, and almost nothing is painted.

**What failed.**

- Following the finger was ruled out before it was built: a finger that scrolls stays over the same spot of the page, so it would leave a blob and no line.
- `Input.synthesizeScrollGesture` in the test. The page did not scroll, the pointer moves all came through, and the unchanged page passed. Raw `Input.dispatchTouchEvent` calls scroll, glide on and cancel the pointer. Have the test check that `scrollY` moved.
- Checks that looked only at how much was painted. Wrong versions passed them: a brush that stops when the finger lifts, one that does not weave, one that goes on painting under a mouse or a key.

**What worked.**

- The scroll moves the brush: a sine over the page's own height, from where the page was to where it is. The last input decides whether a scroll is a finger's, so a touch laptop is right too.
- The canvas lies on the page in a box that covers it, and each redraw shifts it to the window. Pinned to the screen, it stood still until the script ran while the page had already moved. The box cuts it off, so it does not make the page longer.
- `height: 100lvh` for the canvas, so its size does not depend on the address bar.
- Six wrong versions of the script, each of which has to fail one case, show what the test can see.

Measured in headless Chrome with simulated touch. On a real phone it was looked at on the live site and passed, not measured.

**Files.** `src/scripts/ink.js` (`follow`, `draw`, `measure`), `src/styles/global.css` ("Ink").
