// From the pixels of a picture to the stitches of a patch: colors, regions, rows, satin.
// A generator: every `yield` is a place to stop, so stitch-it.js can let the page breathe in between.
// No page here, and nothing random: the same pixels give the same stitches.
import { lab, nearest } from "./threads.js";

const MOST_THREADS = 12;
const SAME = 14; // CIELAB distance within which two colors of a picture count as one
const MIX = 25; // CIELAB distance; a color that covers little is a mark only when it is further than this from every mix of two others
const SPECK = 12; // pixels; a smaller region joins the color around it
const DOT = [4.2, 90]; // the area of a small dot, in pixels: 2.5 to 10 across
const OUTLINE = 1.15; // pixels; a third color around a dot that is wider than this was drawn there
const NONE = 255;
// Lengths are in pixels of the working picture, 800 on its long side. Held against photos of sewn patches.
const APART = 1.75, LONG = 13; // rows, and the stitches in them
const SATIN = 1.5, WIDEST = 24; // satin stitches, and the widest shape that is sewn in them
const EDGE = 9; // how far the patch's own edge reaches in
const THREAD = 2.2; // about how wide thread-gl.js draws a satin thread
const PULL = 0.7; // thread reaches a little over its shape, or cloth would show between two colors
const ROW = 0, ACROSS = 1, UNDER = 2; // the kinds of stitches: in a row, satin, and the loose layer below both. thread-gl.js tells them apart by these numbers

/**
 * @param {Uint8ClampedArray} px RGBA
 * @returns {Generator<void, { colors: { hex: string, thread: ReturnType<typeof nearest>, from: number, to: number }[], stitches: Float32Array, kinds: Uint8Array, map: Uint8Array, smallest: number }>}
 * `stitches` holds x, y, x, y for each, `kinds` what it is; a color's run `from` to `to`. `map` has 255 where nothing is sewn.
 */
export function* stitch(px, w, h) {
  const colors = yield* readColors(px, w, h);
  let map = yield* paintByNumber(px, w, h, colors);
  const room = [new Int32Array(w * h), new Int32Array(w * h)]; // for regionsOf, which runs several times on a picture
  const dots = yield* liftDots(map, px, w, h, colors, room);
  map = yield* calm(map, w, h);
  for (const { v, pixels, size } of dots.values()) for (let k = 0; k < size; k++) map[pixels[k]] = v;
  map = yield* dropBackground(map, px, w, h, colors);
  const smallest = yield* joinSpecks(map, w, h, dots, room);

  const area = colors.map(() => 0);
  for (let i = 0; i < map.length; i++) if (map[i] !== NONE) area[map[i]]++; // by index: with `for...of` it took twice as long, and there is no stop in it
  const order = colors.map((_, v) => v).filter((v) => area[v]).sort((a, b) => area[b] - area[a]);
  const all = { stitches: numbers(Float32Array), kinds: numbers(Uint8Array) }, sewn = [];
  for (const v of order) {
    const from = all.kinds.length;
    yield* sewColor(all, map, w, h, v, dots, ((sewn.length % 3) * 38 - 35) * (Math.PI / 180));
    sewn.push({ hex: colors[v].hex, thread: colors[v].thread, from, to: all.kinds.length });
  }
  yield;
  return { colors: sewn, stitches: all.stitches.all.slice(0, all.stitches.length), kinds: all.kinds.all.slice(0, all.kinds.length), map, smallest };
}

// A list of numbers that grows. When the browser collects garbage it goes through what is in use and copies some of it, and no `yield` divides that.
// A typed array keeps its numbers outside of that. With an object for each step or stitch the page stood still for 0.1 to 0.2 s on a machine
// 4 times slower, and with ordinary lists still for up to 0.14 s.
function numbers(Type) {
  const list = { all: new Type(1024), length: 0, push(...more) {
    if (list.length + more.length > list.all.length) { const old = list.all; list.all = new Type(old.length * 2); list.all.set(old); }
    for (const n of more) list.all[list.length++] = n;
  } };
  return list;
}

/* ---------- Colors ---------- */

// The most common color, then the most common of what does not look like it, and so on.
function* readColors(px, w, h) {
  // A pixel votes when it looks like its neighbours, so soft edges do not. If none does, all of them vote.
  let bins = new Map();
  for (const strict of [true, false]) {
    for (let y = 0; y < h; y++) {
      yield;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4;
        if (px[k + 3] < 128) continue;
        const a = (x + 1 < w ? i + 1 : x ? i - 1 : i) * 4, b = (y + 1 < h ? i + w : y ? i - w : i) * 4;
        let step = 0;
        for (let c = 0; c < 3; c++) step += Math.abs(px[k + c] - px[a + c]) + Math.abs(px[k + c] - px[b + c]);
        const votes = !strict ? 1 : step < 24 ? 4 : step < 60 ? 1 : 0;
        if (!votes) continue;
        const key = ((px[k] >> 3) << 10) | ((px[k + 1] >> 3) << 5) | (px[k + 2] >> 3), rgb = (px[k] << 16) | (px[k + 1] << 8) | px[k + 2];
        let bin = bins.get(key);
        if (!bin) bins.set(key, bin = { votes: 0, exact: new Map() });
        bin.votes += votes;
        bin.exact.set(rgb, (bin.exact.get(rgb) ?? 0) + votes);
      }
    }
    if (bins.size) break;
  }

  let left = [], total = 0, seen = 0;
  for (const { votes, exact } of bins.values()) {
    if (!(++seen & 255)) yield;
    let rgb = 0, most = 0;
    for (const [value, count] of exact) if (count > most) { rgb = value; most = count; }
    left.push({ votes, rgb, lab: lab(rgb >> 16, (rgb >> 8) & 255, rgb & 255) });
    total += votes;
  }
  const colors = [], picked = [];
  let little = false; // from here on, colors that cover less than 0.4%
  while (picked.length < MOST_THREADS && left.length) {
    yield;
    const top = left.reduce((a, b) => (b.votes > a.votes ? b : a)), rest = [];
    let votes = 0;
    for (const bin of left) if (apart(bin.lab, top.lab) < SAME) votes += bin.votes; else rest.push(bin);
    left = rest;
    little ||= votes < total * 0.004;
    if (little && top.votes < SPECK) break;
    // It may be a small mark all the same, if it has a speck of even pixels, with 4 votes each. Noise and soft edges are mixes of the colors around them.
    if (little && (votes < SPECK * 4 || isMix(top.lab, picked))) continue;
    picked.push(top.lab);
    const hex = `#${top.rgb.toString(16).padStart(6, "0")}`, thread = nearest(hex);
    const same = colors.find((c) => c.thread.code === thread.code);
    if (same) same.labs.push(top.lab); else colors.push({ hex, thread, labs: [top.lab] });
  }
  return colors;
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Whether a color is close to one of the others, or to a mix of two: to the line between them.
const isMix = (color, others) => others.some((a, i) => others.slice(i).some((b) => {
  const way = b.map((v, k) => v - a[k]), long = way.reduce((sum, v) => sum + v * v, 0);
  const t = long && Math.min(1, Math.max(0, way.reduce((sum, v, k) => sum + v * (color[k] - a[k]), 0) / long));
  return apart(color, a.map((v, k) => v + way[k] * t)) < MIX;
}));

/* ---------- Regions ---------- */

// Each pixel gets the number of its color.
function* paintByNumber(px, w, h, colors) {
  const map = new Uint8Array(w * h).fill(NONE), known = new Map();
  for (let y = 0; y < h; y++) {
    yield;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, k = i * 4;
      if (px[k + 3] < 128) continue;
      const key = ((px[k] >> 2) << 12) | ((px[k + 1] >> 2) << 6) | (px[k + 2] >> 2);
      let v = known.get(key);
      if (v === undefined) {
        const here = lab(px[k], px[k + 1], px[k + 2]);
        let least = Infinity;
        colors.forEach((c, n) => { for (const one of c.labs) { const d = apart(one, here); if (d < least) { least = d; v = n; } } });
        known.set(key, v);
      }
      map[i] = v;
    }
  }
  return map;
}

// Every region of one color: its pixels lie together in `cells`, from its start to the next one's.
function* regionsOf(map, w, h, [region, cells]) {
  const starts = [], colors = [];
  let end = 0;
  region.fill(-1);
  for (let i = 0; i < map.length; i++) {
    if (!(i & 2047)) yield;
    if (region[i] >= 0 || map[i] === NONE) continue;
    const id = starts.length, v = map[i];
    let next = end;
    starts.push(end);
    colors.push(v);
    region[i] = id;
    cells[end++] = i;
    for (; next < end; next++) {
      if (!(next & 2047)) yield;
      for (const j of around(cells[next], w, map.length)) if (map[j] === v && region[j] < 0) { region[j] = id; cells[end++] = j; }
    }
  }
  starts.push(end);
  return { starts, colors };
}

// A copy of the map in which soft edges have no color of their own. Half cream and half navy looks most like gray, if the
// picture has a gray thread. So a pixel whose own thread lies between two beside it gets the nearer of those.
// Twice: in a JPEG such an edge can be two pixels wide.
function* plainEdges(map, px, w, h, colors, rgb) {
  const near = [];
  for (let pass = 0; pass < 2; pass++) {
    const next = map.slice();
    for (let y = 0; y < h; y++) {
      yield;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, v = map[i];
        if (v === NONE) continue;
        near.length = 0;
        for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) {
          const o = map[b * w + a];
          if (o !== v && o !== NONE && !near.includes(o)) near.push(o);
        }
        if (near.length < 2) continue;
        // The two that are furthest apart: a second gray may lie beside it too.
        let pair = null, most = 0;
        for (const one of near) for (const two of near) {
          const long = apart(rgb[one], rgb[two]);
          if (long > most && long > Math.max(apart(rgb[v], rgb[one]), apart(rgb[v], rgb[two]))) { pair = [one, two]; most = long; }
        }
        if (!pair) continue;
        const here = lab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), [a, b] = pair.map((n) => Math.min(...colors[n].labs.map((c) => apart(c, here))));
        next[i] = a <= b ? pair[0] : pair[1];
      }
    }
    map = next;
  }
  return map;
}

// Small round dots, taken off the map before it is evened out, and put back after that. Those steps count pixels, and equal
// dots cover more or fewer of them from place to place, so some would go and others stay. The soft edge of a dot tells its
// true area and middle, wherever it lies. A dot has one other color all around it, clearly unlike its own.
// Looked for with plain edges first, then on the map itself: a dot with a line drawn around it lies on that line.
// Changes the map in place. Returns the dots by their first pixel.
function* liftDots(map, px, w, h, colors, room) {
  const rgb = colors.map(({ hex }) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16))), dots = new Map(), lifted = new Uint8Array(w * h);
  for (const on of [yield* plainEdges(map, px, w, h, colors, rgb), map]) {
    const found = yield* findDots(on, map, px, w, colors, rgb, room, yield* regionsOf(on, w, h, room));
    for (const [n, dot] of found.entries()) {
      if (!(n & 31)) yield;
      // A line whose dot is off the map looks like a dot itself, and would cover it.
      if (on === map && dot.pixels.some((i, k) => k < dot.size && lifted[i])) continue;
      for (const i of dot.pixels) { map[i] = dot.ground; lifted[i] = 1; } // its soft edge too, or that stays behind as a ring
      dots.set(dot.pixels[0], dot);
    }
  }
  return dots;
}

function* findDots(on, map, px, w, colors, rgb, [region, cells], { starts, colors: of }) {
  const found = [], ring = [];
  for (let id = 0; id < of.length; id++) {
    if (!(id & 31)) yield;
    const from = starts[id], to = starts[id + 1], v = of[id];
    if (to - from > DOT[1] * 1.3) continue;
    // Most regions end here, and a fine pattern has 40000 of them: nothing is made for those.
    let ground = -1, mixed = false;
    ring.length = 0;
    for (let q = from; q < to && !mixed; q++) {
      const i = cells[q], x = i % w;
      for (let row = i - w; row <= i + w; row += w) for (let j = Math.max(row - x, row - 1); j <= Math.min(row - x + w - 1, row + 1); j++) {
        if (on[j] === undefined || region[j] === id) continue;
        if (ground < 0) ground = on[j];
        if (on[j] === ground) ring.push(j); else mixed = true;
      }
    }
    if (mixed || ground < 0 || (ground !== NONE && apart(colors[v].labs[0], colors[ground].labs[0]) < MIX)) continue;
    // How much of a pixel is dot: 0 is the ground, 1 the dot.
    const way = ground === NONE ? null : rgb[v].map((c, k) => c - rgb[ground][k]), long = way?.reduce((sum, c) => sum + c * c, 0);
    const share = (i) => (way ? Math.min(1, Math.max(0, way.reduce((sum, c, k) => sum + c * (px[i * 4 + k] - rgb[ground][k]), 0) / long)) : px[i * 4 + 3] / 255);
    const own = cells.slice(from, to), rim = new Set(ring), all = [...own, ...rim];
    let area = 0, x = 0, y = 0, square = 0;
    for (const i of all) { const part = share(i), a = i % w, b = (i - a) / w; area += part; x += part * a; y += part * b; square += part * (a * a + b * b); }
    x /= area;
    y /= area;
    // How far its parts lie from the middle: 0.16 of the area for a disc, 0.17 for a square, 0.21 for a bar of 1 to 2. A little more for the soft edge.
    // And most of it lies in its own pixels: a speck of noise borrows its area from around it.
    if (area < DOT[0] || area > DOT[1] || own.length < area / 2 || square / area - x * x - y * y > 0.18 * area + 0.6) continue;
    // A soft edge looks like a third color for up to about 1 px. A wider one is a line drawn around the dot. The picture's edge can cut a part of it off.
    const wide = 2 * Math.sqrt(area / Math.PI), inside = Math.min(1, rim.size / (Math.PI * (wide + 1)));
    if (all.filter((i) => map[i] !== v && map[i] !== ground).length > OUTLINE * Math.PI * wide * inside) continue;
    found.push({ v, ground, pixels: all, size: own.length, x: x + 0.5, y: y + 0.5, wide }); // of its pixels, `size` are its own, and then comes its soft edge
  }
  yield;
  return found;
}

// Twice, each pixel takes the color most common around it. This is the limit for small details: on a colored
// ground, lines under about 0.2% of the picture's width may be gone after it. Dots are not on the map then, see liftDots.
function* calm(map, w, h) {
  const votes = new Uint8Array(256);
  for (let pass = 0; pass < 2; pass++) {
    const next = map.slice();
    for (let y = 1; y < h - 1; y++) {
      yield;
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (map[i] === NONE) continue;
        let best = map[i], most = 0;
        for (let row = i - w; row <= i + w; row += w) for (let j = row - 1; j <= row + 1; j++) { const v = map[j]; if (v !== NONE && ++votes[v] > most) { most = votes[v]; best = v; } }
        for (let row = i - w; row <= i + w; row += w) for (let j = row - 1; j <= row + 1; j++) votes[map[j]] = 0;
        next[i] = best;
      }
    }
    map = next;
  }
  return map;
}

function around(i, w, n) {
  const x = i % w, out = [];
  if (x) out.push(i - 1);
  if (x < w - 1) out.push(i + 1);
  if (i >= w) out.push(i - w);
  if (i + w < n) out.push(i + w);
  return out;
}

// One even color along most of the picture's edge is what the artwork lies on. What touches the edge goes;
// the same color inside the artwork stays, and so does a picture that would have nothing left.
function* dropBackground(map, px, w, h, colors) {
  const rim = [], count = new Map();
  for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
  for (const i of rim) count.set(map[i], (count.get(map[i]) ?? 0) + 1);
  const [back, cells] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a));
  if (back === NONE || cells < rim.length * 0.75) return map;
  const even = rim.filter((i) => map[i] === back && apart(lab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), colors[back].labs[0]) < 6).length;
  if (even < cells * 0.9) return map;
  const next = map.slice(), stack = rim.filter((i) => map[i] === back);
  for (const i of stack) next[i] = NONE;
  for (let n = 0; stack.length; n++) {
    if (!(n & 2047)) yield;
    for (const j of around(stack.pop(), w, map.length)) if (next[j] === back) { next[j] = NONE; stack.push(j); }
  }
  return next.some((v) => v !== NONE) ? next : map;
}

// A speck joins the color around it. One that lies alone stays, and so does a dot.
// Changes the map in place. Returns the size of the smallest region left.
function* joinSpecks(map, w, h, dots, room) {
  const n = w * h, [region, cells] = room;
  for (;;) {
    const { starts, colors } = yield* regionsOf(map, w, h, room);
    // The specks. A region that one joins keeps its color for this round, or a pattern made of
    // specks would swap its colors for ever. It has grown, so each round leaves at most half the specks.
    const kept = new Uint8Array(colors.length);
    let joined = false, smallest = Infinity;
    for (let id = 0; id < colors.length; id++) {
      if (!(id & 63)) yield;
      const size = starts[id + 1] - starts[id];
      if (size >= SPECK || dots.has(cells[starts[id]])) { smallest = Math.min(smallest, size); continue; }
      if (kept[id]) continue;
      // The colors that touch it, and along how many pixels.
      const touching = new Map();
      for (let q = starts[id]; q < starts[id + 1]; q++) for (const j of around(cells[q], w, n)) if (region[j] !== id && region[j] >= 0) {
        const v = colors[region[j]];
        touching.set(v, (touching.get(v) ?? 0) + 1);
      }
      if (!touching.size) { smallest = Math.min(smallest, size); continue; }
      if (touching.has(colors[id])) continue; // a neighbour has just taken this color: it has grown already
      const [to] = [...touching].reduce((a, b) => (b[1] > a[1] ? b : a));
      for (let q = starts[id]; q < starts[id + 1]; q++) {
        for (const j of around(cells[q], w, n)) if (region[j] >= 0 && region[j] !== id && colors[region[j]] === to) kept[region[j]] = 1;
        map[cells[q]] = to;
      }
      colors[id] = to;
      joined = true;
    }
    if (!joined) return smallest;
  }
}

/* ---------- Stitches ---------- */

// -0.5 to 0.5, the same for the same numbers. No two stitches of a real patch are alike.
const uneven = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) - 0.5; };

// A narrow shape is satin, straight across it. A wide one is rows, and its ends stay raw: only where the patch
// itself ends does a satin edge bind them.
function* sewColor(all, map, w, h, v, dots, angle) {
  const { region, shapes } = yield* shapesOf(map, w, h, v), steps = numbers(Float64Array); // `steps`: along the outlines of all shapes, see walk
  for (const [i, line] of (yield* outlines(map, w, h, v)).entries()) {
    if (!(i & 255)) yield;
    const shape = shapes[region[line.pixel]];
    shape.length += line.points.length / 2;
    shape.lines.push(line.points);
  }
  for (const [i, shape] of shapes.entries()) {
    if (!(i & 255)) yield;
    shape.dot = dots.get(shape.first);
    if (shape.dot?.size === shape.size) { shape.way = "dot"; shape.sewn = true; shape.lines.length = 0; continue; }
    shape.width = (2 * shape.size) / shape.length;
    let points = 0, fits = 0, square = 0;
    for (const [k, line] of shape.lines.entries()) {
      const from = steps.length;
      yield* walk(steps, yield* smooth(line, Math.min(24, shape.width, line.length / 16)), Math.max(3, Math.min(10, Math.round(shape.width / 4))));
      shape.lines[k] = [from, steps.length];
      for (let i = from, { all } = steps; i < steps.length; i += FIELDS) {
        if (!(points++ & 63)) yield;
        const x = all[i], y = all[i + 1], nx = all[i + 2], ny = all[i + 3], across = all[i + 4] = reach(map, w, h, v, x, y, nx, ny);
        const isSquare = all[i + 5] = squareTo(map, w, h, v, x - nx * across, y - ny * across, nx, ny) ? 1 : 0;
        if (across <= WIDEST) { fits++; square += isSquare; }
      }
    }
    const round = (4 * Math.PI * shape.size) / shape.length ** 2; // by its pixels a disc has 0.62 and a square 0.79
    shape.way = fits < points * 0.85 || (square < points * 0.6 && shape.width > 16) ? "rows" : round > 0.45 ? "satin rows" : "across";
  }

  const under = new Int32Array(w * h), columns = numbers(Float64Array), lies = numbers(Float64Array); // the satin stitch over a pixel; from where to where each one goes, and how it lies
  lies.push(0, 0);
  for (const shape of shapes) if (shape.way === "across") yield* column(columns, lies, under, shape, steps.all, map, w, v);

  // Where each kind of row goes, and the box it all lies in.
  const todo = new Uint8Array(w * h), box = { left: w, top: h, right: 0, bottom: 0 };
  for (let i = 0; i < todo.length; i++) {
    if (!(i & 8191)) yield;
    if (map[i] !== v) continue;
    const { way } = shapes[region[i]], x = i % w, y = (i - x) / w;
    if (way === "dot") continue;
    todo[i] = 1 << UNDER | (way === "rows" || (way === "across" && !under[i]) ? 1 << ROW : way === "satin rows" ? 1 << ACROSS : 0);
    if (x < box.left) box.left = x;
    if (x > box.right) box.right = x;
    if (y < box.top) box.top = y;
    if (y > box.bottom) box.bottom = y;
  }
  const add = (kind, a, b, c, d) => { all.stitches.push(a, b, c, d); all.kinds.push(kind); };
  // First a loose layer the other way, as a machine does. It holds the cloth, and is the depth seen between the stitches.
  yield* rows(add, todo, w, h, box, { angle: angle + Math.PI / 2, apart: 2.6, long: 26, kind: UNDER, shortest: 5 });
  const touched = (i) => { shapes[region[i]].sewn = true; };
  yield* rows(add, todo, w, h, box, { angle, apart: APART, long: LONG, kind: ROW, shortest: 1.3, touched });
  if (shapes.some((shape) => shape.way === "satin rows")) yield* rows(add, todo, w, h, box, { angle, apart: SATIN, long: Infinity, kind: ACROSS, shortest: 2, touched });
  for (const shape of shapes) if (!shape.sewn && shape.way !== "across") single(add, shape, map, w);
  for (const shape of shapes) if (shape.way === "dot") { yield; sewDot(add, shape.dot, angle); }

  // Satin goes there and back, and no two of its ends lie in line.
  let n = 0;
  const satin = (a, b, c, d) => {
    const long = Math.hypot(c - a, d - b) || 1, ux = (c - a) / long, uy = (d - b) / long, start = uneven(++n, 1) * 1.7, end = uneven(n, 2) * 1.7, side = uneven(n, 3) * 0.9;
    const from = [a - ux * start - uy * side, b - uy * start + ux * side], to = [c + ux * end + uy * side, d + uy * end - ux * side];
    add(ACROSS, ...(n % 2 ? [...from, ...to] : [...to, ...from]));
  };
  for (let i = 0; i < columns.length; i += 4) { if (!(i & 255)) yield; satin(...columns.all.subarray(i, i + 4)); }
  for (const shape of shapes) if (shape.way === "rows") for (const [from, to] of shape.lines) for (let i = from, { all } = steps; i < to; i += FIELDS) {
    yield;
    const x = all[i], y = all[i + 1], nx = all[i + 2], ny = all[i + 3], a = Math.floor(x + nx * 2), b = Math.floor(y + ny * 2);
    if (a >= 0 && b >= 0 && a < w && b < h && map[b * w + a] !== NONE) continue;
    const deep = Math.min(EDGE, all[i + 4]);
    satin(x + nx * PULL, y + ny * PULL, x - nx * deep, y - ny * deep);
  }
}

// The shapes of a color, and which of them each pixel belongs to.
function* shapesOf(map, w, h, v) {
  const region = new Int32Array(w * h).fill(-1), shapes = [];
  let seen = 0;
  for (let i = 0; i < region.length; i++) {
    if (!(i & 4095)) yield;
    if (map[i] !== v || region[i] >= 0) continue;
    const shape = { first: i, size: 0, length: 0, lines: [], way: "", sewn: false }, stack = [i];
    region[i] = shapes.length;
    while (stack.length) {
      const at = stack.pop();
      shape.size++;
      if (!(++seen & 2047)) yield;
      for (const j of around(at, w, region.length)) if (map[j] === v && region[j] < 0) { region[j] = shapes.length; stack.push(j); }
    }
    shapes.push(shape);
  }
  return { region, shapes };
}

// Satin along a shape's outlines, the longest first. A place that is covered from the other side is left out.
function* column(columns, lies, under, shape, steps, map, w, v) {
  const ends = shape.width > 24 ? 0 : shape.width * 2; // the ends of narrow strokes come second, once their sides are sewn
  for (const square of [1, 0]) for (const [from, to] of shape.lines.toSorted((a, b) => b[1] - b[0] - a[1] + a[0])) {
    const before = lies.length / 2;
    for (let i = from; i < to; i += FIELDS) {
      const across = steps[i + 4];
      if (steps[i + 5] !== square || across > (square ? WIDEST : ends)) continue;
      yield;
      const x = steps[i], y = steps[i + 1], nx = steps[i + 2], ny = steps[i + 3], now = lies.length / 2;
      const cells = [];
      let covered = 0, crossed = false;
      for (let t = 0.5; t < across; t += 0.7) {
        const cell = Math.floor(y - ny * t) * w + Math.floor(x - nx * t), one = under[cell];
        cells.push(cell);
        if (!one || (one >= before && now - one <= 12)) continue; // those just sewn beside it do not count
        covered++;
        if (Math.abs(lies.all[2 * one] * nx + lies.all[2 * one + 1] * ny) < 0.95) crossed = true;
      }
      if (covered > cells.length * (square ? 0.6 : 0.45) || (!square && crossed)) continue;
      for (const cell of cells) for (const j of [cell, cell + 1, cell - 1, cell + w, cell - w]) if (map[j] === v) under[j] = now;
      lies.push(nx, ny);
      const half = Math.max(across, 3.2) / 2 + PULL, near = across / 2 - half, far = across / 2 + half;
      columns.push(x - nx * near, y - ny * near, x - nx * far, y - ny * far);
      shape.sewn = true;
    }
  }
}

// How far it is across the shape from a point of its outline.
function reach(map, w, h, v, px, py, nx, ny) {
  let t = 1.5;
  for (; t <= WIDEST + 1; t += 0.7) {
    const x = px - nx * t, y = py - ny * t;
    if (x < 0 || y < 0 || x >= w || y >= h || map[Math.floor(y) * w + Math.floor(x)] !== v) break;
  }
  return t;
}

// Whether the other side lies square to the stitch, within 14 degrees. At a corner it does not.
function squareTo(map, w, h, v, px, py, nx, ny) {
  const x = Math.round(px), y = Math.round(py);
  let gx = 0, gy = 0;
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const a = x + i, b = y + j;
    if (a < 0 || b < 0 || a >= w || b >= h || map[b * w + a] !== v) { gx += i; gy += j; }
  }
  return -(gx * nx + gy * ny) > 0.97 * Math.hypot(gx, gy);
}

// Rows at an angle, cut into stitches that start two fifths of a stitch later in each row, and never quite there:
// a strict pattern reads as bricks.
function* rows(add, todo, w, h, box, { angle, apart, long, kind, shortest, touched }) {
  const ux = Math.cos(angle), uy = Math.sin(angle), half = Math.hypot(w, h) / 2;
  const at = (t, o) => [w / 2 + ux * t - uy * o, h / 2 + uy * t + ux * o];
  const runs = numbers(Float64Array), starts = [0], places = [], STEP = 0.7, bit = 1 << kind; // where each run begins and ends, in one flat list; each row's first run, and how far across it lies
  // Only as far as the color reaches, along the rows and across them.
  const corners = [[box.left, box.top], [box.right + 1, box.top], [box.left, box.bottom + 1], [box.right + 1, box.bottom + 1]].map(([x, y]) => [x - w / 2, y - h / 2]);
  const along = corners.map(([x, y]) => x * ux + y * uy), across = corners.map(([x, y]) => y * ux - x * uy);
  const left = Math.floor((Math.min(...along) + half) / STEP) - 1, right = Math.ceil((Math.max(...along) + half) / STEP) + 1, top = Math.min(...across) - apart, bottom = Math.max(...across) + apart;
  for (let o = -half; o < half; o += apart) {
    const row = places.length;
    let start = null, cell = -1, begun = -1;
    if (o > top && o < bottom) {
      yield;
      for (let k = left; k <= right; k++) {
        const t = k * STEP - half, x = Math.floor(w / 2 + ux * t - uy * o), y = Math.floor(h / 2 + uy * t + ux * o);
        cell = x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
        const inside = cell >= 0 && (todo[cell] & bit) !== 0;
        if (inside && start === null) { start = t; begun = cell; }
        else if (!inside && start !== null) {
          if (t - start > shortest) {
            const [a, b] = kind === UNDER ? [start + 1, t - 1.7] : [start - PULL + uneven(row, start) * 2, t - STEP + PULL + uneven(row, t) * 2];
            runs.push(a, b);
            touched?.(begun);
          }
          start = null;
        }
      }
    }
    places.push(o);
    starts.push(runs.length / 2);
  }
  // There and back, on to the run it touches in the next row: one part is finished before the machine moves on.
  const done = new Uint8Array(runs.length / 2);
  const next = (row, above, below) => { for (let r = starts[row]; r < starts[row + 1]; r++) if (!done[r] && runs.all[2 * r] < below && runs.all[2 * r + 1] > above) return r; return -1; };
  let row = -1, a = 0, b = 0, back = false, sewn = 0;
  for (let first = 0; first < places.length;) {
    if (!(++sewn & 31)) yield;
    let run = row < 0 ? -1 : next(++row, a, b);
    if (run < 0) run = next(row = first, -Infinity, Infinity);
    if (run < 0) { first++; row = -1; continue; }
    done[run] = 1;
    a = runs.all[2 * run];
    b = runs.all[2 * run + 1];
    back = !back;
    const cuts = [a], o = places[row];
    if (long < Infinity) {
      const offset = (((row * 2) % 5) * long) / 5;
      for (let k = Math.ceil((a - offset) / long); ; k++) {
        const t = k * long + offset + uneven(row, k) * long * 0.3;
        if (t > b - 4) break;
        if (t > a + 4) cuts.push(t);
      }
    }
    cuts.push(b);
    if (back) cuts.reverse();
    for (let i = 1; i < cuts.length; i++) {
      const n = i + row * 37, sway = kind === ACROSS ? 0.3 : 0.8;
      add(kind, ...at(cuts[i - 1], o + uneven(n, 4) * sway), ...at(cuts[i], o + uneven(n, 5) * sway));
    }
  }
}

// A dot has satin of its own, around its middle. The rows of a whole color would cross equal dots once here and three times there.
function sewDot(add, { x, y, wide }, angle) {
  const ux = Math.cos(angle), uy = Math.sin(angle), room = wide + 1 - THREAD; // from the first thread to the last
  const many = Math.max(2, Math.round(room / SATIN) + 1);
  for (let k = 0; k < many; k++) {
    const o = (k / (many - 1) - 0.5) * room, half = Math.max(0.9, Math.sqrt(((wide + 1) / 2) ** 2 - o * o) - 0.5), way = k % 2 ? -half : half, shift = uneven(x + k, y) * 0.4;
    add(ACROSS, x - uy * o + ux * (shift - way), y + ux * o + uy * (shift - way), x - uy * o + ux * (shift + way), y + ux * o + uy * (shift + way));
  }
}

// A shape that every row has missed gets one stitch, through its first pixels.
function single(add, { first, size }, map, w) {
  const v = map[first], x = (first % w) + 0.5, y = Math.floor(first / w) + 0.5;
  let right = 0, down = 0;
  while ((first + right + 1) % w && map[first + right + 1] === v && right < size) right++;
  while (map[first + (down + 1) * w] === v && down < size) down++;
  const [dx, dy] = right >= down ? [Math.max(right, 2), 0] : [0, Math.max(down, 2)];
  add(ROW, x, y, x + dx, y + dy);
}

// The outlines of a color, each with a pixel of the shape it belongs to. Points are x, y, x, y in one flat list:
// an outline can have 100000 of them, and as many small arrays would hold up the page when they are cleared away.
function* outlines(map, w, h, v) {
  const W = w + 1, ways = new Int32Array(2 * W * (h + 1)).fill(-1), starts = [], found = []; // `ways`: where it goes on from a corner, two at most
  const link = (a, b) => { if (ways[2 * a] < 0) { ways[2 * a] = b; starts.push(a); } else ways[2 * a + 1] = b; };
  const is = (x, y) => x >= 0 && y >= 0 && x < w && y < h && map[y * w + x] === v;
  for (let y = 0; y < h; y++) {
    yield;
    for (let x = 0; x < w; x++) {
      if (!is(x, y)) continue;
      const c = y * W + x; // the pixel's top left corner
      if (!is(x, y - 1)) link(c + 1, c);
      if (!is(x - 1, y)) link(c, c + W);
      if (!is(x, y + 1)) link(c + W, c + W + 1);
      if (!is(x + 1, y)) link(c + W + 1, c + 1);
    }
  }
  let seen = 0;
  for (const start of starts) while (ways[2 * start] >= 0) {
    const points = [];
    let corner = start, came = 0, pixel = -1, twice = 0; // twice the area: below zero for a hole
    do {
      if (!(++seen & 1023)) yield;
      const x = corner % W, y = Math.floor(corner / W);
      points.push(x, y);
      // Two ways on where two pixels touch only at a corner: the turn that stays with the same one, as the regions do.
      const at = 2 * corner, left = came === -1 ? W : came === W ? 1 : came === 1 ? -W : -1, second = ways[at + 1] === corner + left, to = ways[second ? at + 1 : at];
      if (!second) ways[at] = ways[at + 1];
      ways[at + 1] = -1;
      came = to - corner;
      // The shape lies to the left of the way, seen with y going up.
      if (pixel < 0) pixel = came === -1 ? y * w + x - 1 : came === W ? y * w + x : came === 1 ? (y - 1) * w + x : (y - 1) * w + x - 1;
      twice += (to % W) * y - x * Math.floor(to / W);
      corner = to;
    } while (corner !== start);
    // A pinhole closes by itself.
    if (points.length >= 28 || twice > 0) found.push({ points, pixel });
  }
  return found;
}

// The steps of the pixels, smoothed away; less of it on a narrow shape, or its corners would go too.
function* smooth(points, passes) {
  let from = Float64Array.from(points), to = new Float64Array(points.length);
  for (let pass = 1; pass <= passes; pass++) {
    yield;
    for (let i = 0, n = from.length; i < n; i++) to[i] = (from[i < 2 ? i - 2 + n : i - 2] + 2 * from[i] + from[i + 2 < n ? i + 2 : i + 2 - n]) / 4;
    [from, to] = [to, from];
  }
  return from;
}

// Adds points along an outline to `steps`, one satin stitch apart. Each is FIELDS numbers: its place, the direction out of the shape, how far it is
// across from there, and whether the other side lies square to it. The last two are for sewColor to fill in.
// `far` is how far to look along the outline for the direction.
const FIELDS = 6;
function* walk(steps, line, far) {
  const many = line.length / 2, near = Math.min(far, Math.floor(many / 8)), x = (i) => line[2 * ((i + many) % many)], y = (i) => line[2 * ((i + many) % many) + 1];
  let total = 0;
  for (let i = 0; i < many; i++) { if (!(i & 1023)) yield; total += Math.hypot(x(i + 1) - x(i), y(i + 1) - y(i)); }
  const step = total / Math.max(3, Math.round(total / SATIN)); // a whole number of them, so the end meets the start
  let walked = step / 2;
  for (let i = 0; i < many; i++) {
    if (!(i & 255)) yield;
    const dx = x(i + 1) - x(i), dy = y(i + 1) - y(i), length = Math.hypot(dx, dy), p = i - near, q = i + near + 1, along = Math.hypot(x(q) - x(p), y(q) - y(p)) || 1;
    const nx = (y(p) - y(q)) / along, ny = (x(q) - x(p)) / along;
    for (; walked < length; walked += step) steps.push(x(i) + (dx * walked) / length, y(i) + (dy * walked) / length, nx, ny, 0, 0);
    walked -= length;
  }
}
