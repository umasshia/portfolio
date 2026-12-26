// The page is wet: moving the pointer lays oil paint on the blank paper, where it
// drifts and dries, and nudges the letters it passes. Under a finger, scrolling
// lays the paint. Paint never covers text.
// Without motion, or without this script, the page is plain text.
const page = document.querySelector(".page");

if (page && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const CELL_W = 9;
  const CELL_H = 17;
  const STEP = 1000 / 60; // the simulation's own clock, so fast screens do not speed it up
  const DRY = 0.04;
  const root = document.documentElement;
  // Three shades to a color. The first four are what a visit can start with.
  const OILS = [
    ["#9d2a12", "#b8452a", "#7d1f0c"], // red
    ["#b57614", "#cf9130", "#925d0c"], // ochre
    ["#5f6b1e", "#7a8730", "#495314"], // green
    ["#076678", "#2a8295", "#054f5d"], // blue
    ["#d65d0e", "#e67a33", "#af4a08"], // orange
    ["#c8587f", "#dd7c9c", "#a63f64"], // pink
  ];
  const first = Math.floor(Math.random() * 4);
  const KEEP_CLEAR = ".figure-work, .figure-site, .button, .skin, .stitch-patch";

  const STITCH = ".stitch-patch, .stitch-now, .stitch-threads, .stitch-message";

  const canvas = document.createElement("canvas");
  canvas.className = "ink";
  canvas.setAttribute("aria-hidden", "true");
  const paper = document.createElement("div");
  paper.className = "ink-paper";
  paper.append(canvas);
  document.body.prepend(paper);
  const pen = canvas.getContext("2d");

  /* ---------- Words ---------- */

  // Every word gets an inline span, which changes nothing about how it lays out
  // or reads. Letters are only split out while a word is being pushed.
  const words = [];
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.data.trim() && !node.parentElement.closest("script, style, button")) nodes.push(node);
  }
  for (const node of nodes) {
    const size = parseFloat(getComputedStyle(node.parentElement).fontSize);
    const pieces = document.createDocumentFragment();
    // A hyphen ends a piece, because a line may break there.
    for (const piece of node.data.match(/\s+|[^\s-]*-+|[^\s-]+/g)) {
      if (!piece.trim()) { pieces.append(piece); continue; }
      const el = document.createElement("span");
      el.textContent = piece;
      pieces.append(el);
      words.push({ el, text: piece, size, box: null, letters: null });
    }
    node.replaceWith(pieces);
  }
  const loose = new Set(); // words whose letters are split out right now

  function split(word) {
    const { left, top, width, height } = word.box;
    const advance = width / word.text.length;
    word.letters = [...word.text].map((char, i) => {
      const el = document.createElement("span");
      el.className = "ink-letter";
      el.textContent = char;
      return { el, homeX: left + (i + 0.5) * advance, homeY: top + height / 2, x: 0, y: 0, vx: 0, vy: 0 };
    });
    word.el.className = "ink-word";
    word.el.replaceChildren(...word.letters.map((letter) => letter.el));
    loose.add(word);
  }
  function mend(word) {
    word.el.removeAttribute("class");
    word.el.textContent = word.text;
    word.letters = null;
    loose.delete(word);
  }

  /* ---------- Layout ---------- */

  // The grid covers the whole page, so ink scrolls with the paper. Only rows
  // that hold ink (spans) are ever worked on or drawn.
  let cols = 0, rows = 0, width = 0, height = 0, scale = 1, stale = true;
  let ink, flowX, flowY, nextInk, nextX, nextY, tint, nextTint, text, spanFrom, spanTo;
  let wordsByBand = [];
  const BAND = 120;

  function measure() {
    stale = false;
    for (const word of [...loose]) mend(word);
    scale = Math.min(2, devicePixelRatio || 1);
    width = root.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * scale;
    canvas.height = height * scale;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    cols = Math.ceil(width / CELL_W);
    rows = Math.ceil(root.scrollHeight / CELL_H);
    [ink, flowX, flowY, nextInk, nextX, nextY] = Array.from({ length: 6 }, () => new Float32Array(cols * rows));
    [text, tint, nextTint] = Array.from({ length: 3 }, () => new Uint8Array(cols * rows));
    places = [...page.querySelectorAll(".work-entry, .site-entry, .section")].map((el) => {
      const box = el.getBoundingClientRect(), color = el.querySelector(".akvar") && !el.querySelector(".figure-cutout") ? 1 : el.querySelector(".figure-cutout") ? 4 : el.querySelector(".kit") ? 5 : -1;
      return { top: box.top + scrollY, bottom: box.bottom + scrollY, size: box.height, color };
    }).filter((place) => place.color >= 0).sort((a, b) => a.size - b.size);
    spanFrom = new Int32Array(rows).fill(cols);
    spanTo = new Int32Array(rows).fill(-1);
    wordsByBand = [];
    for (const word of words) {
      const rects = word.el.getClientRects();
      word.box = null;
      if (!rects.length || !rects[0].width) continue;
      const r = rects[0], top = r.top + scrollY;
      if (rects.length === 1) {
        word.box = { left: r.left, top, width: r.width, height: r.height };
        (wordsByBand[Math.floor((top + r.height / 2) / BAND)] ??= []).push(word);
      }
      for (const rect of rects) {
        const y0 = Math.floor((rect.top + scrollY + 2) / CELL_H), y1 = Math.floor((rect.bottom + scrollY - 3) / CELL_H);
        const margin = 4 + word.size * 0.32; // enough to close the gap between two words
        const x0 = Math.max(0, Math.floor((rect.left - margin) / CELL_W)), x1 = Math.min(cols - 1, Math.floor((rect.right + margin) / CELL_W));
        for (let y = Math.max(0, y0); y <= Math.min(rows - 1, y1); y++) for (let x = x0; x <= x1; x++) text[y * cols + x] = 1;
      }
    }
    // Not split into words, but paint keeps off them too: labels inside buttons, and
    // the patch with the text that scripts/stitch-it.js writes.
    for (const el of page.querySelectorAll(`.akvar-hint, .skin, ${STITCH}`)) {
      const box = el.getBoundingClientRect(), y1 = Math.min(rows - 1, Math.floor((box.bottom + scrollY - 3) / CELL_H));
      for (let y = Math.max(0, Math.floor((box.top + scrollY + 2) / CELL_H)); y <= y1; y++) text.fill(1, y * cols + Math.max(0, Math.floor((box.left - 9) / CELL_W)), y * cols + Math.min(cols, Math.ceil((box.right + 9) / CELL_W)));
    }
  }

  /* ---------- Ink ---------- */

  // Each project paints in its own color; the rest of the page in the visit's.
  let places = [];
  const colorAt = (y) => places.find((place) => y >= place.top - 80 && y <= place.bottom)?.color ?? first;

  // How hard the brush presses on each cell under it, worked out once.
  const BRUSH = Float32Array.from({ length: 7 * 13 }, (_, n) => { const i = (n % 13) - 6, j = Math.floor(n / 13) - 3; return Math.exp(-((i * i) / 10 + (j * j) / 2.8)); });
  function stir(x, y, dx, dy, amount = 0.36) {
    const cx = Math.round(x / CELL_W), cy = Math.round(y / CELL_H), color = colorAt(y);
    for (let j = -3; j <= 3; j++) {
      const row = cy + j;
      if (row < 0 || row >= rows) continue;
      for (let i = -6; i <= 6; i++) {
        const col = cx + i;
        if (col < 0 || col >= cols) continue;
        const k = row * cols + col, weight = BRUSH[(j + 3) * 13 + i + 6];
        if (weight > 0.1 || ink[k] < 0.1) tint[k] = color;
        ink[k] = Math.min(1, ink[k] + weight * amount);
        flowX[k] = Math.max(-1.4, Math.min(1.4, flowX[k] + dx * weight * 0.016));
        flowY[k] = Math.max(-0.8, Math.min(0.8, flowY[k] + dy * weight * 0.009));
      }
      spanFrom[row] = Math.min(spanFrom[row], Math.max(0, cx - 6));
      spanTo[row] = Math.max(spanTo[row], Math.min(cols - 1, cx + 6));
    }
  }

  // Each cell takes what was upstream of it, blended from the four nearest.
  function flow() {
    let wet = false;
    const from = spanFrom, to = spanTo;
    const newFrom = new Int32Array(rows).fill(cols), newTo = new Int32Array(rows).fill(-1);
    const work = [];
    for (let y = 0; y < rows; y++) {
      let a = cols, b = -1;
      for (let n = Math.max(0, y - 1); n <= Math.min(rows - 1, y + 1); n++) { if (from[n] < a) a = from[n]; if (to[n] > b) b = to[n]; }
      if (b < 0) continue;
      a = Math.max(0, a - 2);
      b = Math.min(cols - 1, b + 2);
      work.push(y, a, b);
      for (let x = a; x <= b; x++) {
        const k = y * cols + x;
        const sx = Math.max(0, Math.min(cols - 1.001, x - flowX[k])), sy = Math.max(0, Math.min(rows - 1.001, y - flowY[k]));
        const col = sx | 0, row = sy | 0, u = sx - col, v = sy - row, p = row * cols + col, q = p + 1, down = row < rows - 1 ? cols : 0;
        const wa = (1 - u) * (1 - v), wb = u * (1 - v), wc = (1 - u) * v, wd = u * v;
        const level = (ink[p] * wa + ink[q] * wb + ink[p + down] * wc + ink[q + down] * wd) * 0.988 - 0.0009;
        nextInk[k] = level > 0 ? level : 0;
        nextX[k] = (flowX[p] * wa + flowX[q] * wb + flowX[p + down] * wc + flowX[q + down] * wd) * 0.972;
        nextY[k] = (flowY[p] * wa + flowY[q] * wb + flowY[p + down] * wc + flowY[q + down] * wd) * 0.972;
        nextTint[k] = tint[p + (u > 0.5 ? 1 : 0) + (v > 0.5 ? down : 0)];
        if (level > DRY) { wet = true; if (x < newFrom[y]) newFrom[y] = x; if (x > newTo[y]) newTo[y] = x; }
      }
    }
    // Copy back only what was worked on; everything else is dry in both.
    for (let i = 0; i < work.length; i += 3) {
      const start = work[i] * cols + work[i + 1], end = work[i] * cols + work[i + 2] + 1, dry = newTo[work[i]] < 0;
      ink.set(nextInk.subarray(start, end), start);
      flowX.set(nextX.subarray(start, end), start);
      flowY.set(nextY.subarray(start, end), start);
      tint.set(nextTint.subarray(start, end), start);
      if (dry) { ink.fill(0, start, end); flowX.fill(0, start, end); flowY.fill(0, start, end); }
    }
    spanFrom = newFrom;
    spanTo = newTo;
    return wet;
  }

  /* ---------- Letters ---------- */

  const pointer = { x: 0, y: 0, clientX: 0, clientY: 0, inside: false };
  function push() {
    if (pointer.inside) {
      const band = Math.floor(pointer.y / BAND);
      for (let n = band - 1; n <= band + 1; n++) for (const word of wordsByBand[n] ?? []) {
        if (word.letters) continue;
        const { left, top, width: w, height: h } = word.box, reach = 34 + word.size;
        const dx = Math.max(left - pointer.x, 0, pointer.x - left - w), dy = Math.max(top + h * 0.3 - pointer.y, 0, pointer.y - top - h * 0.7);
        if (dx * dx + dy * dy < reach * reach) split(word);
      }
    }
    for (const word of loose) {
      const reach = 34 + word.size, strength = 0.7 + word.size * 0.03;
      let still = true;
      for (const letter of word.letters) {
        if (pointer.inside) {
          const dx = letter.homeX + letter.x - pointer.x, dy = letter.homeY + letter.y - pointer.y, distance = Math.hypot(dx, dy) || 1;
          if (distance < reach) {
            const force = (1 - distance / reach) ** 2 * strength;
            letter.vx += (dx / distance) * force;
            letter.vy += (dy / distance) * force;
          }
        }
        letter.vx = (letter.vx - letter.x * 0.07) * 0.8;
        letter.vy = (letter.vy - letter.y * 0.07) * 0.8;
        letter.x += letter.vx;
        letter.y += letter.vy;
        if (Math.abs(letter.x) + Math.abs(letter.y) + Math.abs(letter.vx) + Math.abs(letter.vy) > 0.06) still = false;
      }
      if (still) mend(word);
    }
    return loose.size > 0;
  }

  /* ---------- Paint ---------- */

  const noise = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  const patch = (k) => Math.floor(noise(Math.floor(k / cols) * 31 + Math.floor((k % cols) / 5)) * 3);
  // One dab a cell: thicker where there is more paint, in patches of shade.
  function dab(x, y, level, k) {
    const height = CELL_H * Math.min(1, 0.25 + level * 1.5);
    pen.fillStyle = OILS[tint[k]][patch(k)];
    pen.fillRect(x - 0.5, y + (CELL_H - height) * noise(k), CELL_W + 1, height + 0.5);
  }
  // Loose drops, thrown by a click.
  let drops = [];
  function fling(x, y, dx, dy, count, spread) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, far = Math.random() ** 1.6 * spread;
      const px = x + Math.cos(angle) * far + dx * (0.6 + Math.random() * 2.4), py = y + Math.sin(angle) * far + dy * (0.6 + Math.random() * 2.4);
      const k = Math.floor(py / CELL_H) * cols + Math.floor(px / CELL_W);
      if (px > 0 && px < width && !text[k]) drops.push({ x: px, y: py, size: 3 + Math.random() ** 3 * 17, life: 1, shade: i % 3, color: colorAt(y) });
    }
    if (drops.length > 400) drops = drops.slice(-400);
  }

  function draw() {
    pen.clearRect(0, 0, width, height);
    const top = scrollY;
    canvas.style.transform = `translateY(${top}px)`;
    for (let row = Math.max(0, Math.floor(top / CELL_H)); row <= Math.min(rows - 1, Math.floor((top + height) / CELL_H)); row++) {
      for (let col = spanFrom[row]; col <= spanTo[row]; col++) {
        const k = row * cols + col;
        if (ink[k] > 0.1 && !text[k]) dab(col * CELL_W, row * CELL_H - top, ink[k], k);
      }
    }
    for (const { x, y, size, life, shade, color: hue } of drops) {
      const side = size * Math.min(1, life * 2.5);
      pen.fillStyle = OILS[hue][shade];
      pen.fillRect(x - side / 2, y - top - side / 2, side, side);
    }
    for (const word of loose) for (const { el, x, y } of word.letters) el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(x * 0.35).toFixed(2)}deg)`;
  }

  /* ---------- Loop ---------- */

  let frame = 0, clock = 0;
  function run(now) {
    let alive = true;
    clock = Math.max(clock, now - STEP * 2.5); // after a stall, skip ahead instead of racing to catch up
    while (clock + STEP <= now) {
      const wet = flow(), moving = push();
      for (const drop of drops) drop.life -= 0.011;
      drops = drops.filter((drop) => drop.life > 0);
      alive = wet || moving || drops.length > 0;
      clock += STEP;
    }
    draw();
    frame = alive ? requestAnimationFrame(run) : 0;
  }
  function wake() {
    if (frame) return;
    clock = performance.now() - STEP;
    frame = requestAnimationFrame(run);
  }

  let arriving = false;
  // While the page is taking the reader somewhere, the pointer is lifted off the
  // paper; afterwards it comes down gradually, so there is only ever one brush.
  let lifted = false, downSince = -Infinity;
  const putDown = () => { lifted = false; downSince = performance.now(); };
  addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") touched = false;
    if (lifted) { pointer.inside = false; return; }
    if (stale) measure();
    if (event.target.closest?.(KEEP_CLEAR)) { pointer.inside = false; return; }
    arriving = false; // the visitor takes the brush over
    const x = event.clientX, y = event.clientY + scrollY, press = Math.min(1, (performance.now() - downSince) / 900);
    if (pointer.inside) {
      // Measured on screen, so scrolling under a still pointer is not a stroke.
      const dx = x - pointer.clientX, dy = event.clientY - pointer.clientY, count = Math.min(60, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12)));
      for (let i = 1; i <= count; i++) stir(x - dx + (dx * i) / count, y - dy + (dy * i) / count, dx * press, dy * press, 0.36 * press * press);
    }
    Object.assign(pointer, { x, y, clientX: x, clientY: event.clientY, inside: true });
    wake();
  }, { passive: true });
  addEventListener("click", (event) => {
    if (event.target.closest("a, button, input, label, .akvar, .turn-box, .kit, .stitch-patch")) return;
    if (stale) measure();
    const x = event.clientX, y = event.clientY + scrollY;
    for (let i = 0; i < 14; i++) { const angle = (i / 14) * Math.PI * 2; stir(x + Math.cos(angle) * 16, y + Math.sin(angle) * 16, Math.cos(angle) * 60, Math.sin(angle) * 60, 0.3); }
    fling(x, y, 0, 0, 34, 150);
    wake();
  });
  root.addEventListener("pointerleave", () => { pointer.inside = false; });
  addEventListener("pointercancel", () => { pointer.inside = false; });
  addEventListener("scroll", () => { pointer.y = pointer.clientY + scrollY; follow(); wake(); }, { passive: true });
  // The canvas is watched too: a change of the window's height alone resizes it and
  // not the body. A phone's address bar should resize neither (lvh, in global.css).
  const resized = new ResizeObserver(() => { stale = true; });
  resized.observe(document.body);
  resized.observe(canvas);
  // A longer thread table beside the patch need not make the page any taller.
  for (const el of page.querySelectorAll(STITCH)) resized.observe(el);

  // A finger drags the paper along, so it stays over one spot and draws no line.
  // The scroll it causes moves a brush instead, weaving down the page, and goes on
  // for as long as the page glides after the finger is gone.
  const WEAVE = 650; // px of page from one side to the other
  let touched = false, reached = 0;
  function follow() {
    const from = reached, to = reached = Math.max(0, Math.min(root.scrollHeight - innerHeight, scrollY)), way = to - from;
    if (!touched || !way || Math.abs(way) > height) return; // farther than a window is a jump, not a stroke
    if (stale) measure();
    arriving = false;
    const lead = height * (way > 0 ? 0.62 : 0.38), at = (y) => width * (0.5 + 0.4 * Math.sin((y / WEAVE) * Math.PI));
    const dx = at(to + lead) - at(from + lead), count = Math.ceil(Math.hypot(dx, way) / 12);
    for (let i = 1; i <= count; i++) { const y = from + lead + (way * i) / count; stir(at(y), y, dx * 0.4, way * 0.4); }
  }

  // One slow stroke across the empty paper on arrival, so it is clear the page is wet.
  function arrive() {
    if (scrollY > 200) return;
    const intro = page.querySelector("h1"), y0 = intro.getBoundingClientRect().top + scrollY, start = performance.now();
    let last = null;
    arriving = true;
    const sweep = (now) => {
      if (!arriving) return;
      const p = Math.min(1, (now - start) / 1500), x = width * (0.98 - 0.46 * (1 - (1 - p) ** 2)), y = y0 + 30 + Math.sin(p * 5.5) * 70;
      if (last) stir(x, y, x - last.x, y - last.y, 0.34);
      last = { x, y };
      wake();
      if (p < 1) requestAnimationFrame(sweep);
    };
    requestAnimationFrame(sweep);
  }
  document.fonts.ready.then(() => { measure(); arrive(); });

  /* ---------- Getting around ---------- */

  // An in-page link glides there behind a brush, slowly enough to watch the paint
  // go down. Any input of the reader's own wins.
  let trip = 0;
  function travel(target) {
    if (stale) measure();
    arriving = false;
    touched = false; // the tap on the link is over, and this scroll has its own brush
    lifted = true;
    pointer.inside = false;
    const id = ++trip, from = scrollY, margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const to = Math.max(0, Math.min(root.scrollHeight - innerHeight, target.getBoundingClientRect().top + from - margin)), way = to - from;
    if (Math.abs(way) < 4) { putDown(); return; }
    const time = Math.min(3200, 900 + Math.abs(way) * 0.42), turns = Math.max(1, Math.round(Math.abs(way) / 1300)), start = performance.now();
    let last = null;
    const go = (now) => {
      if (id !== trip) return;
      const p = Math.min(1, (now - start) / time), eased = (1 - Math.cos(p * Math.PI)) / 2;
      scrollTo(0, from + way * eased);
      const x = width * (0.5 + 0.4 * Math.sin(eased * Math.PI * turns + 0.4)), y = from + way * eased + height * (way > 0 ? 0.62 : 0.38);
      if (last) {
        const dx = x - last.x, dy = y - last.y, count = Math.min(80, Math.ceil(Math.hypot(dx, dy) / 12));
        for (let i = 1; i <= count; i++) stir(last.x + (dx * i) / count, last.y + (dy * i) / count, dx * 0.4, dy * 0.4);
      }
      last = { x, y };
      wake();
      draw(); // the page just moved, and this frame's paint was placed before it did
      if (p < 1) requestAnimationFrame(go);
      else putDown();
    };
    requestAnimationFrame(go);
  }
  for (const type of ["wheel", "touchstart", "keydown"]) addEventListener(type, () => { trip++; if (lifted) putDown(); touched = type === "touchstart"; reached = scrollY; }, { passive: true });
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.pathname !== location.pathname || link.origin !== location.origin || !link.hash) return;
    const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!target) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    // Keyboard and screen reader users carry on from where the link leads.
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    travel(target);
  });
}
