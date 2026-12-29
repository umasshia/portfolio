# A drawing the browser can take away, and a pause that came from showing it too early

**Problem.** The patch is drawn with WebGL. The browser may take that drawing away and need not give it back, and a shader may not compile. Both left an empty or half drawn patch with buttons that did nothing. When the drawing did come back, the page was held up once for about 0.1 s. And with reduced motion, a bad file given while the badge was being worked out left the badge unsewn.

**What failed.**

- Testing the page without its drawing only at load. "No WebGL2" was handled there, but nothing led back to that state later.
- Looking for the pause in the shaders. A query for "compiled" had changed nothing in an earlier task. A fence after the shaders took it from 8 returns of 8 to 2 of 8, which looked like most of a fix, and the plan was ready to accept the rest.
- Timing only our own code. It was 8 ms of the 90. The rest came after our frame ended, in the same task.
- Guessing the words a deliberate break would be red with. The break was caught, with other words than the plan expected.
- A comment that gave a reason nobody had measured (asking for the shader status early would wait for the compiler). It waited 0 to 5 ms.

**What worked.**

- One function, `flat`, that puts the page back as it was built: flat badge, its threads, no buttons. The loss calls it, and so does a drawing that fails because of a shader. Hidden buttons are also what tells the drop handlers to do nothing.
- Keeping the canvas hidden from the loss until its first finished frame. That removed the pause: 0 of 8, and 8 of 8 again when only the hiding was taken out. The fence was then not needed and is not in the code.
- Building the whole change as a prototype before accepting a partial fix. It showed that the missing part came for free.
- `greet` is the one place that says when the badge starts, also with reduced motion.
- `loseContext()` and `restoreContext()` of `WEBGL_lose_context`, to cause a loss on purpose, in a test and by hand in the console.

**Limits.** Measured in headless Chrome without a graphics card; on a busy machine (load 10 to 36) 1 to 3 returns of 8 were still held up. One return on a real card (Radeon RX 9070 XT) had no task over 50 ms. Not run in Safari. A loss takes the keyboard focus off the buttons; since stitch-focus it comes back with the drawing.

**Files.** `src/scripts/stitch-it.js` (`greet`, `flat`, `draw`, the two context listeners, the drop handlers), `src/scripts/thread-gl.js` (`sound`, `lost`, `renew`).
