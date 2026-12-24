# A drawn button that keeps its size while its photo shrinks

**Problem.** The talking boxes are photos that shrink to 40% on a phone. The buttons drawn on their lids are set in px and kept their laptop size, so they looked too big.

**What failed.**

- Smaller widths, heights and offsets for the cap and the collar. The button's foot is 6px below the edge of the lid, behind the photo, at every width. With the offsets scaled and the 6px not, the collar sank out of sight.

**What worked.**

- `scale` on the two drawn parts, each with its `transform-origin` on the edge of the lid. `.akvar-button` keeps its size, so a finger has as much room as before, and the distance a press sinks shrinks along. The origins and the label's `bottom` follow from the px in the base rules: change one of those and these change too.
- `rotate` turns about the same origin, so moving it shifts a leaning part sideways. At 1.1 degrees that is 0.2px.
- Pictures of four sizes on the real page settled "too big, but that might be ok" with one answer.
- A test of the button's rectangle does not show that it can be pressed: with `pointer-events: none` the rectangle is the same. `document.elementFromPoint` at a few points of it does.

From 641px to about 1000px the photos are also smaller than full size and the buttons are not.

**Files.** `src/styles/global.css` (`.akvar-cap`, `.akvar-collar` and `.akvar-hint` in the `max-width: 640px` block).
