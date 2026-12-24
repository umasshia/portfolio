// The red box that turns, and opens at the back (components/AkvarTurn.astro).
import { handle as places } from "../data/akvar-handle.js";

const stage = document.querySelector(".turn");
if (stage) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const figure = stage.closest("figure"), box = figure.querySelector(".turn-box"), pull = figure.querySelector(".turn-pull"), still = stage.querySelector("img");
  const canvas = stage.querySelector("canvas"), pen = canvas.getContext("2d"), { width, height } = canvas;
  const { label, front, side, backName } = stage.dataset;
  const POSES = Number(stage.dataset.poses), BACK = Number(stage.dataset.back);
  const TOP = 120, SHUT = 870; // the part of a turn photo the stage shows; its paper above and below is cut off
  const PER_POSE = 14; // px of dragging
  const FALL = 1500; // ms for the panel to go all the way by itself
  // The panel's steps: the closed box, then the opening's photos. The first step is a fade
  // that counts as 30 px of the panel's way.
  const handle = [[places[0][0], places[0][1] - 30], ...places], LAST = handle.length - 1;
  const OVER = 717; // the panel's place when it starts to fall past the box's foot

  /* ---------- Photos ---------- */

  // Both kinds: a photo that fails is forgotten, so the next time asks for it again.
  const name = (n) => `${String(n).padStart(2, "0")}.webp`;
  function album(count, load) {
    const photos = Array(count).fill(null);
    let loading = null;
    return { photos, whole: () => photos.every(Boolean), busy: () => !!loading, get() {
      loading ??= Promise.allSettled(photos.map(async (photo, n) => { photos[n] = photo ?? await load(n); })).then(() => { loading = null; });
      return loading;
    } };
  }
  const turn = album(POSES, async (n) => {
    const image = new Image();
    image.src = `/img/work/akvar-turn/${name(n)}`;
    await image.decode();
    return image;
  });
  // The opening was filmed from higher up. Its first photos are bent to match the turn's
  // back pose, less with each one, so the change of angle hides in the panel's fall.
  // They are unpacked before the panel moves, so no frame waits for one. That takes over
  // 100 MB, so away from the back only the files are kept.
  const files = [];
  const opening = album(places.length, async (n) => {
    if (!files[n]) {
      const answer = await fetch(`/img/work/akvar-open/${name(n)}`);
      if (!answer.ok) throw new Error(`${answer.status}`);
      files[n] = await answer.blob();
    }
    return createImageBitmap(files[n]);
  });
  let near = false; // the box is within a screen of the window
  const wanted = () => near && apart(pose, BACK) <= 4;
  async function unpack() {
    if (!opening.whole()) await opening.get();
    if (wanted()) draw(); else pack(); // turned away while they were loading
  }
  function pack() {
    if (wanted() || opening.busy() || frame || grip || waiting) return;
    opening.photos.forEach((photo, n) => { photo?.close(); opening.photos[n] = null; });
  }

  /* ---------- What is on the stage ---------- */

  let pose = 0;
  let at = 0; // how far the panel is down, in steps: 0 shut, LAST open
  let open = false; // where it is, or is going when let go
  let waiting = 0, frame = 0;

  // Between two photos the panel is between its two places.
  function spot(n) {
    const a = handle[Math.floor(n)], b = handle[Math.ceil(n)], part = n % 1;
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  }
  function draw() {
    const [x, y] = spot(at);
    stage.style.aspectRatio = `${width} / ${SHUT + (height - SHUT) * Math.max(0, (y - OVER) / (handle[LAST][1] - OVER))}`; // room for it
    pull.style.left = `${(x / width) * 100}%`;
    pull.style.top = `${(y / width) * canvas.clientWidth}px`;
    const n = Math.floor(at);
    let part = at - n;
    if (grip) part = Math.min(1, Math.max(0, (part - 0.35) / 0.3)); // a panel held still between two photos shows less of both
    const shown = [[n, 1 - part], [n + 1, part]].filter(([, share]) => share > 0).map(([step, share]) => [step ? opening.photos[step - 1] : turn.photos[pose], step ? 0 : -TOP, share]);
    if (!shown.every(([photo]) => photo)) return; // one that did not load: the last picture stays
    pen.clearRect(0, 0, width, height);
    // Added up, not laid over each other, or the box would be a little see-through between two photos.
    shown.forEach(([photo, top, share], i) => {
      pen.globalAlpha = share;
      pen.globalCompositeOperation = i ? "lighter" : "source-over";
      pen.drawImage(photo, 0, top);
    });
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
    const rests = pose === BACK && !frame && !grip?.pulled; // no arrow while the panel moves
    stage.classList.toggle("shut", rests && at === 0);
    stage.classList.toggle("opened", rests && at === LAST);
    pull.setAttribute("aria-label", open ? pull.dataset.close : pull.dataset.open);
  }
  function show(next) {
    pose = ((next % POSES) + POSES) % POSES;
    if (wanted()) unpack(); else pack();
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
    if (!frame) pack(); // it may have left the window on the way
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
    if (waiting) return; // the first press is still waiting for the photos
    const to = !open;
    if (!opening.whole()) {
      waiting++;
      tell();
      await unpack();
      waiting--;
    }
    if (!to || (opening.whole() && pose === BACK)) go(to); else tell(); // shut it can always be
    pack(); // turned or scrolled away while the photos were loading
  }
  // The panel stays under the hand: which `at` puts it `px` lower than at `from`?
  const pulled = (from, px) => reach(spot(from)[1] + (px / canvas.clientWidth) * width);

  /* ---------- The hand ---------- */

  let grip = null, tap = false; // tap: the last press neither moved nor caught the panel
  function take(event) {
    if (event.button || grip || !stage.hasAttribute("role")) return; // a second finger does nothing
    const caught = frame > 0; // the panel was moving by itself: it stops under the hand
    if (caught) { hold(); tell(); }
    // A browser holds back a finger's first few pixels, so a touch counts from its first move.
    const touch = event.pointerType === "touch";
    grip = { id: event.pointerId, x: touch ? null : event.clientX, y: touch ? null : event.clientY, x0: event.clientX, y0: event.clientY, pose, at, caught, way: null, pulled: false };
    tap = !caught;
    box.setPointerCapture(event.pointerId);
  }
  function move(event) {
    if (grip?.id !== event.pointerId) return;
    if (!grip.way) {
      const across = Math.abs(event.clientX - grip.x0), down = Math.abs(event.clientY - grip.y0);
      if (Math.max(across, down) < 5) return;
      grip.way = down > across && pose === BACK ? "pull" : "turn";
      tap = false;
    }
    grip.x ??= event.clientX;
    grip.y ??= event.clientY;
    if (grip.way === "turn") {
      if (fixed()) return;
      const next = (((grip.pose - Math.round((event.clientX - grip.x) / PER_POSE)) % POSES) + POSES) % POSES; // the face goes with the hand
      if (next !== pose) show(next);
    } else if (!opening.whole()) grip.y = event.clientY; // the pull counts from when there is something to show
    else {
      grip.pulled = true;
      at = pulled(grip.at, event.clientY - grip.y);
      draw();
      tell();
    }
  }
  function drop(event) {
    if (grip?.id !== event.pointerId) return;
    const { way, caught, pulled: moved, at: from } = grip;
    grip = null;
    if (event.type !== "pointerup") { if (caught || moved) go(open); } // the browser took the finger, to scroll: nobody let go
    else if (moved) {
      const down = (spot(at)[1] - handle[0][1]) / (handle[LAST][1] - handle[0][1]);
      // Caught on its way, it goes where the hand was taking it. From rest, a fifth of the way is enough to mean it.
      go(caught && at !== from ? at > from : open ? down > 0.8 : down > 0.2, true);
    } else if (caught) go(open); // only held: it goes on
    // Let go next to the back, and it settles there.
    if (way === "turn" && !fixed() && apart(pose, BACK) === 1) show(BACK);
    pack();
  }
  box.addEventListener("pointerdown", take);
  box.addEventListener("pointermove", move);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) box.addEventListener(type, drop);
  // Safari has no pan-down (.turn.pullable in global.css) and would scroll the page
  // instead. So a pull down is kept from it here, decided once per touch as in move().
  // Pullable is asked at the start: the first move comes after move() has begun to pull.
  let pullable = false, ours = false, sure = false;
  stage.addEventListener("touchstart", (event) => {
    if (event.touches.length > 1) return;
    pullable = stage.classList.contains("pullable");
    ours = sure = false;
  }, { passive: true });
  stage.addEventListener("touchmove", (event) => {
    if (!sure && grip) {
      const [touch] = event.changedTouches, across = Math.abs(touch.clientX - grip.x0), down = touch.clientY - grip.y0;
      ours = pullable && down > across;
      sure = Math.max(across, Math.abs(down)) >= 5;
    }
    if (ours && event.cancelable) event.preventDefault();
  }, { passive: false });
  box.addEventListener("click", (event) => { if (pose === BACK && (!event.detail || tap)) toggle(); }); // detail is 0 from the keyboard
  stage.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const next = { ArrowRight: pose + 1, ArrowLeft: pose - 1, Home: 0 }[event.key];
    if (next !== undefined) { event.preventDefault(); if (!fixed()) show(next); }
    if (pose === BACK && event.key === (open ? "ArrowUp" : "ArrowDown")) { event.preventDefault(); toggle(); }
  });
  new ResizeObserver(() => { if (!canvas.hidden) draw(); }).observe(figure);

  /* ---------- Coming near ---------- */

  let setting = false;
  async function setUp() {
    if (setting || stage.hasAttribute("role")) return;
    setting = true;
    stage.setAttribute("aria-busy", "true");
    // Without its front photo the box stays the still one, with no controls, and asks again.
    for (let pause = 500; near; pause = Math.min(pause * 2, 30000)) {
      await turn.get();
      if (turn.photos[0]) break;
      await new Promise((ok) => setTimeout(ok, pause));
    }
    setting = false;
    if (!turn.photos[0]) { stage.removeAttribute("aria-busy"); return; }
    for (const [key, value] of [["role", "slider"], ["tabindex", 0], ["aria-label", label], ["aria-valuemin", 0], ["aria-valuemax", POSES - 1]]) stage.setAttribute(key, value);
    canvas.hidden = figure.querySelector("figcaption").hidden = false;
    still.hidden = true;
    draw();
    tell();
  }
  new IntersectionObserver((entries) => {
    near = entries.at(-1).isIntersecting; // the newest, if several came at once
    if (near) setUp();
    if (wanted()) unpack(); else pack();
  }, { rootMargin: "100% 0px" }).observe(stage);
}
