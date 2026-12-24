# Moving an entry changes its neighbors' paint

**Problem.** The background paint gives each `.work-entry`, `.site-entry` and `.section` a color by the pictures it finds inside, and the first test that matches wins. When TUFF's entry moved into the Work section, that section held two projects' pictures, and TUFF's test came first. The strip under Ptchwrk would have gone from orange to pink.

**What failed.** Comparing the built pages' text and links before and after: every line was as expected, because the color is chosen in the browser.

**What worked.**

- `places` in `ink.js` tests for Ptchwrk's `.figure-cutout` before TUFF's `.kit`, so the Work section keeps its orange. An entry still gets its own color, since the smallest block around a point wins.
- The script keeps its colors to itself. A headless Chrome can catch them: wrap `Array.prototype.sort` before the page's scripts run and keep the array whose items have `color` and `bottom`. Read the color at the headings and also 30 px under each entry, because the section's own color shows only in the strip between entries.
- The built files can be tested without a server: answer Chrome's requests from `dist/` with `Fetch.fulfillRequest`.

**Files.** `src/scripts/ink.js` (`places`, `colorAt`), `src/components/Home.astro`.
