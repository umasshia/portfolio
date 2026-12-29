// "Try it" (components/StitchIt.astro): a picture becomes a patch, sewn one thread at a time.
// The picture stays in this tab: it is read, turned into stitches and forgotten. Nothing is sent or stored.
import { needle } from "./needle.js";
import { even, inOrder, needleWay } from "./sewing-order.js";
import { stitch } from "./stitches.js";
import { loom, pack, ROOM } from "./thread-gl.js";

const root = document.querySelector(".stitch");
if (root) {
  const LARGEST = 25e6; // bytes; the messages in src/i18n/ name it
  const SIDE = 800; // px, the long side of the picture the stitches are worked out from
  const SHORTEST = 36000, LONGEST = 45000, BUSIEST = 60000; // ms for a patch, thread changes included; the last for one of many small pieces
  const CHANGE = 700; // ms for one thread change
  const STALL = 100; // ms that a stall or a hidden tab costs at most: it does not race to catch up
  const SLICE = 8; // ms of work before the page gets a turn
  const HALF = 0.5; // of the patch on screen, and the badge starts

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const say = root.dataset; // the page's language, from src/i18n/
  const area = root.querySelector(".stitch-patch");
  const sample = area.querySelector("img");
  const canvas = area.querySelector("canvas");
  const machine = area.querySelector(".stitch-needle"), pose = needle(machine);
  const tools = root.querySelector(".stitch-tools");
  const [main, choose] = tools.querySelectorAll("button");
  const input = tools.querySelector("input");
  const message = root.querySelector(".stitch-message");
  const table = root.querySelector("tbody");
  const line = root.querySelector(".stitch-now"); // on the home page only
  const threads = loom(canvas); // null without WebGL2: then the page stays as it is without this script

  /* ---------- Reading a picture ---------- */

  class Unreadable extends Error {}

  // The working size of a picture: its shape, never without a side.
  function fit(width, height) {
    if (!(width > 0 && height > 0)) throw new Unreadable();
    const scale = SIDE / Math.max(width, height), side = (v) => Math.min(SIDE, Math.max(1, Math.round(v * scale)));
    return [side(width), side(height)];
  }

  function pixelsOf(picture, [w, h]) {
    const pen = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
    pen.drawImage(picture, 0, 0, w, h);
    return { px: pen.getImageData(0, 0, w, h).data, w, h };
  }

  async function readPhoto(file) {
    const whole = await createImageBitmap(file), size = fit(whole.width, whole.height);
    // Shrinking a large one here would hold up the page; the browser does it on the side.
    const small = await createImageBitmap(whole, { resizeWidth: size[0], resizeHeight: size[1], resizeQuality: "medium" });
    whole.close();
    const pixels = pixelsOf(small, size);
    small.close();
    return pixels;
  }

  // Only ever shown through an <img>, where an SVG runs no script and loads nothing. It is not parsed here:
  // the text of its first tag is changed to the size wanted, since some have none and some browsers then
  // draw nothing. Whether the rest is a drawing at all is for the browser to say.
  const UNITS = { "": 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
  async function readDrawing(text) {
    const tag = text.replace(/<!--[^]*?-->/g, (note) => " ".repeat(note.length)).match(/<(?:\w+:)?svg(?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?>/);
    if (!tag) throw new Unreadable();
    const value = (name) => tag[0].match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)`))?.[1].trim();
    const length = (name) => { const [, number, unit] = value(name)?.match(/^([\d.]+)([a-z]*)$/) ?? []; return number * UNITS[unit] || 0; };
    const box = (value("viewBox") ?? "").split(/[\s,]+/).map(Number);
    let width = length("width"), height = length("height");
    if (!(width && height)) [width, height] = box[2] > 0 && box[3] > 0 ? [box[2], box[3]] : [SIDE, SIDE];
    const size = fit(width, height), picture = new Image();
    const sized = tag[0].replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g, "")
      .replace(/^<[\w:]+/, `$& width="${size[0]}" height="${size[1]}"${value("viewBox") ? "" : ` viewBox="0 0 ${width} ${height}"`}`);
    picture.src = `data:image/svg+xml,${encodeURIComponent(text.slice(0, tag.index) + sized + text.slice(tag.index + tag[0].length))}`;
    await picture.decode();
    return pixelsOf(picture, size);
  }

  // By what is in the file: its name and type are only what someone says it is.
  async function read(file) {
    const start = await file.slice(0, 256).text();
    return start.trimStart().startsWith("<") ? readDrawing(await file.text()) : readPhoto(file);
  }

  /* ---------- Jobs ---------- */

  // Each picture is a job with a number. Whatever comes back for a job that is no longer the latest is dropped.
  let latest = 0;
  let reading = 0; // the job at work on its picture, 0 when none is
  let asked = false; // someone pressed for the badge. One that starts by itself also fails by itself, without a word
  // Lets the page have a turn. A timer would wait 4 ms each time, a message does not.
  const door = new MessageChannel(), waiting = [];
  door.port1.onmessage = () => waiting.shift()();
  const pause = () => new Promise((go) => { waiting.push(go); door.port2.postMessage(null); });

  async function take(source) {
    const job = reading = ++latest;
    try {
      threads.warm();
      if (source !== sample && source.size > LARGEST) return tell(say.tooBig);
      if (source === sample) await sample.decode();
      const { px, w, h } = source === sample ? pixelsOf(sample, fit(sample.naturalWidth, sample.naturalHeight)) : await read(source);
      if (job !== latest) return;
      // Bit by bit, with a turn for the page in between. Nothing once another picture has come.
      const work = async (steps) => {
        for (;;) {
          await pause();
          if (job !== latest) return null;
          const until = performance.now() + SLICE;
          let step;
          do step = steps.next(); while (!step.done && performance.now() < until);
          if (!step.done) continue;
          await pause(); // what comes next may be long as well, and would be one task with this
          return job === latest ? step.value : null;
        }
      };
      const found = await work(stitch(px, w, h));
      if (!found) return;
      if (!found.colors.length) return tell(say.empty);
      const sorted = await work(inOrder(found, w, h));
      if (!sorted) return;
      const next = await work(plan({ ...found, ...sorted, w, h, alt: source === sample ? sample.alt : say.own }));
      if (!next) return;
      begin(next, source !== sample); // what went wrong with a file stays readable while the badge starts
    } catch {
      if (job === latest && (source !== sample || asked)) tell(say.unreadable);
    } finally {
      if (reading === job) { reading = 0; asked = false; }
      if (source !== sample) greet(); // it may have failed with the patch already in view, and then nothing else starts the badge
    }
  }

  // The badge sews itself as soon as half of it can be seen, unless a picture came first.
  // With reduced motion there is no start to miss, so it does not wait to be seen.
  function greet() {
    if (threads && (inView || calm) && !patch && !reading) take(sample);
  }

  function tell(text) {
    message.textContent = text;
  }

  /* ---------- The thread table ---------- */

  const SVG = "http://www.w3.org/2000/svg";
  // A square of the color, with words beside it.
  function swatch(color, ...text) {
    const both = document.createElement("span"), square = document.createElementNS(SVG, "svg"), rect = document.createElementNS(SVG, "rect"), words = document.createElement("span");
    both.className = "stitch-color";
    square.setAttribute("aria-hidden", "true");
    for (const [name, value] of [["width", "100%"], ["height", "100%"], ["fill", color]]) rect.setAttribute(name, value);
    square.append(rect);
    words.append(...text);
    both.append(square, words);
    return both;
  }
  function cell(...content) {
    const made = document.createElement("td");
    made.append(...content);
    return made;
  }
  const built = [...(table?.rows ?? [])]; // the badge's threads, as they came with the page
  function list(colors) {
    table?.replaceChildren(...colors.map(({ hex, thread }) => {
      const row = document.createElement("tr"), name = cell(swatch(thread.hex, `${thread.code} ${thread.name}`.trim()));
      name.lang = "en"; // as Madeira prints them
      row.append(cell(swatch(hex, hex)), name, cell(thread.difference.toFixed(1)));
      return row;
    }));
  }

  // The home page's line: the thread being sewn, or none. Not announced: with twelve threads it can change 24 times, once more for each one's satin edge.
  let named = null;
  function name(thread) {
    if (!line || thread === named) return;
    named = thread;
    if (!thread) { line.textContent = say.near; return; }
    const [start, end] = say.now.split("{thread}"), words = document.createElement("span");
    words.lang = "en";
    words.textContent = `${thread.code} ${thread.name}`.trim();
    line.replaceChildren(swatch(thread.hex, start, words, end));
  }

  /* ---------- The course of a patch ---------- */

  const COMES = 1100, GOES = 1300; // ms for the head to come down at the start, and to leave at the end
  const STROKES = 4; // of the needle in a second. It stands for the sewing: one for each stitch would be 500
  const RISE = 0.08, FALL = 0.06; // shares of a run's time in which it gathers speed and slows down
  const BY_WAY = 0.8; // of the time goes by how far the needle has to go, the rest by the stitches
  const PACE = 690; // px of the picture a second, about as on the badge: a needle that travels more takes longer
  const TICK = 5, AROUND = 8; // the needle's way: a point every TICK ms, evened out over AROUND points to each side

  function share(x) {
    const all = 1 - (RISE + FALL) / 2;
    return (x < RISE ? x ** 2 / (2 * RISE) : x < 1 - FALL ? x - RISE / 2 : all - (1 - x) ** 2 / (2 * FALL)) / all;
  }

  // When each run is sewn, and the way of the needle. All of it is known before the first stitch.
  function* plan(next) {
    const { runs, kinds } = next, many = kinds.length;
    const { places, jumps } = yield* needleWay(next);
    yield;
    // A jump takes time as well, as on a machine: by the stitches alone the needle would have to race after the work.
    const far = (n) => (n ? Math.hypot(places[0][n] - places[0][n - 1], places[1][n] - places[1][n - 1]) : 0);
    let way = 0;
    for (let n = 0; n < many; n++) { if (!(n & 4095)) yield; way += far(n); }
    const usual = Math.min(LONGEST, Math.max(SHORTEST, 20000 + many / 0.9 + next.colors.length * 1000)), lasts = Math.max(usual, Math.min(BUSIEST, (way / PACE) * 1000));
    const spent = new Float64Array(many + 1);
    for (let n = 0; n < many; n++) { if (!(n & 4095)) yield; spent[n + 1] = spent[n] + (1 - BY_WAY) / many + (way && (BY_WAY * far(n)) / way); }
    yield;
    // A small run gets a little more than its share, or it would be over before it is seen.
    const rests = runs.map((run, i) => (!i ? 0 : run.thread.hex === runs[i - 1].thread.hex ? CHANGE / 2 : CHANGE));
    const parts = runs.map(({ from, to }) => (spent[to] - spent[from]) ** 0.9), sum = parts.reduce((a, b) => a + b, 0), sewing = lasts - COMES - GOES - rests.reduce((a, b) => a + b, 0);
    let start = COMES;
    const legs = runs.map(({ from, to, thread }, i) => {
      start += rests[i];
      const leg = { from, to, thread, start, takes: (parts[i] / sum) * sewing };
      start += leg.takes;
      return leg;
    });
    const made = { ...next, lasts, legs, spent, jumps, sewn: start }, points = Math.ceil(lasts / TICK) + 1, ways = [new Float32Array(points), new Float32Array(points)];
    for (let i = 0; i < points; i++) {
      if (!(i & 1023)) yield;
      const now = course(made, i * TICK), n = Math.min(many - 1, Math.floor(now)), part = jumps[n] ? soft(now - n) : 1;
      for (const k of [0, 1]) ways[k][i] = part < 1 ? places[k][n - 1] + (places[k][n] - places[k][n - 1]) * part : places[k][n];
    }
    return { ...made, ...(yield* pack(next)), ways: ways.map((points) => even(even(even(points, AROUND), AROUND), AROUND)) };
  }
  // How many stitches are begun at a time. None while the needle travels to the next.
  function due(patch, time) {
    const now = course(patch, time), n = Math.floor(now);
    return patch.jumps[n] ? n : now;
  }
  // How far it has come: which stitch, and how much of the way or the time to the one after. It stands still at each change.
  function course({ legs, spent, kinds }, time) {
    for (const { from, to, start, takes } of legs) {
      if (time < start) return from;
      if (time >= start + takes) continue;
      const now = spent[from] + (spent[to] - spent[from]) * share((time - start) / takes);
      let low = from, high = to;
      while (high - low > 1) { const mid = (low + high) >> 1; if (spent[mid] <= now) low = mid; else high = mid; }
      return low + Math.min(1, (now - spent[low]) / (spent[low + 1] - spent[low]));
    }
    return kinds.length;
  }

  /* ---------- Drawing ---------- */

  let patch = null; // what is being sewn, or was
  let clock = 0; // ms into it
  let ended = false; // it has been sewn to the end
  let shown = false; // the canvas has it as it is at the clock's time
  let onScreen = true, inView = false, frame = 0, before = 0;

  const soft = (x) => { const v = Math.min(1, Math.max(0, x)); return v * v * (3 - 2 * v); };
  // The patch as it is at the clock's time.
  function draw() {
    const end = clock >= patch.lasts, all = clock >= patch.sewn, pace = (due(patch, clock + 50) - due(patch, clock - 50)) * 10; // stitches a second
    shown = all ? threads.draw(sharp(), patch.kinds.length + 9, 1) : threads.draw(sharp(), due(patch, clock), Math.max(1, pace * 0.04));
    if (!shown) { if (threads.lost) flat(); return; }
    sample.hidden = true;
    canvas.hidden = false;
    machine.toggleAttribute("hidden", end || calm);
    const { thread } = patch.legs.find((leg) => clock < leg.start + leg.takes) ?? patch.legs.at(-1);
    name(end ? null : thread);
    if (end) return;
    const size = area.clientWidth, scale = size / (Math.max(patch.w, patch.h) + ROOM), i = Math.min(patch.ways[0].length - 1, Math.round(clock / TICK));
    const [x, y] = [patch.w, patch.h].map((side, k) => (patch.ways[k][i] - side / 2) * scale + size / 2);
    // It stands still at the top while nothing is sewn.
    const busy = all || clock < COMES ? 0 : Math.min(1, pace / 150), up = 1 - (busy * (1 + Math.cos((2 * Math.PI * STROKES * clock) / 1000))) / 2;
    pose({ x, y, size, up, away: 1 - soft(clock / COMES) + soft((clock - patch.sewn) / GOES), hex: thread.hex });
  }
  // Two to three dots to a pixel of the page: with one, a thread is too thin to have fibers.
  const sharp = () => Math.round(area.clientWidth * Math.min(3, Math.max(2, devicePixelRatio || 1)));

  // The button that had the focus when the buttons were hidden: a hidden one loses it, and the keyboard its place.
  // Whoever goes on elsewhere meanwhile is not called back.
  let place = null;
  addEventListener("focusin", () => { place = null; });

  // There is nothing to draw with: the page goes back to how it was built, the flat badge without buttons.
  // The canvas stays hidden until it has a finished frame again. In sight, it would hold the page up until then.
  function flat() {
    if (tools.contains(document.activeElement)) place = document.activeElement;
    sample.hidden = false;
    canvas.hidden = tools.hidden = true;
    machine.toggleAttribute("hidden", true);
    table?.replaceChildren(...built);
    name(null);
    tell(""); // "done" is about a patch that is no longer there
  }

  function run(now) {
    frame = 0;
    if (threads.lost) return; // goes on when the browser gives the drawing back
    if (onScreen && shown) clock = Math.min(patch.lasts, clock + Math.max(0, Math.min(STALL, now - before)));
    before = now;
    draw();
    if (shown && clock >= patch.lasts && !ended) done();
    wake();
  }
  function wake() {
    // Off screen the clock stands still. What has no clock left to wait for is drawn anyway.
    if (!frame && patch && !(ended && shown) && (onScreen || !shown || clock >= patch.lasts)) frame = requestAnimationFrame(run);
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault(); // or it would not come back
    flat();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    threads.renew();
    tools.hidden = false;
    place?.focus({ preventScroll: true });
    place = null; // a button that has not lost the focus yet tells of no focusin
    if (patch) list(patch.colors);
    shown = false;
    before = performance.now();
    wake();
  });

  /* ---------- Sewing ---------- */

  function begin(next, clear) {
    patch = next;
    threads.load(patch);
    list(patch.colors);
    canvas.setAttribute("aria-label", patch.alt);
    start();
    if (clear) tell("");
  }
  function start() {
    clock = calm ? patch.lasts : 0;
    ended = false;
    if (!calm) main.textContent = say.finish;
    draw(); // the patch of before stays in sight for the frame or two until this one is ready
    before = performance.now();
    wake();
  }
  function done() {
    ended = true;
    if (!calm) main.textContent = say.again;
    const text = say.done.replace("{n}", patch.colors.length);
    if (!patch.told && !message.textContent) tell(text); // what is there is an error, and stays readable
    patch.told = true;
  }

  // The label changes with the first click of a double click. The second is not meant for the new one.
  const TWICE = 500; // ms
  let pressed = -Infinity;
  main.addEventListener("click", ({ timeStamp }) => {
    const twice = timeStamp - pressed < TWICE;
    pressed = timeStamp;
    if (twice) return;
    if (!patch) { asked = true; if (!reading) { tell(""); take(sample); } } // a picture being read starts by itself, and must not lose to the badge
    else if (clock < patch.lasts) { clock = patch.lasts; wake(); }
    else if (ended) { patch.told = false; tell(""); start(); }
  });

  new IntersectionObserver((notices) => {
    const last = notices.at(-1); // a quick scroll can bring "off" and "on" together
    onScreen = last.isIntersecting;
    inView = last.intersectionRatio >= HALF;
    if (!onScreen) { cancelAnimationFrame(frame); frame = 0; }
    else before = performance.now();
    wake();
    greet();
  }, { threshold: [0, HALF] }).observe(area);

  new ResizeObserver(() => {
    if (!patch || !area.clientWidth || sharp() === canvas.width) return;
    draw();
    wake();
  }).observe(area);

  /* ---------- Giving it a picture ---------- */

  choose.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const [file] = input.files;
    if (file) take(file);
    input.value = ""; // so the same file can be chosen again
  });

  // A file can be dropped anywhere on the page; the patch lights up to show where it will go.
  // A picture of the page's own can count as a file too while it is dragged.
  let own = false;
  addEventListener("dragstart", () => { own = true; });
  addEventListener("dragend", () => { own = false; });
  const isFile = (event) => !own && event.dataTransfer?.types.includes("Files");
  for (const type of ["dragenter", "dragover"]) addEventListener(type, (event) => {
    if (!isFile(event)) return;
    event.preventDefault();
    if (tools.hidden) return;
    event.dataTransfer.dropEffect = "copy";
    area.classList.add("over");
  });
  addEventListener("dragleave", (event) => { if (!event.relatedTarget) area.classList.remove("over"); });
  addEventListener("drop", (event) => {
    area.classList.remove("over");
    if (!isFile(event)) return;
    event.preventDefault(); // or the browser would leave the page to show the file
    if (tools.hidden) return; // nothing to sew it on
    const files = [...event.dataTransfer.files];
    const file = files.find((f) => f.type.startsWith("image/")) ?? files[0];
    if (!file) return;
    // The patch with its buttons and message, so that an error is seen too.
    if (!area.contains(event.target)) area.parentElement.scrollIntoView({ block: "center", behavior: calm ? "instant" : "smooth" });
    take(file);
  });

  /* ---------- On the page ---------- */

  if (threads) tools.hidden = false;
  if (threads && calm) {
    main.hidden = true; // nothing moves, so there is nothing to start, finish or see again
    greet();
  }
}
