import assert from "node:assert/strict";
import test from "node:test";
import { inOrder, needleWay } from "../src/scripts/sewing-order.js";
import { stitch } from "../src/scripts/stitches.js";

const ORANGE = [232, 110, 44], CREAM = [244, 236, 216], NAVY = [27, 42, 74], GREEN = [34, 140, 130], WHITE = [255, 255, 255], RED = [200, 16, 46];

// A picture from a function: pixel -> [r, g, b] or [r, g, b, a], or nothing for transparent.
function draw(w, h, color) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = color(x + 0.5, y + 0.5);
    if (c) pixels.set([c[0], c[1], c[2], c[3] ?? 255], (y * w + x) * 4);
  }
  return { pixels, w, h };
}
// Four samples to a pixel each way, so edges come out soft as a browser draws them.
const soft = (color) => (x, y) => {
  let sum = [0, 0, 0], seen = 0;
  for (let i = 0; i < 16; i++) { const c = color(x - 0.375 + (i % 4) / 4, y - 0.375 + (i >> 2) / 4); if (c) { seen++; sum = sum.map((v, k) => v + c[k]); } }
  return seen ? [...sum.map((v) => v / seen), (seen / 16) * 255] : null;
};
function finish({ pixels, w, h }) {
  const work = stitch(pixels, w, h);
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}
const codes = (result) => result.colors.map((c) => c.thread.code);
const disc = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) < r;
const badge = (x, y) => {
  if (y > 199 && y < 225 && x > 52 && x < 268) return GREEN;
  if (Math.abs(x - 160) < 22 && Math.abs(y - 135) < 22) return CREAM;
  return disc(x, y, 160, 160, 117) ? ORANGE : disc(x, y, 160, 160, 140) ? CREAM : disc(x, y, 160, 160, 160) ? NAVY : null;
};
// How many stitches of the whole patch have their middle within r of a point.
const near = ({ stitches }, x, y, r) => { let n = 0; for (let i = 0; i < stitches.length; i += 4) if (disc((stitches[i] + stitches[i + 2]) / 2, (stitches[i + 1] + stitches[i + 3]) / 2, x, y, r)) n++; return n; };

test("badge: four threads, large areas first", () => {
  const result = finish(draw(320, 320, badge));
  assert.deepEqual(codes(result), ["1965", "1949", "1966", "1685"]);
  assert.deepEqual(result.colors.map((c) => c.hex), ["#e86e2c", "#f4ecd8", "#1b2a4a", "#228c82"]);
  // Each color's stitches follow the one before it, and together they are all of them.
  let from = 0;
  for (const c of result.colors) { assert.equal(c.from, from); assert.ok(c.to > c.from); from = c.to; }
  assert.equal(from, result.stitches.length / 4);
  assert.equal(from, result.kinds.length);
});

test("soft edges add no color", () => {
  assert.deepEqual(codes(finish(draw(320, 320, soft(badge)))), ["1965", "1949", "1966", "1685"]);
});

test("two colors on one thread become one", () => {
  // Two oranges far enough apart to count as two colors, both nearest to 1521.
  const result = finish(draw(120, 120, (x) => (x < 60 ? [204, 136, 102] : [221, 102, 34])));
  assert.deepEqual(codes(result), ["1521"]);
  assert.ok(near(result, 30, 60, 20) && near(result, 90, 60, 20));
});

const ring = (x, y) => (disc(x, y, 100, 100, 30) ? WHITE : disc(x, y, 100, 100, 70) ? RED : WHITE);
test("a plain background is left out", () => {
  const result = finish(draw(200, 200, ring));
  assert.equal(near(result, 12, 12, 10), 0);
  assert.equal(near(result, 188, 100, 10), 0);
  assert.ok(near(result, 100, 50, 10) > 0);
});

test("the same color enclosed is sewn", () => {
  const result = finish(draw(200, 200, ring));
  assert.ok(near(result, 100, 100, 15) > 0);
  assert.equal(result.colors.at(-1).thread.code, "1802");
});

test("a round logo touching the edges", () => {
  const result = finish(draw(200, 200, soft((x, y) => (disc(x, y, 100, 100, 100) ? NAVY : WHITE))));
  assert.deepEqual(codes(result), ["1966"]);
  assert.equal(near(result, 8, 8, 10), 0);
  assert.ok(near(result, 100, 6, 10) > 0);
});

test("one flat color is sewn whole", () => {
  const result = finish(draw(100, 80, () => ORANGE));
  assert.deepEqual(codes(result), ["1965"]);
  for (const [x, y] of [[8, 8], [92, 8], [50, 40], [8, 72], [92, 72]]) assert.ok(near(result, x, y, 8) > 0);
});

test("a transparent picture gives no stitches", () => {
  const result = finish(draw(50, 50, () => null));
  assert.equal(result.stitches.length, 0);
  assert.equal(result.colors.length, 0);
});

test("a noisy picture has at most 12 threads and no specks", () => {
  let seed = 7;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 24;
  const result = finish(draw(240, 180, (x, y) => [128 + 120 * Math.sin(x / 30) + random(), 128 + 120 * Math.cos(y / 25) + random(), 128 + 120 * Math.sin((x + y) / 40) + random()]));
  assert.ok(result.colors.length > 6 && result.colors.length <= 12, `${result.colors.length} threads`);
  assert.ok(result.smallest >= 12, `a region of ${result.smallest} pixels`);
});

test("every stitch stays inside the picture", () => {
  for (const [w, h, color] of [[320, 320, badge], [100, 80, () => ORANGE], [200, 200, ring]]) {
    const { stitches } = finish(draw(w, h, color));
    for (let i = 0; i < stitches.length; i += 2) {
      // Ragged ends reach over the edge a little; the drawing leaves 8 px around the picture.
      assert.ok(stitches[i] > -3 && stitches[i] < w + 3 && stitches[i + 1] > -3 && stitches[i + 1] < h + 3, `${stitches[i]}, ${stitches[i + 1]}`);
    }
  }
});

test("the same picture gives the same stitches", () => {
  assert.deepEqual(finish(draw(320, 320, badge)), finish(draw(320, 320, badge)));
});

test("extreme shapes do not throw", () => {
  for (const [w, h] of [[1, 1], [3000, 10], [10, 3000], [320, 1], [1, 320]]) finish(draw(w, h, (x) => (x % 40 < 20 ? RED : NAVY)));
});

const checks = (side, a = RED, b = NAVY) => (x, y) => ((Math.floor(x / side) + Math.floor(y / side)) % 2 ? a : b);
test("a checked picture keeps both colors", () => {
  for (const side of [4, 5, 8]) assert.deepEqual(codes(finish(draw(320, 320, checks(side)))).sort(), ["1734", "1966"], `${side} px`);
  // A checked field in a logo on a plain background, whole to its last corner.
  const flag = finish(draw(320, 240, (x, y) => (x > 80 && x < 240 && y > 40 && y < 160 ? checks(4, WHITE, [0, 0, 0])(x, y) : [0, 87, 184])));
  assert.deepEqual(codes(flag).sort(), ["1800", "1802"]);
  for (const [x, y] of [[90, 50], [230, 50], [90, 150], [230, 150]]) assert.ok(near(flag, x, y, 8) > 0, `nothing at ${x}, ${y}`);
});

test("a pattern too fine to sew becomes one color, soon", () => {
  for (const side of [1, 2, 3]) {
    const { pixels, w, h } = draw(320, 320, checks(side)), work = stitch(pixels, w, h);
    let steps = 0, step;
    do { step = work.next(); steps++; } while (!step.done);
    assert.equal(step.value.colors.length, 1, `${side} px`);
    for (const [x, y] of [[8, 8], [312, 8], [160, 160], [8, 312], [312, 312]]) assert.ok(near(step.value, x, y, 8) > 0, `${side} px, nothing at ${x}, ${y}`);
    assert.ok(steps < 60000, `${side} px took ${steps} steps`);
  }
});

test("squares that touch at a corner are sewn apart", () => {
  // Every satin stitch of a color stays with one of its squares, give or take the overhang.
  const side = 8, { colors, stitches, kinds } = finish(draw(160, 160, checks(side)));
  for (const { hex, from, to } of colors) {
    const odd = hex === "#c8102e" ? 1 : 0;
    let away = 0, satin = 0;
    for (let n = from; n < to; n++) {
      if (kinds[n] !== SATIN) continue;
      satin++;
      const x = (stitches[n * 4] + stitches[n * 4 + 2]) / 2, y = (stitches[n * 4 + 1] + stitches[n * 4 + 3]) / 2;
      if ((Math.floor(x / side) + Math.floor(y / side)) % 2 !== odd) away++;
    }
    assert.ok(satin > 0 && away < satin * 0.02, `${hex}: ${away} of ${satin} satin stitches lie on the other color`);
  }
});

test("only a picture without a solid pixel gives nothing", () => {
  const dots = (size, every, ground) => (x, y) => (x % every < size && y % every < size ? RED : ground);
  for (const ground of [WHITE, null]) for (const size of [1, 2, 3, 4, 5]) for (const every of [size + 1, 8, 20, 400]) {
    const what = `${size} px every ${every} on ${ground ? "white" : "nothing"}`, result = finish(draw(320, 320, dots(size, every, ground)));
    assert.ok(result.stitches.length > 0, `nothing for ${what}`);
    // From 3 px on, the dots themselves are sewn, and not only what they lie on. A lone one is a stray speck.
    if (size >= 3 && every > size + 1 && every < 400) assert.ok(codes(result).includes("1734"), `${codes(result)} for ${what}`);
    for (const v of result.stitches) assert.ok(v > -3 && v < 323, `a stitch at ${v} for ${what}`);
  }
  assert.ok(finish(draw(320, 200, (x, y) => (Math.floor(y) === 100 ? NAVY : null))).stitches.length > 0, "nothing for a thin line");
  assert.equal(finish(draw(320, 320, () => [200, 16, 46, 0])).stitches.length, 0);
});

test("a lone speck is sewn, one on a shape joins it", () => {
  const speck = (x, y, left) => x > left && x < left + 3 && y > 100 && y < 103;
  const result = finish(draw(200, 200, (x, y) => (speck(x, y, 60) ? RED : disc(x, y, 60, 100, 40) || speck(x, y, 150) ? NAVY : null)));
  assert.deepEqual(codes(result), ["1966"]);
  assert.ok(near(result, 151.5, 101.5, 3) > 0, "the lone speck is gone");
  assert.ok(near(result, 61.5, 101.5, 3) > 0, "a hole where the other one was");
});

// Round dots with soft edges, as a shrunk picture has them: the same dot covers more or fewer pixels from place to place.
const field = (across, apart, from, to) => {
  const middles = [];
  for (let y = from; y < to; y += apart) for (let x = from; x < to; x += apart) middles.push([x, y]);
  return { middles, at: (x, y) => middles.some(([mx, my]) => disc(x, y, mx, my, across / 2)) };
};
const bare = (result, middles) => middles.filter(([x, y]) => !near(result, x, y, 3)).length;

test("dots of one size are all sewn", () => {
  for (const [across, apart] of [[3.5, 10], [3.75, 9.25], [4, 9.25], [4, 10.25], [4.5, 10.75], [5, 11.3]]) {
    const { middles, at } = field(across, apart, 12.3, 150), result = finish(draw(160, 160, soft((x, y) => (at(x, y) ? RED : WHITE))));
    assert.equal(bare(result, middles), 0, `of ${middles.length} dots ${across} px wide, ${apart} apart`);
  }
});

test("a dotted field beside a large shape is sewn whole", () => {
  for (const [across, apart] of [[3.5, 10], [3.75, 9.25], [4.5, 10.75]]) {
    const { middles, at } = field(across, apart, 90.3, 190), result = finish(draw(200, 200, soft((x, y) => (at(x, y) ? RED : disc(x, y, 45, 45, 35) ? NAVY : WHITE))));
    assert.deepEqual(codes(result).sort(), ["1734", "1966"]);
    assert.equal(bare(result, middles), 0, `of ${middles.length} dots ${across} px wide, ${apart} apart`);
  }
});

test("a ring of dots around a large shape is sewn whole", () => {
  // 3.75 px is 0.5% of a working picture's width, just under the limit named in stitches.js.
  for (const across of [3.75, 4, 4.25, 4.5, 5]) for (const color of [NAVY, RED]) {
    const middles = Array.from({ length: 40 }, (_, i) => [160 + 125 * Math.cos((i * Math.PI) / 20), 160 + 125 * Math.sin((i * Math.PI) / 20)]);
    const result = finish(draw(320, 320, soft((x, y) => (disc(x, y, 160, 160, 100) ? NAVY : middles.some(([mx, my]) => disc(x, y, mx, my, across / 2)) ? color : WHITE))));
    assert.equal(bare(result, middles), 0, `of 40 dots ${across} px wide`);
  }
});

// Marks that cover less than 0.4% of the picture, in and around a navy disc on white.
const marks = (color, dots, across, change = (c) => c) => {
  const middles = dots === 1 ? [[160, 160]] : Array.from({ length: dots }, (_, i) => [160 + 125 * Math.cos((i * 2 * Math.PI) / dots), 160 + 125 * Math.sin((i * 2 * Math.PI) / dots)]);
  return { middles, result: finish(draw(320, 320, change(soft((x, y) => (middles.some(([mx, my]) => disc(x, y, mx, my, across / 2)) ? color : disc(x, y, 160, 160, 100) ? NAVY : WHITE))))) };
};

test("a small mark gets a thread of its own", () => {
  for (const [color, code] of [[RED, "1734"], [[42, 95, 168], "1829"], [[232, 160, 176], "1508"]]) for (const [dots, across] of [[40, 4.5], [12, 5], [1, 8]]) {
    const { middles, result } = marks(color, dots, across), what = `${dots} of ${across} px in ${code}`;
    assert.deepEqual(codes(result), ["1966", code], what);
    const { from, to } = result.colors[1], own = { stitches: result.stitches.subarray(from * 4, to * 4) };
    assert.equal(bare(own, middles), 0, `${what}: without a stitch of their own`);
    for (let i = 0; i < own.stitches.length; i += 4) assert.ok(middles.some(([x, y]) => disc(own.stitches[i], own.stitches[i + 1], x, y, across)), `${what}: a stitch at ${own.stitches[i]}, ${own.stitches[i + 1]}`);
  }
});

test("noise and mixes get no thread of their own", () => {
  // A gray between the navy and the white, as soft edges have.
  assert.deepEqual(codes(marks([125, 135, 155], 40, 4.5).result), ["1966"]);
  // One dot of 4 px in a picture of 800 is under the size that counts. From about 5 px on it has 12 even pixels.
  const dot = draw(800, 800, (x, y) => (disc(x, y, 400, 400, 2) ? RED : disc(x, y, 400, 400, 250) ? NAVY : WHITE));
  assert.deepEqual(codes(finish(dot)), ["1966"]);
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
  // Blots of 8 px in slightly other colors, as a JPEG leaves them, and grain in every pixel.
  const grainy = (strong) => {
    const blots = Array.from({ length: 1600 }, () => [random() * strong, random() * strong, random() * strong]);
    return (color) => (x, y) => color(x, y).map((v, k) => (k < 3 ? v + blots[(y >> 3) * 40 + (x >> 3)][k] + random() * 6 : v));
  };
  assert.deepEqual(codes(marks(NAVY, 1, 1, grainy(12)).result), ["1966"]);
  assert.deepEqual(codes(marks(RED, 40, 5, grainy(12)).result), ["1966", "1734"]);
  for (let i = 0; i < 4; i++) assert.ok(marks(NAVY, 1, 1, grainy(20)).result.colors.length <= 2, "more threads than the navy and the white");
});

test("no stretch of work between two stops is long", () => {
  // The page takes a turn at a yield and nowhere else. Every round goes through the same steps, and the fastest time of each
  // is kept: a busy machine only makes a step slower. On a machine 4 times slower 12 ms are about 50, the most a task may take.
  const spiral = (apart) => (x, y) => { const r = Math.hypot(x - 400, y - 400); return r < 390 && (r / apart + Math.atan2(y - 400, x - 400) / (2 * Math.PI) + 1) % 1 < 0.5 ? NAVY : WHITE; };
  const comb = (x, y) => (x > 20 && x < 780 && y > 20 && y < 780 && (y < 40 || Math.floor(x / 4) % 2) ? NAVY : WHITE);
  for (const [name, color] of Object.entries({ spiral: spiral(8), "fine spiral": spiral(4), comb, stripes: (x) => (Math.floor(x / 2) % 2 ? NAVY : WHITE), checks: checks(4) })) {
    const { pixels, w, h } = draw(800, 800, color), fastest = [];
    for (let round = 0; round < 4; round++) {
      let n = 0, result;
      for (const work of [() => stitch(pixels, w, h), () => inOrder(result, w, h), () => needleWay(result)]) {
        const steps = work();
        for (let step; !step?.done; n++) {
          const start = performance.now();
          step = steps.next();
          fastest[n] = Math.min(fastest[n] ?? Infinity, performance.now() - start);
          if (step.done) result = step.value;
        }
      }
    }
    const longest = fastest.reduce((a, b) => Math.max(a, b));
    assert.ok(longest < 12, `${name}: ${longest.toFixed(1)} ms without a stop`);
  }
});

/* ---------- How it is sewn ---------- */

const ROW = 0, SATIN = 1, UNDER = 2;
// The stitches of one kind and color: where they start and end, how long they are and which way they lie, 0 to 180 degrees.
const sewn = ({ stitches, kinds, colors }, kind, code) => {
  const out = [], { from, to } = colors.find((c) => c.thread.code === code);
  for (let n = from; n < to; n++) if (kinds[n] === kind) {
    const [x, y, p, q] = stitches.subarray(n * 4, n * 4 + 4);
    out.push({ n, x, y, p, q, long: Math.hypot(p - x, q - y), way: ((Math.atan2(q - y, p - x) * 180) / Math.PI + 180) % 180 });
  }
  return out;
};
const middle = (list) => list.toSorted((a, b) => a - b)[list.length >> 1];
const turn = (a, b) => Math.min(Math.abs(a - b), 180 - Math.abs(a - b)); // between two directions
const inBox = (s, x0, y0, x1, y1) => (s.x + s.p) / 2 > x0 && (s.x + s.p) / 2 < x1 && (s.y + s.q) / 2 > y0 && (s.y + s.q) / 2 < y1;
const plate = (inside) => finish(draw(640, 640, (x, y) => (inside(x, y) ? NAVY : x > 20 && x < 620 && y > 20 && y < 620 ? ORANGE : null)));

test("a wide shape is filled with rows of short stitches", () => {
  const rows = sewn(plate((x, y) => disc(x, y, 320, 320, 150)), ROW, "1966"), long = middle(rows.map((s) => s.long));
  // How far apart the rows are: the area over the length of thread that covers it.
  const apart = (Math.PI * 150 ** 2) / rows.reduce((sum, s) => sum + s.long, 0);
  assert.ok(long / apart > 5 && long / apart < 10, `${long.toFixed(1)} px long, ${apart.toFixed(2)} px apart`);
});

test("a narrow bar is satin from side to side", () => {
  const satin = sewn(plate((x, y) => x > 120 && x < 520 && y > 310 && y < 326), SATIN, "1966");
  assert.ok(satin.length > 150, `${satin.length} stitches`);
  const across = satin.filter((s) => turn(s.way, 90) < 15 && s.long > 14 && s.long < 21);
  assert.ok(across.length > satin.length * 0.95, `${across.length} of ${satin.length} go straight across`);
});

test("the patch has a satin edge, the shapes inside it have none", () => {
  const result = plate((x, y) => disc(x, y, 320, 320, 150));
  assert.equal(sewn(result, SATIN, "1966").length, 0);
  const edge = sewn(result, SATIN, "1965");
  assert.ok(edge.length > 1000, `${edge.length} stitches`);
  assert.equal(edge.filter((s) => inBox(s, 40, 40, 600, 600)).length, 0);
});

test("however small a shape is, it gets a stitch", () => {
  for (const [w, h] of [[2, 6], [3, 4], [6, 2], [4, 4], [12, 1.5]]) for (const at of [100, 100.5, 101.25]) {
    const shape = (x, y) => x > at && x < at + w && y > at && y < at + h, alone = finish(draw(200, 200, (x, y) => (shape(x, y) ? NAVY : null)));
    assert.ok(alone.stitches.length === 0 || near(alone, at + w / 2, at + h / 2, 6) > 0, `${w} x ${h} at ${at}`);
    assert.equal(alone.stitches.length === 0, alone.map.every((v) => v === 255), `${w} x ${h} at ${at}: a region without a stitch`);
  }
});

test("each color starts with a loose layer the other way", () => {
  const result = plate((x, y) => disc(x, y, 320, 320, 150));
  for (const { thread, from } of result.colors) {
    const under = sewn(result, UNDER, thread.code), rows = sewn(result, ROW, thread.code);
    assert.ok(under.length > 50 && under[0].n === from && under.at(-1).n < rows[0].n, `${thread.code}: ${under.length} below`);
    assert.ok(turn(middle(under.map((s) => s.way)), middle(rows.map((s) => s.way))) > 80, thread.code);
  }
});

test("at the ends of a bar no satin stitch crosses the next", () => {
  for (const wide of [14, 18, 22]) {
    const satin = sewn(plate((x, y) => x > 120 && x < 520 && y > 310 && y < 310 + wide), SATIN, "1966");
    for (let i = 1; i < satin.length; i++) {
      const [a, b] = [satin[i - 1], satin[i]];
      if (Math.hypot((a.x + a.p - b.x - b.p) / 2, (a.y + a.q - b.y - b.q) / 2) < 6) assert.ok(turn(a.way, b.way) < 20, `${wide} px: ${a.way.toFixed(0)} and ${b.way.toFixed(0)} degrees`);
    }
    const askew = satin.filter((s) => turn(s.way, 90) > 20).length;
    assert.ok(askew <= 2, `${wide} px: ${askew} of ${satin.length} lie askew`);
  }
});
