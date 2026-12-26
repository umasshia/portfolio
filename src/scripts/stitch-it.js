// "Try it" (components/StitchIt.astro): a picture becomes a patch, sewn one thread at a time.
// The picture stays in this tab: it is read, turned into stitches and forgotten. Nothing is sent or stored.
import { rgbOf } from "./threads.js";
import { stitch } from "./stitches.js";

const root = document.querySelector(".stitch");
if (root) {
  const LARGEST = 25e6; // bytes; the messages in src/i18n/ name it
  const SIDE = 320; // px, the long side of the picture the stitches are worked out from
  const LASTS = 15000; // ms for any picture, thread changes included
  const CHANGE = 450; // ms for one thread change
  const SLICE = 8; // ms of work before the page gets a turn
  const HALF = 0.5; // of the patch on screen, and the badge starts
  const STROKES = 4; // ms of drawing a frame; the browser then needs several times that to paint them

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const say = root.dataset; // the page's language, from src/i18n/
  const area = root.querySelector(".stitch-patch");
  const sample = area.querySelector("img");
  const canvas = area.querySelector("canvas");
  const needle = area.querySelector(".stitch-needle");
  const tools = root.querySelector(".stitch-tools");
  const [main, choose] = tools.querySelectorAll("button");
  const input = tools.querySelector("input");
  const message = root.querySelector(".stitch-message");
  const table = root.querySelector("tbody"); // the case study has a table, the home page a line
  const line = root.querySelector(".stitch-now");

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
  const pause = () => new Promise((next) => setTimeout(next));

  async function take(source) {
    const job = reading = ++latest;
    try {
      if (source !== sample && source.size > LARGEST) return tell(say.tooBig);
      if (source === sample) await sample.decode();
      const { px, w, h } = source === sample ? pixelsOf(sample, fit(sample.naturalWidth, sample.naturalHeight)) : await read(source);
      if (job !== latest) return;
      const work = stitch(px, w, h);
      let step;
      do {
        await pause();
        if (job !== latest) return;
        const until = performance.now() + SLICE;
        do step = work.next(); while (!step.done && performance.now() < until);
      } while (!step.done);
      if (!step.value.colors.length) return tell(say.empty);
      begin({ ...step.value, w, h, alt: source === sample ? sample.alt : say.own }, source !== sample); // what went wrong with a file stays readable while the badge starts
    } catch {
      if (job === latest) tell(say.unreadable);
    } finally {
      if (reading === job) reading = 0;
      if (source !== sample) greet(); // it may have failed with the patch already in view, and then nothing else starts the badge
    }
  }

  // The badge sews itself as soon as half of it can be seen, unless a picture came first.
  function greet() {
    if (inView && !calm && !patch && !reading) take(sample);
  }

  function tell(text) {
    message.textContent = text;
  }

  /* ---------- The thread table ---------- */

  const SVG = "http://www.w3.org/2000/svg";
  function swatch(color, text) {
    const cell = document.createElement("td"), both = document.createElement("span"), square = document.createElementNS(SVG, "svg"), rect = document.createElementNS(SVG, "rect"), words = document.createElement("span");
    both.className = "stitch-color";
    square.setAttribute("aria-hidden", "true");
    for (const [name, value] of [["width", "100%"], ["height", "100%"], ["fill", color]]) rect.setAttribute(name, value);
    square.append(rect);
    words.textContent = text;
    both.append(square, words);
    cell.append(both);
    return cell;
  }
  function list(colors) {
    table?.replaceChildren(...colors.map(({ hex, thread }) => {
      const row = document.createElement("tr"), name = swatch(thread.hex, `${thread.code} ${thread.name}`.trim()), far = document.createElement("td");
      name.lang = "en"; // as Madeira prints them
      far.textContent = thread.difference.toFixed(1);
      row.append(swatch(hex, hex), name, far);
      return row;
    }));
  }

  // The home page's line: the thread being sewn, or none. Not announced: there can be twelve in 15 seconds.
  let named = null;
  function name(thread) {
    if (!line || thread === named) return;
    named = thread;
    if (!thread) { line.textContent = say.near; return; }
    const [start, end] = say.now.split("{thread}"), words = document.createElement("span");
    words.lang = "en";
    words.textContent = `${thread.code} ${thread.name}`.trim();
    line.replaceChildren(start, words, end);
  }

  /* ---------- Drawing ---------- */

  let patch = null; // what is being sewn, or was
  let clock = 0; // ms into it
  let shown = null; // the sheet on the page: { canvas, pen, scale, drawn }
  let spare = null; // one drawn out of sight, to take its place when it has caught up
  let onScreen = true, inView = false, frame = 0, before = 0;
  let tip = null;

  // Lighter toward white or darker toward black. Dark thread gets less shine, or navy looks grey.
  function shades(hex) {
    const rgb = rgbOf(hex), bright = Math.max(...rgb) / 255;
    const tone = (by) => `rgb(${rgb.map((v) => Math.round(by > 0 ? v + (255 - v) * by : v * (1 + by)))})`;
    return { body: [tone(0), tone(-0.07), tone(-0.03)], shine: tone(0.08 + 0.2 * bright) };
  }

  function ready(sheet) {
    const size = Math.round(area.clientWidth * Math.min(2, devicePixelRatio || 1));
    sheet.width = sheet.height = size;
    const pen = sheet.getContext("2d"), { w, h } = patch, scale = size / (Math.max(w, h) + 3); // room for the satin's edge and shadow
    pen.setTransform(scale, 0, 0, scale, (size - w * scale) / 2, (size - h * scale) / 2);
    pen.lineCap = "round";
    return { canvas: sheet, pen, scale, drawn: 0 };
  }

  function sew({ pen }, n) {
    const { stitches, colors } = patch, color = colors.find((c) => n < c.to), look = (color.shades ??= shades(color.thread.hex));
    const i = n * 4, line = (dx, dy, stroke, width) => {
      pen.strokeStyle = stroke;
      pen.lineWidth = width;
      pen.beginPath();
      pen.moveTo(stitches[i] + dx, stitches[i + 1] + dy);
      pen.lineTo(stitches[i + 2] + dx, stitches[i + 3] + dy);
      pen.stroke();
    };
    // Satin stands up and throws a shadow. In the fill the same shadow would draw a line where two parts meet.
    if (n >= color.satin) line(0.3, 0.55, "rgba(0, 0, 0, 0.26)", 1.25);
    else line(0, 0, "rgba(0, 0, 0, 0.2)", 1.5);
    line(0, 0, look.body[(n * 7) % 3], 1.15);
    line(-0.12, -0.25, look.shine, 0.3);
  }

  // How many stitches are down at a time: an even pace, standing still at each change.
  function due(time) {
    const { colors, stitches } = patch, all = stitches.length / 4;
    if (time >= LASTS) return all;
    const pace = all / (LASTS - CHANGE * (colors.length - 1));
    for (const { from, to } of colors) {
      const takes = (to - from) / pace;
      if (time < takes) return from + Math.floor(time * pace);
      time -= takes + CHANGE;
      if (time < 0) return to;
    }
    return all;
  }

  function point(moved) {
    const { stitches, colors, w, h } = patch, n = Math.max(0, shown.drawn - 1), color = colors.find((c) => n < c.to), fit = area.clientWidth / (Math.max(w, h) + 3);
    const x = (stitches[n * 4 + 2] - w / 2) * fit + area.clientWidth / 2, y = (stitches[n * 4 + 3] - h / 2) * fit + area.clientWidth / 2;
    // It follows the work instead of every stitch: there are more stitches than frames.
    tip = tip ? { x: tip.x + (x - tip.x) * 0.3, y: tip.y + (y - tip.y) * 0.3 } : { x, y };
    const lift = moved ? Math.abs(Math.sin(clock / 45)) * 9 : 14;
    needle.style.transform = `translate(${tip.x.toFixed(1)}px, ${(tip.y - lift).toFixed(1)}px)`;
    needle.querySelector(".stitch-tail").setAttribute("stroke", color.thread.hex);
  }

  function run(now) {
    frame = 0;
    const all = patch.stitches.length / 4, until = performance.now() + STROKES;
    // A stall or a hidden tab costs a quarter of a second at most: it does not race to catch up.
    if (!spare && clock < LASTS) clock = Math.min(LASTS, clock + Math.min(250, now - before));
    before = now;
    const sheet = spare ?? shown, goal = spare ? spare.goal : due(clock), from = sheet.drawn;
    while (sheet.drawn < goal && performance.now() < until) for (let i = 0; i < 20 && sheet.drawn < goal; i++) sew(sheet, sheet.drawn++);
    if (spare && spare.drawn === spare.goal) {
      canvas.width = canvas.height = spare.canvas.width; // this wipes it, and the next line fills it in the same frame
      canvas.getContext("2d").drawImage(spare.canvas, 0, 0);
      shown = { ...spare, canvas, pen: ink(spare) };
      spare = null;
      show();
    }
    if (!needle.hasAttribute("hidden")) point(sheet.drawn > from);
    name(clock < LASTS ? patch.colors.find((c) => shown.drawn <= c.to).thread : null);
    if (!spare && shown.drawn === all) return done();
    wake();
  }
  // The page's own canvas, set up as the spare one was.
  function ink({ pen }) {
    const own = canvas.getContext("2d");
    own.setTransform(pen.getTransform());
    own.lineCap = "round";
    return own;
  }
  function wake() {
    // Off screen the clock stands still. What has no clock left to wait for is drawn anyway.
    if (!frame && patch && (onScreen || spare || clock >= LASTS)) frame = requestAnimationFrame(run);
  }
  function show() {
    sample.hidden = true;
    canvas.hidden = false;
  }

  /* ---------- Sewing ---------- */

  function begin(next, clear) {
    patch = next;
    list(patch.colors);
    canvas.setAttribute("aria-label", patch.alt);
    if (calm) {
      clock = LASTS;
      redraw(patch.stitches.length / 4);
    } else start();
    if (clear) tell("");
  }
  function start() {
    spare = tip = null;
    clock = 0;
    shown = ready(canvas);
    show();
    needle.removeAttribute("hidden");
    main.textContent = say.finish;
    before = performance.now();
    wake();
  }
  function redraw(goal) {
    spare = { ...ready(document.createElement("canvas")), goal };
    wake();
  }
  function done() {
    if (main.textContent === say.finish) main.textContent = say.again;
    needle.setAttribute("hidden", "");
    const text = say.done.replace("{n}", patch.colors.length);
    if (!patch.told) tell(text);
    patch.told = true;
  }

  main.addEventListener("click", () => {
    if (!patch) { if (!reading) { tell(""); take(sample); } } // a picture being read starts by itself, and must not lose to the badge
    else if (clock < LASTS) { clock = LASTS; wake(); }
    else if (shown?.drawn === patch.stitches.length / 4) { patch.told = false; tell(""); start(); }
  });

  new IntersectionObserver((notices) => {
    const last = notices.at(-1); // a quick scroll can bring "off" and "on" together
    onScreen = last.isIntersecting;
    inView = last.intersectionRatio >= HALF;
    if (!onScreen) { cancelAnimationFrame(frame); frame = 0; }
    else before = performance.now();
    if (patch && !(shown?.drawn === patch.stitches.length / 4 && !spare)) wake();
    greet();
  }, { threshold: [0, HALF] }).observe(area);

  new ResizeObserver(() => {
    if (!patch) return;
    const size = Math.round(area.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (size && size !== (spare ?? shown).canvas.width) redraw(spare ? spare.goal : shown.drawn);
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
    event.dataTransfer.dropEffect = "copy";
    area.classList.add("over");
  });
  addEventListener("dragleave", (event) => { if (!event.relatedTarget) area.classList.remove("over"); });
  addEventListener("drop", (event) => {
    area.classList.remove("over");
    if (!isFile(event)) return;
    event.preventDefault();
    const files = [...event.dataTransfer.files];
    const file = files.find((f) => f.type.startsWith("image/")) ?? files[0];
    if (!file) return;
    // The patch with its buttons and message, so that an error is seen too.
    if (!area.contains(event.target)) area.parentElement.scrollIntoView({ block: "center", behavior: calm ? "instant" : "smooth" });
    take(file);
  });

  /* ---------- On the page ---------- */

  tools.hidden = false;
  if (calm) {
    main.hidden = true; // nothing moves, so there is nothing to start, finish or see again
    take(sample);
  }
}
