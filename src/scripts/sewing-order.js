// When each stitch of a patch is sewn: a few rows at a time, under a needle that goes on to the nearest place not yet done.
// stitches.js says which stitches there are and stays as it is; here they only change places.
// A generator, for the same reason as there.

const HIGH = 32; // px; a band of rows is as high as the ring of the needle is wide, so nothing appears far from the needle
const WANDER = 7; // px; the border between two bands goes up and down by up to this much. A band lies on the one before it, and along a straight border its first row would be lighter from end to end
const STEP = 6; // how far the needle goes on at a time along a band
const RAGGED = 9; // the stitches of a step end up to this far apart, or the steps would show as lines. Each has a place of its own: with one for a whole row, some rows would lie on top of both their neighbours and be lighter
const AHEAD = 17; // the loose layer is this far in front of the rows that cover it
const GAP = 38; // a band with a wider gap in it is two pieces
const BESIDE = 15; // satin stitches this close are one stroke, and small pieces this close are sewn without a stop
const WIDE = 24, LEAD = 12; // a loose thread under a stroke is this near to it at most, and this many stitches ahead
const NEXT = 40, LARGE = 60; // large pieces, of this many stitches, may be a band apart for that
const NEAR = 14; // stitches to each side whose middle is where the needle is
const ROW_ANGLES = (i) => ((i % 3) * 38 - 35) * (Math.PI / 180); // as in stitches.js
const ACROSS = 1, UNDER = 2; // kinds, as in stitches.js

// The band a stitch is in.
const bandOf = (across, along) => {
  const border = Math.round(across / HIGH), up = (WANDER / 2) * (Math.sin(along / 13 + border * 2.4) + Math.sin(along / 31 + border * 4.1));
  return across + up < border * HIGH ? border - 1 : border;
};

// 0 to 1, the same for the same number.
const uneven = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

/**
 * @param patch what stitch() returns
 * @returns {Generator<void, { stitches: Float32Array, kinds: Uint8Array, shades: Float32Array, runs: object[], parts: number[] }>}
 * `runs` are stretches in one thread, like `colors` of the patch but with the patch's satin edge on its own at the end.
 * `parts` are the stitches with which a new piece begins. `shades` keeps the look of each thread, whenever it is sewn.
 */
export function* inOrder({ stitches, kinds, colors, map }, w, h) {
  const order = [], runs = [], edges = [], parts = [];
  let at = [0, 0]; // where the needle is
  // Of each stitch in rows: how far along them it is and how far across, and its band; of a loose one also how far across its ends are. In flat
  // lists by the stitch's number: an object for each would be 64000 of them on a picture full of small dots, and the page stands still while the browser goes through them.
  const many = kinds.length, lie = { stitches, kinds, along: new Float64Array(many), across: new Float64Array(many), top: new Float64Array(many), bottom: new Float64Array(many), band: new Int16Array(many) }, step = new Int32Array(many);
  const add = (color, pieces) => {
    const from = order.length;
    for (const piece of pieces) { if (piece.length) parts.push(order.length); for (const n of piece) order.push(n); }
    if (order.length > from) runs.push({ ...color, from, to: order.length });
  };

  for (const [i, color] of colors.entries()) {
    const ux = Math.cos(ROW_ANGLES(i)), uy = Math.sin(ROW_ANGLES(i)), rows = [], loose = [], satin = [], edge = [];
    for (let n = color.from; n < color.to; n++) {
      if (!(n & 1023)) yield;
      const [a, b, c, d] = stitches.subarray(n * 4, n * 4 + 4);
      if (kinds[n] === ACROSS) { (bindsEdge(map, w, h, a, b, c, d) ? edge : satin).push(n); continue; }
      // Along the rows, and across them at both ends.
      const along = ((a + c) / 2 - w / 2) * ux + ((b + d) / 2 - h / 2) * uy, one = (b - h / 2) * ux - (a - w / 2) * uy, other = (d - h / 2) * ux - (c - w / 2) * uy;
      lie.along[n] = along;
      lie.across[n] = (one + other) / 2;
      lie.top[n] = Math.min(one, other);
      lie.bottom[n] = Math.max(one, other);
      lie.band[n] = bandOf(lie.across[n], along);
      (kinds[n] === UNDER ? loose : rows).push(n);
    }
    const pieces = [], { sorted, alone } = yield* route(rows, loose, at, lie);
    for (const piece of sorted) {
      yield;
      const both = [...piece.loose, ...piece.rows];
      for (const n of both) step[n] = Math.floor((lie.along[n] * piece.way - (kinds[n] === UNDER ? AHEAD : uneven(n + 7) * RAGGED)) / STEP);
      pieces.push(both.sort((p, q) => step[p] - step[q] || (kinds[q] === UNDER) - (kinds[p] === UNDER) || lie.across[p] - lie.across[q]));
      at = piece.ends[piece.way > 0 ? 1 : 0];
    }
    const outlines = yield* strokes(satin, stitches, at, alone);
    add(color, [...pieces, ...outlines]);
    if (outlines.length) at = middleOf(stitches, outlines.at(-1).at(-1));
    edges.push([color, edge]);
  }
  // Last of all, as on a machine: it covers the raw ends of everything else.
  for (const [color, edge] of edges) {
    const outlines = yield* strokes(edge, stitches, at);
    add(color, outlines);
    if (outlines.length) at = middleOf(stitches, outlines.at(-1).at(-1));
  }
  yield;

  const out = { stitches: new Float32Array(stitches.length), kinds: new Uint8Array(kinds.length), shades: new Float32Array(kinds.length), runs, parts };
  for (const [to, n] of order.entries()) {
    if (!(to & 4095)) yield;
    for (let k = 0; k < 4; k++) out.stitches[to * 4 + k] = stitches[n * 4 + k];
    out.kinds[to] = kinds[n];
    out.shades[to] = uneven(n);
  }
  return out;
}

const middleOf = (stitches, n) => [(stitches[n * 4] + stitches[n * 4 + 2]) / 2, (stitches[n * 4 + 1] + stitches[n * 4 + 3]) / 2];

// Places in squares, to find the nearest one without a look at them all: a checked picture has thousands of pieces.
// Each has a number of its own. A square's list is flat: x, y, number, and so on.
function grid() {
  const SIDE = 32, squares = new Map(), square = (v) => Math.floor(v / SIDE), key = (i, j) => i * 4096 + j;
  let left = 0, reach = 0; // how many there are, and how many squares away the last of them can be
  return {
    add([x, y], what) {
      const at = key(square(x), square(y));
      if (!squares.has(at)) squares.set(at, []);
      squares.get(at).push(x, y, what);
      reach = Math.max(reach, Math.abs(square(x)), Math.abs(square(y)));
      left++;
    },
    remove([x, y], what) {
      const list = squares.get(key(square(x), square(y)));
      let k = 0;
      while (list[k + 2] !== what) k += 3;
      list.splice(k, 3);
      left--;
    },
    nearest([x, y], within = Infinity) {
      const i = square(x), j = square(y), last = reach + Math.max(Math.abs(i), Math.abs(j));
      let best = -1, least = within ** 2;
      // Ring after ring of squares, until nothing further out can be nearer.
      for (let ring = 0; left && ring <= last && (Math.max(0, ring - 1) * SIDE) ** 2 <= least; ring++) for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b += Math.abs(a) === ring ? 1 : 2 * ring) {
        const list = squares.get(key(i + a, j + b)) ?? [];
        for (let k = 0; k < list.length; k += 3) {
          const far = (list[k] - x) ** 2 + (list[k + 1] - y) ** 2;
          if (far < least) { least = far; best = list[k + 2]; }
        }
      }
      return best;
    },
  };
}

// Things with two ends in order, the nearest next: twice its number for each, and one more if it is begun from its second end.
// `ends` has x, y of both ends of each.
function* nearestNext(ends, at) {
  const places = grid(), order = [], place = (end) => [ends[2 * end], ends[2 * end + 1]], many = ends.length / 2;
  for (let end = 0; end < many; end++) places.add(place(end), end);
  for (let n = 0; n < many; n += 2) {
    yield;
    const next = places.nearest(at), other = next ^ 1;
    places.remove(place(next), next);
    places.remove(place(other), other);
    at = place(other);
    order.push(next);
  }
  return order;
}

// Satin that lies side by side is one stroke. The nearest stroke next, from its nearer end.
// The loose threads under it go in just ahead of it.
function* strokes(list, stitches, at, loose = []) {
  const left = [], sorted = [];
  let stroke = null, last = null;
  for (const [i, n] of list.entries()) {
    if (!(i & 1023)) yield;
    const here = middleOf(stitches, n);
    if (!last || Math.hypot(here[0] - last[0], here[1] - last[1]) > BESIDE) left.push(stroke = []);
    stroke.push(n);
    last = here;
  }
  const ends = new Float64Array(left.length * 4);
  for (const [i, stroke] of left.entries()) { ends.set(middleOf(stitches, stroke[0]), i * 4); ends.set(middleOf(stitches, stroke.at(-1)), i * 4 + 2); }
  for (const next of yield* nearestNext(ends, at)) sorted.push(next & 1 ? left[next >> 1].reverse() : left[next >> 1]);
  if (!loose.length) return sorted;

  const places = grid(), whose = [], ahead = sorted.map(() => []), rest = []; // `whose`: the stroke of each place, and which stitch of it
  for (const [k, stroke] of sorted.entries()) for (const [j, n] of stroke.entries()) { if (!(j & 255)) yield; places.add(middleOf(stitches, n), whose.length / 2); whose.push(k, j); }
  for (const [i, n] of loose.entries()) {
    if (!(i & 15)) yield;
    const where = places.nearest(middleOf(stitches, n), WIDE);
    if (where < 0) rest.push(n); else ahead[whose[2 * where]].push([whose[2 * where + 1] - LEAD, n]);
  }
  const under = rest.length ? yield* strokes(rest, stitches, sorted.length ? middleOf(stitches, sorted.at(-1).at(-1)) : at) : [];
  for (const [k, stroke] of sorted.entries()) {
    yield;
    const both = [...ahead[k].map(([j, n]) => [j - 0.5, n]), ...stroke.map((n, j) => [j, n])];
    sorted[k] = both.sort((a, b) => a[0] - b[0]).map(([, n]) => n);
  }
  return [...sorted, ...under];
}

/**
 * Where the needle is for each stitch: the average place of those around it, or it would tremble.
 * Only of the same piece: averaged over two, it would be between them, and thread would appear where it is not.
 * `jumps` marks the stitches it has to travel to, with nothing sewn on the way.
 */
export function* needleWay({ stitches, kinds, parts }) {
  const many = kinds.length, places = [new Float32Array(many), new Float32Array(many)], jumps = new Uint8Array(many);
  for (let n = 0; n < many; n++) { if (!(n & 4095)) yield; [places[0][n], places[1][n]] = middleOf(stitches, n); }
  const mean = (from, to) => places.map((way) => { let sum = 0; for (let n = from; n < to; n++) sum += way[n]; return sum / (to - from); });
  const starts = [];
  for (const [i, from] of parts.entries()) {
    if (!(i & 63)) yield;
    const to = parts[i + 1] ?? many, before = parts[i - 1];
    if (i) {
      const [x, y] = mean(Math.max(before, from - NEAR), from), [p, q] = mean(from, Math.min(to, from + NEAR)), large = Math.min(from - before, to - from) > LARGE;
      if (Math.hypot(p - x, q - y) < (large ? NEXT : BESIDE)) continue; // goes on without a stop
      jumps[from] = 1;
    }
    starts.push(from);
  }
  for (const [i, from] of starts.entries()) {
    if (!(i & 7)) yield;
    const to = starts[i + 1] ?? many;
    for (const way of places) way.set(even(even(even(way.subarray(from, to), NEAR), NEAR), NEAR), from);
  }
  return { places, jumps };
}

/** Each point becomes the average of those around it. */
export function even(way, around) {
  const out = new Float32Array(way.length);
  let sum = 0, many = 0;
  for (let i = 0; i < around && i < way.length; i++) { sum += way[i]; many++; }
  for (let i = 0; i < way.length; i++) {
    if (i + around < way.length) { sum += way[i + around]; many++; }
    if (i > around) { sum -= way[i - around - 1]; many--; }
    out[i] = sum / many;
  }
  return out;
}

// Satin with nothing beyond one of its ends, and only one, binds the patch's edge.
function bindsEdge(map, w, h, a, b, c, d) {
  const outside = (x, y) => x < 0 || y < 0 || x >= w || y >= h || map[Math.floor(y) * w + Math.floor(x)] === 255;
  const long = Math.hypot(c - a, d - b) || 1, x = ((c - a) / long) * 2.5, y = ((d - b) / long) * 2.5;
  return outside(a - x, b - y) !== outside(c + x, d + y);
}

// The pieces of a color, the nearest next, each sewn from its nearer end, and the loose threads that lie `alone`, under satin.
function* route(rows, loose, at, { stitches, kinds, along, top, bottom, band: bandAt }) {
  // Band by band: a sort cannot stop halfway, and small dots cut the rows around them into many short stitches.
  const bandRows = new Map(), inLine = [];
  for (const [i, n] of rows.entries()) {
    if (!(i & 1023)) yield;
    if (!bandRows.has(bandAt[n])) bandRows.set(bandAt[n], []);
    bandRows.get(bandAt[n]).push(n);
  }
  for (const band of [...bandRows.keys()].sort((a, b) => a - b)) {
    yield;
    for (const n of bandRows.get(band).sort((p, q) => along[p] - along[q])) inLine.push(n);
  }
  const pieces = [];
  let last = -1;
  // A shape too small for rows may have only a loose layer.
  for (const [i, n] of (inLine.length ? inLine : loose.splice(0, 1)).entries()) {
    if (!(i & 1023)) yield;
    if (last < 0 || bandAt[last] !== bandAt[n] || along[n] - along[last] > GAP) pieces.push({ band: bandAt[n], rows: [], loose: [], way: 0, turn: 0 });
    pieces.at(-1).rows.push(n);
    last = n;
  }
  const middle = (part) => [0, 1].map((k) => part.reduce((sum, n) => sum + (stitches[n * 4 + k] + stitches[n * 4 + k + 2]) / 2, 0) / part.length);
  for (const piece of pieces) {
    yield;
    const { rows } = piece;
    piece.from = along[rows[0]];
    piece.to = along[rows.at(-1)];
    piece.ends = [middle(rows.filter((n) => along[n] < piece.from + 20)), middle(rows.filter((n) => along[n] > piece.to - 20))];
    if (kinds[rows[0]] === UNDER) { piece.loose = rows; piece.rows = []; }
  }

  const sorted = [];
  for (const next of yield* nearestNext(pieces.flatMap((piece) => piece.ends.flat()), at)) {
    const piece = pieces[next >> 1];
    piece.way = next & 1 ? -1 : 1;
    piece.turn = sorted.length;
    sorted.push(piece);
  }

  // A loose thread reaches over several pieces. It goes with the first of them, or it would lie on rows already sewn.
  const bands = new Map(), alone = [];
  for (const piece of pieces) bands.set(piece.band, [...(bands.get(piece.band) ?? []), piece]);
  for (const [i, n] of loose.entries()) {
    if (!(i & 127)) yield;
    let first = null, nearest = null, least = Infinity;
    for (let band = Math.floor((top[n] - 2 - WANDER) / HIGH); band <= Math.floor((bottom[n] + 2 + WANDER) / HIGH); band++) for (const piece of bands.get(band) ?? []) {
      const far = Math.max(piece.from - along[n], along[n] - piece.to, 0);
      if (far < 14 && (!first || piece.turn < first.turn)) first = piece;
      if (far < least) { least = far; nearest = piece; }
    }
    const piece = first ?? (least < GAP ? nearest : null);
    if (piece) piece.loose.push(n); else alone.push(n);
  }
  return { sorted, alone };
}
