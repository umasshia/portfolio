# Sound that never starts by touch

**Problem.** Holding a talking box's button did nothing on a phone. The script waited for `audio.resume()` before it started to record. A browser counts a mouse press or a key at once as the visitor's permission for sound, but a finger only when it lifts. On a page not yet tapped the wait never ended, and the "already recording" flag then blocked every later hold.

**What failed.** Looking only at the symptom that was reported, the photos being selected: styles alone would have left the button dead. Testing with a mouse, or after one tap elsewhere on the page: both work on the broken page.

**What worked.**

- Do not wait for `resume()` in a `pointerdown` handler. Start what needs no sound, and call `resume()` again on `pointerup`.
- A button that is held cancels `touchstart`, so the browser's own long press does not start; pointer events still come. The area around it gets `user-select: none` and `-webkit-touch-callout: none`.
- Test each case in a new browser on an untapped page, with emulated touch. Chrome's fake microphone only beeps, and a recording made in the first seconds after loading came out short, so hold for over 2 s and wait 8 s first. `--mute-audio` keeps the test silent and changes nothing else.
- Emulated Chrome has no long press: that part needs a real phone.

**Files.** `src/scripts/akvar.js` (`start`, and the listeners at its end), `src/styles/global.css` (the rule for `.akvar, .turn-box`).
