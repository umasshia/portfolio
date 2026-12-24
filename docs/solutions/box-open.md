# A pull that Safari takes for a scroll

**Problem.** On an iPhone, pulling the red box's panel down scrolled the page and the box stayed shut. The box had `touch-action: pan-down` at its back: the browser may scroll when the finger goes up, and a finger going down is the page's. MDN's compatibility data lists `pan-down`, `pan-up`, `pan-left` and `pan-right` as not supported in Safari. It drops the line, and the `pan-y` of the rule before it stays: scrolling both ways.

**What failed.**

- Trying to see it in Chrome with a phone emulated. Chrome supports `pan-down`, so every way of opening the box worked there. Forcing `pan-y` on `.turn.pullable` showed the same thing as the iPhone.
- Suspecting that day's changes to the paint. The rule was as old as the box.
- Asking in `touchmove` whether the box can be pulled. `pointermove` comes first, and by then the pull has begun and the class `pullable` is gone.

**What worked.**

- A `touchmove` listener with `{ passive: false }` that cancels the scroll when the finger goes down more than sideways. Whether the box can be pulled is asked at `touchstart`. `pan-down` stays for the browsers that have it.
- Checks for what must stay, with the fallback forced and without: a swipe up on the back scrolls, a swipe on the front or on the open box scrolls, a sideways swipe turns, the arrow pulls.
- Logging the order of the events during one pull, after the first version did nothing.

Measured in headless Chrome with simulated touch. In Safari on an iPhone it was tried by hand and passed, not measured. Before using a `touch-action` value, look it up for Safari.

**Files.** `src/scripts/akvar-turn.js` (the section "The hand"), `src/styles/global.css` (`.turn`, `.turn.pullable`).
