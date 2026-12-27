# A button whose label changes under a double click, and a failure nobody asked about

**Problem.** The patch has one button: "Sew it", "Finish", "Sew again". The label changes with the first click of a double click, so the second click did what the new label says. And when the badge's image failed to load, visitors who had given no file read that their file could not be read, again at every scroll back.

**What failed.**

- Calling the fault on "Sew it" gone after measuring it on a busy machine. The badge took 500 to 900 ms to work out, so a second click 400 ms later came too early to do harm. On the same code with the machine quiet it took about 400 ms and the fault was there. A timing fault that does not show has to be made to show: a badge that is worked out at once gave it every time.
- Trying presses "450 ms apart" by waiting for the browser to answer each one first. They arrived 500 ms apart and more. Sent on a schedule, without waiting, they are exact to about 2 ms.
- Looking at the machine's load only when a check starts. Another project's tests began in the middle and half of the cases read "never started".
- Retrying a failed image with `decode()`. It does not fetch again: after one 404 the badge stays missing until the page is loaded again, also when the file is back.

**What worked.**

- One rule for the press and none for the labels: a press less than 500 ms after the one before is dropped, and starts the 500 ms again, so three clicks are one press as well. The browser's own count (`event.detail`) would do on a desktop; whether Safari on the iPhone counts taps was not known.
- `asked`: whether someone pressed for the badge. Without it the failure is silent. It is cleared where the job ends, and only by the job at work, or an older one would clear a press made after it.
- "Done" is written only when the message is empty. An error stays until the next press or picture, with no timer to guess how fast someone reads.
- Building and driving what is staged (`git checkout-index` into a folder) when one file holds two commits. That run also found the mistake about "Sew it".

**Limits.** Not run in Safari. "Done" is not announced for a sewing that ends under an error.

**Files.** `src/scripts/stitch-it.js` (`take`, `greet`, `done`, the click handler of `main`).
