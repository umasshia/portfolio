import assert from "node:assert/strict";
import test from "node:test";
import { inOrder, needleWay } from "../src/scripts/sewing-order.js";
import { stitch } from "../src/scripts/stitches.js";

const ORANGE = [232, 110, 44, 255], CREAM = [244, 236, 216, 255], NAVY = [27, 42, 74, 255], GREEN = [34, 140, 130, 255];
const ROW = 0, SATIN = 1, UNDER = 2;

const all = (work) => { for (;;) { const step = work.next(); if (step.done) return step.value; } };
// A picture from a function: pixel -> [r, g, b, a], or nothing for transparent. What stitch() makes of it, and that in order.
function sew(w, h, color) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = color(x + 0.5, y + 0.5); if (c) pixels.set(c, (y * w + x) * 4); }
  const found = all(stitch(pixels, w, h));
  return { found, sewn: all(inOrder(found, w, h)) };
}
const disc = (x, y, r) => Math.hypot(x - 320, y - 320) < r;
const badge = sew(640, 640, (x, y) => {
  if (y > 398 && y < 450 && x > 104 && x < 536) return GREEN;
  if (Math.abs(x - 320) < 44 && Math.abs(y - 270) < 44) return CREAM;
  return disc(x, y, 234) ? ORANGE : disc(x, y, 280) ? CREAM : disc(x, y, 320) ? NAVY : null;
});
// With a narrow bar in the middle, which is satin and not on the patch's edge.
const ring = sew(640, 640, (x, y) => (Math.abs(x - 320) < 100 && Math.abs(y - 320) < 8 ? CREAM : disc(x, y, 150) ? ORANGE : disc(x, y, 280) ? NAVY : null));
// Small outlines all over, as in a crest: rings, letters' strokes and dots in two threads.
const crest = sew(640, 640, (x, y) => {
  if (!disc(x, y, 300)) return null;
  const [u, v] = [x % 80, y % 80], r = Math.hypot(u - 40, v - 40);
  if ((r > 22 && r < 28) || (Math.abs(u - 40) < 2.5 && Math.abs(v - 40) < 14)) return NAVY;
  return Math.hypot(u - 6, v - 6) < 5 ? CREAM : ORANGE;
});
const PICTURES = Object.entries({ badge, ring, crest });

const at = ({ stitches }, n) => stitches.subarray(n * 4, n * 4 + 4);
const middle = (patch, n) => { const [a, b, c, d] = at(patch, n); return [(a + c) / 2, (b + d) / 2]; };
const named = (patch, n) => [...at(patch, n), patch.kinds[n]].join();

test("the order changes no stitch, loses none and sews none twice", () => {
  for (const [name, { found, sewn }] of PICTURES) {
    const names = (patch) => Array.from(patch.kinds, (_, n) => named(patch, n)).sort();
    assert.deepEqual(names(sewn), names(found), name);
    assert.notDeepEqual(sewn.stitches, found.stitches, name);
  }
});

test("the runs follow each other and hold the stitches of their own thread", () => {
  for (const [name, { found, sewn }] of PICTURES) {
    const threads = new Map();
    for (const { thread, from, to } of found.colors) for (let n = from; n < to; n++) threads.set(named(found, n), thread.code);
    let next = 0;
    for (const { thread, from, to } of sewn.runs) {
      assert.equal(from, next, name);
      assert.ok(to > from, `${name}: an empty run of ${thread.code}`);
      for (let n = from; n < to; n++) assert.equal(thread.code, threads.get(named(sewn, n)), name);
      next = to;
    }
    assert.equal(next, sewn.kinds.length, name);
  }
});

test("a stitch keeps its shade, whenever it is sewn", () => {
  // The same patch with its colors sewn the other way round.
  const { found, sewn } = badge, other = all(inOrder({ ...found, colors: found.colors.toReversed() }, 640, 640));
  const shades = (patch) => Array.from(patch.shades, (shade, n) => `${named(patch, n)} ${shade}`).sort();
  assert.notDeepEqual(other.stitches, sewn.stitches);
  assert.deepEqual(shades(other), shades(sewn));
  assert.ok(new Set(sewn.shades).size > 1000 && sewn.shades.every((v) => v >= 0 && v < 1));
});

test("stitches appear where the needle is", () => {
  // The ring is 32 px wide on a picture of the working size.
  for (const [name, { sewn }] of PICTURES) {
    const { places: [x, y] } = all(needleWay(sewn));
    const far = Array.from(sewn.kinds, (_, n) => { const [p, q] = middle(sewn, n); return Math.hypot(p - x[n], q - y[n]); }).sort((a, b) => a - b), most = (part) => far[Math.floor(far.length * part)];
    assert.ok(most(0.95) < 30 && most(0.99) < 37, `${name}: 95% within ${most(0.95).toFixed(1)} px, 99% within ${most(0.99).toFixed(1)} px`);
  }
});

test("the needle travels between pieces and nowhere else", () => {
  for (const [name, { sewn }] of PICTURES) {
    const { places: [x, y], jumps } = all(needleWay(sewn));
    assert.equal(jumps[0], 0, name);
    for (let n = 1; n < jumps.length; n++) if (!jumps[n]) assert.ok(Math.hypot(x[n] - x[n - 1], y[n] - y[n - 1]) < 10, `${name}: moved without a stop at ${n}`);
  }
});

test("no loose thread is laid over rows already sewn", () => {
  for (const [name, { sewn }] of PICTURES) for (const { from, to } of sewn.runs) {
    const cell = (x, y) => `${Math.floor(x / 3)},${Math.floor(y / 3)}`, rows = new Set();
    let loose = 0, over = 0;
    for (let n = from; n < to; n++) {
      if (sewn.kinds[n] === ROW) rows.add(cell(...middle(sewn, n)));
      if (sewn.kinds[n] !== UNDER) continue;
      loose++;
      const [a, b, c, d] = at(sewn, n);
      let hits = 0;
      for (let i = 0; i <= 8; i++) if (rows.has(cell(a + ((c - a) * i) / 8, b + ((d - b) * i) / 8))) hits++;
      if (hits > 1) over++;
    }
    assert.equal(over, 0, `${name}: ${over} of ${loose}`);
  }
});

test("no row lies on top of its neighbours all along", () => {
  // Side by side, each of two rows covers the other here and there. One that is on top of both from end to end shows as a light line.
  const APART = 1.75, a = (-35 * Math.PI) / 180, half = Math.hypot(320, 320), rows = new Map(); // between two rows, and the first color's angle, as in sewing-order.js
  const { sewn } = sew(640, 640, (x, y) => (x > 40 && x < 600 && y > 40 && y < 600 ? GREEN : null));
  for (let n = 0; n < sewn.kinds.length; n++) if (sewn.kinds[n] === ROW) {
    const [x, y] = middle(sewn, n), row = Math.round(((y - 320) * Math.cos(a) - (x - 320) * Math.sin(a) + half) / APART);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push([(x - 320) * Math.cos(a) + (y - 320) * Math.sin(a), n]);
  }
  let judged = 0;
  for (const [row, own] of rows) {
    // Of the places where it touches the two rows beside it, those where it was sewn later.
    let over = 0, places = 0;
    for (const [t, n] of own) for (const beside of [row - 1, row + 1]) for (const [u, m] of rows.get(beside) ?? []) if (Math.abs(t - u) < 10) { places++; if (n > m) over++; }
    if (places < 150) continue;
    judged++;
    assert.ok(over / places < 0.65, `row ${row} is on top in ${Math.round((over / places) * 100)}% of ${places} places`);
  }
  assert.ok(judged > 150, `${judged} rows`);
});

test("the satin edge of the patch comes last of all", () => {
  for (const [name, { sewn }] of PICTURES) {
    if (name === "crest") continue; // its edge has dots of another thread
    const reach = name === "badge" ? 320 : 280, onEdge = (n) => Math.hypot(middle(sewn, n)[0] - 320, middle(sewn, n)[1] - 320) > reach - 12;
    const last = sewn.runs.at(-1);
    assert.equal(last.thread.code, "1966", name);
    for (let n = 0; n < sewn.kinds.length; n++) {
      if (n >= last.from) assert.ok(sewn.kinds[n] === SATIN && onEdge(n), `${name}: ${named(sewn, n)} in the last run`);
      else assert.ok(!(sewn.kinds[n] === SATIN && onEdge(n)), `${name}: a stitch of the edge at ${n} of ${last.from}`);
    }
  }
});

test("any picture that gives stitches can be put in order", () => {
  for (const [w, h] of [[1, 1], [640, 2], [2, 640], [12, 12], [640, 40]]) for (const color of [() => NAVY, (x) => (x % 40 < 20 ? ORANGE : NAVY), (x, y) => (x % 20 < 4 && y % 20 < 4 ? NAVY : null)]) {
    const { found, sewn } = sew(w, h, color);
    assert.equal(sewn.kinds.length, found.kinds.length, `${w} x ${h}`);
    assert.ok(sewn.stitches.every(Number.isFinite), `${w} x ${h}`);
  }
  const { sewn } = sew(20, 20, () => null);
  assert.deepEqual([sewn.stitches.length, sewn.runs.length], [0, 0]);
});

test("thousands of small pieces are put in order soon", () => {
  // Comparing each with each other took 22 s for such a picture; it takes about a tenth of a second.
  const start = performance.now(), { sewn } = sew(640, 640, (x, y) => ((Math.floor(x / 5) + Math.floor(y / 5)) % 2 ? ORANGE : NAVY)), took = performance.now() - start;
  assert.ok(sewn.parts.length > 2000, `${sewn.parts.length} pieces`);
  assert.ok(took < 5000, `${took.toFixed(0)} ms`);
});
