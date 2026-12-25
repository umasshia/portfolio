// From the pixels of a picture to the stitches of a patch: colors, regions, slanted fill, satin edges.
// A generator: every `yield` is a place to stop, so stitch-it.js can let the page breathe in between.
// No page here, and nothing random: the same pixels give the same stitches.
import { lab, nearest } from "./threads.js";

const MOST_THREADS = 12;
const SAME = 14; // CIELAB distance within which two colors of a picture count as one
const SPECK = 12; // pixels; a smaller region joins the color around it
const NONE = 255;
// In pixels of the working picture.
const ROW = 1.15, LONG = 5, SATIN = 0.55, SATIN_IN = 2.8, SATIN_OUT = 0.5;

/**
 * @param {Uint8ClampedArray} px RGBA
 * @returns {Generator<void, { colors: { hex: string, thread: ReturnType<typeof nearest>, from: number, satin: number, to: number }[], stitches: Float32Array, smallest: number }>}
 * `stitches` holds x, y, x, y for each; a color's run `from` to `to`, its fill first and its edges from `satin`.
 */
export function* stitch(px, w, h) {
  const colors = yield* readColors(px, w, h);
  let map = yield* paintByNumber(px, w, h, colors);
  map = yield* calm(map, w, h);
  map = yield* dropBackground(map, px, w, h, colors);
  const smallest = yield* joinSpecks(map, w, h);

  const area = colors.map(() => 0);
  for (const v of map) if (v !== NONE) area[v]++;
  const order = colors.map((_, v) => v).filter((v) => area[v]).sort((a, b) => area[b] - area[a]);
  const all = [], sewn = [];
  for (const v of order) {
    const from = all.length / 4;
    yield* fill(all, map, w, h, v, ((sewn.length % 3) * 38 - 35) * (Math.PI / 180));
    const satin = all.length / 4;
    yield* edges(all, map, w, h, v);
    const to = all.length / 4;
    if (to > from) sewn.push({ hex: colors[v].hex, thread: colors[v].thread, from, satin, to });
  }
  yield;
  return { colors: sewn, stitches: Float32Array.from(all), smallest };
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
  const colors = [];
  for (let picked = 0; picked < MOST_THREADS && left.length; picked++) {
    yield;
    const top = left.reduce((a, b) => (b.votes > a.votes ? b : a)), rest = [];
    let votes = 0;
    for (const bin of left) if (apart(bin.lab, top.lab) < SAME) votes += bin.votes; else rest.push(bin);
    left = rest;
    if (votes < total * 0.004) break;
    const hex = `#${top.rgb.toString(16).padStart(6, "0")}`, thread = nearest(hex);
    const same = colors.find((c) => c.thread.code === thread.code);
    if (same) same.labs.push(top.lab); else colors.push({ hex, thread, labs: [top.lab] });
  }
  return colors;
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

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

// Twice, each pixel takes the color most common around it. This is the limit for small details: on a colored
// ground, what is under about 1.2% of the picture's width may be gone after it.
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

// A speck joins the color around it. One that lies alone stays: dust and small dots look the same from here.
// Changes the map in place. Returns the size of the smallest region left.
function* joinSpecks(map, w, h) {
  const n = w * h, region = new Int32Array(n), cells = new Int32Array(n);
  for (;;) {
    // Every region first: its pixels lie together in `cells`, from its start to the next one's.
    const starts = [], colors = [];
    let end = 0;
    region.fill(-1);
    for (let i = 0; i < n; i++) {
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
        for (const j of around(cells[next], w, n)) if (map[j] === v && region[j] < 0) { region[j] = id; cells[end++] = j; }
      }
    }
    starts.push(end);

    // Then the specks. A region that one joins keeps its color for this round, or a pattern made of
    // specks would swap its colors for ever. It has grown, so each round leaves at most half the specks.
    const kept = new Uint8Array(colors.length);
    let joined = false, smallest = Infinity;
    for (let id = 0; id < colors.length; id++) {
      if (!(id & 63)) yield;
      const size = starts[id + 1] - starts[id];
      if (size >= SPECK) { smallest = Math.min(smallest, size); continue; }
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

// Rows at an angle, cut into stitches that start a third of a stitch later in each row.
function* fill(out, map, w, h, v, angle) {
  const ux = Math.cos(angle), uy = Math.sin(angle), reach = Math.hypot(w, h) / 2;
  const at = (t, o) => [w / 2 + ux * t - uy * o, h / 2 + uy * t + ux * o];
  const inside = (t, o) => { const [x, y] = at(t, o); return x >= 0 && y >= 0 && x < w && y < h && map[(y | 0) * w + (x | 0)] === v; };
  const rows = [];
  for (let o = -reach; o < reach; o += ROW) {
    yield;
    const row = [];
    let start = null;
    for (let t = -reach; t <= reach + 0.5; t += 0.5) {
      const on = inside(t, o);
      if (on && start === null) start = t;
      else if (!on && start !== null) { if (t - start > 1.5) row.push({ row: rows.length, o, a: start, b: t - 0.5, done: false }); start = null; }
    }
    rows.push(row);
  }
  // There and back, on to the run it touches in the next row: one part is finished before the needle jumps.
  let last = null, back = false, sewn = 0;
  for (let first = 0; first < rows.length;) {
    if (!(++sewn & 31)) yield;
    const run = (last && rows[last.row + 1]?.find((r) => !r.done && r.a < last.b && r.b > last.a)) || rows[first].find((r) => !r.done);
    if (!run) { first++; continue; }
    run.done = true;
    last = run;
    back = !back;
    const offset = ((run.row % 3) * LONG) / 3, cuts = [run.a];
    for (let t = Math.ceil((run.a + 1.5 - offset) / LONG) * LONG + offset; t < run.b - 1.5; t += LONG) cuts.push(t);
    cuts.push(run.b);
    if (back) cuts.reverse();
    for (let i = 1; i < cuts.length; i++) out.push(...at(cuts[i - 1], run.o), ...at(cuts[i], run.o));
  }
}

// Short stitches across the outline, side by side, leaning inward.
function* edges(out, map, w, h, v) {
  const W = w + 1, next = new Map();
  const link = (a, b) => { const to = next.get(a); if (to) to.push(b); else next.set(a, [b]); };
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
  for (const start of next.keys()) while (next.get(start).length) {
    let line = [], corner = start;
    let came = 0;
    do {
      line.push([corner % W, Math.floor(corner / W)]);
      // Two ways on where two pixels touch only at a corner: the turn that stays with the same one, as the regions do.
      const ways = next.get(corner), left = came === -1 ? W : came === W ? 1 : came === 1 ? -W : -1;
      const [to] = ways.splice(Math.max(0, ways.indexOf(corner + left)), 1);
      came = to - corner;
      corner = to;
    } while (corner !== start);
    // Twice the area over the length: the radius of a disc, half the side of a square. Below zero for a hole.
    let twice = 0;
    line.forEach(([x, y], i) => { const [p, q] = line[(i + 1) % line.length]; twice += p * y - x * q; });
    if (line.length < 12 && twice < 0) continue; // a pinhole closes by itself
    // The steps of the pixels, smoothed away. A short outline gets less of it, or it would shrink to a dot.
    for (let pass = Math.min(24, line.length >> 3); pass > 0; pass--) {
      yield;
      line = line.map(([x, y], i) => { const a = line.at(i - 1), b = line[(i + 1) % line.length]; return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4]; });
    }
    const deep = twice > 0 ? Math.min(SATIN_IN, twice / line.length) : SATIN_IN; // a corner is 1 px from the next
    const near = Math.min(3, Math.floor(line.length / 5)); // how far to look along the outline for its direction
    let walked = 0, inward = false;
    for (let i = 0; i < line.length; i++) {
      if (!(i & 255)) yield;
      const a = line[i], b = line[(i + 1) % line.length], p = line.at(i - near), q = line[(i + near + 1) % line.length];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]), along = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nx = (p[1] - q[1]) / along, ny = (q[0] - p[0]) / along; // away from the region
      for (; walked < length; walked += SATIN) {
        const x = a[0] + ((b[0] - a[0]) * walked) / length, y = a[1] + ((b[1] - a[1]) * walked) / length;
        const outer = [x + nx * SATIN_OUT, y + ny * SATIN_OUT], inner = [x - nx * deep, y - ny * deep];
        inward = !inward;
        if (inward) out.push(...outer, ...inner); else out.push(...inner, ...outer);
      }
      walked -= length;
    }
  }
}
