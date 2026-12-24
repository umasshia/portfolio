# Lights that a finger turns on and nothing turns off

**Problem.** The talking boxes' rings light when someone is at the boxes. On a screen with both hover and touch, a finger lit them and they stayed lit. A finger reports `pointerleave` every time it lifts, so the script ignores it for anything but a mouse, and nothing else took its place.

**What failed.**

- `pointerover` anywhere outside the boxes as the sign that the visitor is elsewhere. When the lights change, Chrome sends it again for a mouse that has not moved, so a cursor resting on the text put out the rings a finger had just lit.
- Only turning the rings off. After a tap elsewhere, a mouse still resting on the boxes does not enter them again, so its movement has to light them too.
- Testing "elsewhere" on the caption. It is in the same `<figure>` as the boxes, and a fix that listened only on the figure passed.

**What worked.**

- Where there is hover, the last `pointerdown` or `pointermove` in the window decides: on the boxes the rings go on, anywhere else off, unless a button in the boxes has `:focus-visible`. Phones keep their own rule, being on screen.
- Headless Chrome reports no hover, and its touch emulation turns hover off. For a touch laptop, start it with `--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=6`, leave touch emulation off and send `Input.dispatchTouchEvent`. Have the test check `matchMedia("(hover: hover)")` and the `pointerType` it got.
- A script can be tried before it is edited: answer the page's request for it with `Fetch.fulfillRequest`.
- Close the test's Chrome also when opening the page fails. 32 of them were left running here.

Not tried on a real touch laptop, nor in Firefox or Safari.

**Files.** `src/scripts/akvar.js` (the section "The rings: someone is here").
