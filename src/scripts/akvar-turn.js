// The red box that turns, and opens at the back (components/AkvarTurn.astro).
import { handle } from "../data/akvar-handle.js";

const stage = document.querySelector(".turn");
if (stage) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const figure = stage.closest("figure"), pull = figure.querySelector(".turn-pull"), still = stage.querySelector("img");
  const canvas = stage.querySelector("canvas"), pen = canvas.getContext("2d"), { width, height } = canvas;
  const { label, front, side, backName } = stage.dataset;
  const POSES = Number(stage.dataset.poses), BACK = Number(stage.dataset.back), LAST = handle.length - 1;
  const TOP = 120, SHUT = 870; // the part of a turn photo the stage shows; its paper above and below is cut off
  const PER_POSE = 14; // px of dragging
  const FALL = 1500; // ms for the panel to go all the way by itself
  const OVER = 20; // the photo in which the panel starts to fall past the box's foot

  /* ---------- Photos ---------- */

  // A photo that fails is forgotten, so the next time asks for it again.
  const name = (n) => `${String(n).padStart(2, "0")}.webp`;
  function album(files) {
    const photos = files.map(() => null);
    const load = (n) => {
      const image = new Image();
      image.src = `/img/work/${files[n]}`;
      return image.decode().then(() => { photos[n] = image; });
    };
    let loading = null;
    return { photos, get() {
      loading ??= Promise.allSettled(photos.map((photo, n) => photo ?? load(n))).then(() => { loading = null; return photos.every(Boolean); });
      return loading;
    } };
  }
  // The opening was filmed from higher up. Its first photos are bent to match the turn's
  // back pose, less with each one, so the change of angle hides in the panel's fall.
  const turn = album(Array.from({ length: POSES }, (_, n) => `akvar-turn/${name(n)}`));
  const opening = album(handle.map((_, n) => `akvar-open/${name(n)}`));

  /* ---------- What is on the stage ---------- */

  let pose = 0;
  let at = 0; // how far the panel is down, in opening photos: 0 shut, LAST open
  let open = false; // where it is, or is going when let go
  let waiting = 0, frame = 0;

  // Between two photos the arrow is between its two places.
  function spot(n) {
    const a = handle[Math.floor(n)], b = handle[Math.ceil(n)], part = n % 1;
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  }
  function draw() {
    const photo = at > 0 ? opening.photos[Math.round(at)] : turn.photos[pose];
    stage.style.aspectRatio = `${width} / ${SHUT + (height - SHUT) * Math.max(0, (at - OVER) / (LAST - OVER))}`; // room for it
    const [x, y] = spot(at);
    pull.style.left = `${(x / width) * 100}%`;
    pull.style.top = `${(y / width) * canvas.clientWidth}px`;
    pull.classList.toggle("up", at > LAST - 5); // it points down until the panel is nearly flat
    if (!photo) return; // one that did not load: the last picture stays
    pen.clearRect(0, 0, width, height);
    pen.drawImage(photo, 0, at > 0 ? 0 : -TOP);
  }

  const apart = (a, b) => Math.min((a - b + POSES) % POSES, (b - a + POSES) % POSES);
  const fixed = () => open || at > 0; // no turning while the panel is down
  function tell() {
    stage.setAttribute("aria-valuenow", pose);
    stage.setAttribute("aria-valuetext", apart(pose, 0) <= 3 ? front : apart(pose, BACK) <= 3 ? backName : side);
    stage.setAttribute("aria-disabled", fixed());
    stage.setAttribute("aria-busy", waiting > 0 || frame > 0);
    stage.classList.toggle("pullable", pose === BACK && !fixed());
    pull.hidden = pose !== BACK;
    pull.classList.toggle("resting", at === 0);
    pull.setAttribute("aria-label", open ? pull.dataset.close : pull.dataset.open);
  }
  function show(next) {
    pose = ((next % POSES) + POSES) % POSES;
    if (apart(pose, BACK) <= 4) opening.get();
    if (!turn.photos[pose]) turn.get().then(draw);
    draw();
    tell();
  }

  /* ---------- The panel ---------- */

  // The photos are not evenly apart, so the panel is moved by distance, not by photo.
  function reach(y) {
    if (y <= handle[0][1]) return 0;
    if (y >= handle[LAST][1]) return LAST;
    const n = handle.findIndex((place) => place[1] > y);
    return n - 1 + (y - handle[n - 1][1]) / (handle[n][1] - handle[n - 1][1]);
  }
  let trip = null;
  function run(now) {
    // The first frame can be stamped a little before the press that asked for it.
    const part = Math.min(1, Math.max(0, now - trip.start) / trip.time);
    const eased = trip.thrown ? 1 - (1 - part) ** 2 : (1 - Math.cos(part * Math.PI)) / 2;
    at = part === 1 ? (open ? LAST : 0) : reach(trip.from + (trip.to - trip.from) * eased);
    frame = part === 1 ? 0 : requestAnimationFrame(run);
    draw();
    tell();
  }
  function go(value, thrown = false) { // thrown: already moving, let go by a hand
    open = value;
    hold();
    if (calm) at = open ? LAST : 0;
    const from = spot(at)[1], to = handle[open ? LAST : 0][1], way = Math.abs(to - from) / (handle[LAST][1] - handle[0][1]);
    if (at !== (open ? LAST : 0)) {
      trip = { from, to, thrown, start: performance.now(), time: Math.max(250, FALL * way) };
      frame = requestAnimationFrame(run);
    }
    draw();
    tell();
  }
  function hold() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  async function toggle() {
    if (open) { go(false); return; }
    if (waiting) return; // the first press is still waiting for the photos
    waiting++;
    tell();
    const ready = await opening.get();
    waiting--;
    if (ready && pose === BACK) go(true); else tell();
  }
  // The arrow stays under the hand: which `at` puts it `px` lower than at `from`?
  const pulled = (from, px) => reach(spot(from)[1] + (px / canvas.clientWidth) * width);

  /* ---------- The hand ---------- */

  let grip = null, pulledIt = false;
  function take(event) {
    if (event.button || !stage.hasAttribute("role")) return;
    pulledIt = false;
    const caught = frame > 0; // the panel was moving by itself: it stops under the hand
    if (caught) { hold(); tell(); }
    // A browser holds back a finger's first few pixels, so a touch counts from its first move.
    const touch = event.pointerType === "touch";
    grip = { id: event.pointerId, x: touch ? null : event.clientX, y: touch ? null : event.clientY, x0: event.clientX, y0: event.clientY, pose, at, caught, way: event.currentTarget === pull ? "pull" : null };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event) {
    if (grip?.id !== event.pointerId) return;
    if (!grip.way) {
      const across = Math.abs(event.clientX - grip.x0), down = Math.abs(event.clientY - grip.y0);
      if (Math.max(across, down) < 5) return;
      grip.way = down > across && pose === BACK ? "pull" : "turn";
    }
    grip.x ??= event.clientX;
    grip.y ??= event.clientY;
    if (grip.way === "turn") {
      if (fixed()) return;
      const next = (((grip.pose - Math.round((event.clientX - grip.x) / PER_POSE)) % POSES) + POSES) % POSES; // the face goes with the hand
      if (next !== pose) show(next);
    } else if (!opening.photos.every(Boolean)) grip.y = event.clientY; // the pull counts from when there is something to show
    else {
      if (!pulledIt && Math.abs(event.clientY - grip.y) < 4) return; // still a tap
      pulledIt = true;
      at = pulled(grip.at, event.clientY - grip.y);
      draw();
      tell();
    }
  }
  function drop(event) {
    if (grip?.id !== event.pointerId) return;
    const { way, caught, at: from } = grip;
    grip = null;
    if (way === "pull" && pulledIt) {
      const down = (spot(at)[1] - handle[0][1]) / (handle[LAST][1] - handle[0][1]);
      // Caught on its way, it goes where the hand was taking it. From rest, a fifth of the way is enough to mean it.
      go(caught && at !== from ? at > from : open ? down > 0.8 : down > 0.2, true);
    } else if (caught) go(open); // only held: it goes on
    // Let go next to the back, and it settles there.
    if (way === "turn" && !fixed() && apart(pose, BACK) === 1) show(BACK);
  }
  for (const part of [stage, pull]) {
    part.addEventListener("pointerdown", take);
    part.addEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel"]) part.addEventListener(type, drop);
  }
  pull.addEventListener("click", (event) => { if (!event.detail || !pulledIt) toggle(); }); // detail is 0 from the keyboard
  stage.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const next = { ArrowRight: pose + 1, ArrowLeft: pose - 1, Home: 0 }[event.key];
    if (next !== undefined) { event.preventDefault(); if (!fixed()) show(next); }
    if (pose === BACK && event.key === (open ? "ArrowUp" : "ArrowDown")) { event.preventDefault(); toggle(); }
  });
  new ResizeObserver(() => { if (!canvas.hidden) draw(); }).observe(figure);

  /* ---------- Coming near ---------- */

  new IntersectionObserver(async ([entry], watch) => {
    if (!entry.isIntersecting) return;
    watch.disconnect();
    stage.setAttribute("aria-busy", "true");
    await turn.get();
    if (!turn.photos[0]) { stage.removeAttribute("aria-busy"); return; } // the still photo stays, with no controls
    for (const [key, value] of [["role", "slider"], ["tabindex", 0], ["aria-label", label], ["aria-valuemin", 0], ["aria-valuemax", POSES - 1]]) stage.setAttribute(key, value);
    canvas.hidden = figure.querySelector("figcaption").hidden = false;
    still.hidden = true;
    draw();
    tell();
  }, { rootMargin: "100% 0px" }).observe(stage);
}
