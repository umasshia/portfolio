// The two Akvar boxes (components/AkvarBoxes.astro): talk into one, hear the other.
const figure = document.querySelector(".akvar")?.closest("figure");
if (figure) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const boxes = [...figure.querySelectorAll(".akvar-box")];
  const rings = boxes.map((box) => [...box.querySelectorAll("circle")]);
  const LIGHTS = rings[0].length;
  const caption = figure.querySelector("figcaption");
  const resting = caption.textContent;
  const say = figure.dataset; // the page's language, from src/i18n/

  // Sized for the screen's pixels and wiped, ready to draw on.
  function sheet(canvas) {
    const scale = Math.min(2, devicePixelRatio || 1), pen = canvas.getContext("2d");
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    }
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.clearRect(0, 0, width, height);
    return { pen, width, height };
  }

  /* ---------- The rings: someone is here ---------- */

  const area = figure.querySelector(".akvar");
  let lit = 0, here = false, ringTimer = 0;
  function count() {
    ringTimer = 0;
    if (here === (lit === LIGHTS) && (here || !lit)) return;
    if (here) lit++; else lit--;
    for (const ring of rings) ring.forEach((light, n) => light.classList.toggle("on", n < lit));
    ringTimer = setTimeout(count, calm ? 0 : 75);
  }
  function presence(value) {
    here = value;
    if (!ringTimer) count();
  }
  area.addEventListener("pointerenter", () => presence(true));
  area.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse") presence(false); });
  area.addEventListener("focusin", () => presence(true));
  area.addEventListener("focusout", () => { if (!area.matches(":hover")) presence(false); });
  // Without a pointer to come near with, being on screen counts.
  if (matchMedia("(hover: none)").matches) new IntersectionObserver(([entry]) => presence(entry.isIntersecting), { threshold: 0.6 }).observe(area);
  // With one, the last press or movement decides: a lifted finger is still here
  // until something points elsewhere. Not pointerover, which Chrome also sends for
  // a resting mouse when the lights change.
  else for (const type of ["pointerdown", "pointermove"]) addEventListener(type, (event) => {
    if (area.contains(event.target)) presence(true);
    else if (!area.querySelector(":focus-visible")) presence(false);
  });

  /* ---------- Talking ---------- */

  const LONGEST = 10000; // ms, the same limit as the real boxes
  const talk = figure.querySelector(".akvar-talk");
  let audio = null, mic = null, micTimer = 0, recording = null, playing = null;

  function meter(node) {
    const analyser = audio.createAnalyser(), samples = new Float32Array(512);
    analyser.fftSize = 512;
    node.connect(analyser);
    let level = 0;
    return { analyser, read() {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      return level = Math.max(Math.min(1, Math.sqrt(sum / samples.length) * 6), level * 0.87);
    } };
  }

  // A few small wavy lines from the speaker in the box's side.
  function squiggle(to, level, time) {
    const { pen } = sheet(talk);
    if (level < 0.03 || calm) return;
    const room = talk.getBoundingClientRect(), box = boxes[to].getBoundingClientRect(), way = to ? -1 : 1, [sx, sy] = boxes[to].dataset.speaker.split(",").map(Number);
    const x0 = box.left - room.left + box.width * sx, y0 = box.top - room.top + box.height * sy, size = Math.min(1, box.width / 300);
    pen.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--fg");
    pen.lineWidth = 2 * Math.max(0.75, size);
    pen.lineCap = pen.lineJoin = "round";
    for (let line = -1; line <= 1; line++) {
      const angle = line * 0.3, reach = 54 * size * (0.55 + level * 0.45) * (1 - Math.abs(line) * 0.2);
      pen.beginPath();
      for (let s = 0; s <= reach; s += 2) {
        const sway = Math.sin((s * 0.17) / size - time * 0.009 + line * 1.7) * (1.5 + level * 3) * size * Math.sin(Math.PI * Math.min(1, (s / reach) * 1.15 + 0.08));
        const x = x0 + way * (box.width * 0.13 + s * Math.cos(angle) - sway * Math.sin(angle)), y = y0 + s * Math.sin(angle) + sway * Math.cos(angle) + line * 14 * size;
        if (s) pen.lineTo(x, y); else pen.moveTo(x, y);
      }
      pen.stroke();
    }
  }

  // The microphone closes itself soon after the last message.
  function closeMic() {
    mic?.getTracks().forEach((track) => track.stop());
    mic = null;
  }
  async function openMic() {
    clearTimeout(micTimer);
    if (!mic) mic = await navigator.mediaDevices.getUserMedia({ audio: true });
  }

  // Cut the silence before the first word and after the last, as the boxes do.
  function trim(buffer) {
    const data = buffer.getChannelData(0), quiet = 0.012, pad = buffer.sampleRate * 0.12;
    let from = 0, to = data.length - 1;
    while (from < to && Math.abs(data[from]) < quiet) from++;
    while (to > from && Math.abs(data[to]) < quiet) to--;
    from = Math.max(0, from - pad);
    return { from: from / buffer.sampleRate, length: Math.min(data.length, to + pad) / buffer.sampleRate - from / buffer.sampleRate };
  }

  function play(to, buffer) {
    const { from, length } = trim(buffer);
    if (length < 0.35) { caption.textContent = say.sayMissed; return; }
    const source = audio.createBufferSource(), side = audio.createStereoPanner(), gauge = meter(source);
    source.buffer = buffer;
    side.pan.value = to ? 1 : -1; // the left box is the left speaker, the right box the right
    source.connect(side).connect(audio.destination);
    playing = source;
    const follow = () => {
      if (playing !== source) return;
      const level = gauge.read();
      squiggle(to, level, performance.now());
      requestAnimationFrame(follow);
    };
    source.onended = () => { if (playing === source) { playing = null; sheet(talk); caption.textContent = resting; } };
    source.start(0, from, length);
    caption.textContent = say.sayArrived;
    follow();
  }

  async function start(from) {
    if (recording) return;
    const session = recording = { from, recorder: null, over: false };
    const button = boxes[from].querySelector(".akvar-button");
    playing?.stop();
    playing = null;
    sheet(talk);
    button.setAttribute("aria-pressed", "true");
    const asked = performance.now(), fresh = !mic;
    try {
      audio ??= new AudioContext();
      audio.resume(); // not waited for: by touch it may settle only when the finger lifts
      await openMic();
    } catch {
      recording = null;
      button.setAttribute("aria-pressed", "false");
      caption.textContent = say.sayMic;
      return;
    }
    // Answering the browser's question takes the finger off the button.
    if (session.over || (fresh && performance.now() - asked > 700)) {
      recording = null;
      button.setAttribute("aria-pressed", "false");
      caption.textContent = say.sayReady;
      micTimer = setTimeout(closeMic, 30000);
      return;
    }
    const pieces = [];
    const recorder = session.recorder = new MediaRecorder(mic);
    recorder.ondataavailable = (event) => pieces.push(event.data);
    recorder.onstop = async () => {
      micTimer = setTimeout(closeMic, 30000);
      recording = null;
      try { play(1 - from, await audio.decodeAudioData(await new Blob(pieces, { type: recorder.mimeType }).arrayBuffer())); }
      catch { caption.textContent = resting; }
    };
    recorder.start();
    caption.textContent = say.sayListening;
    setTimeout(() => stop(session), LONGEST);
  }
  function stop(session = recording) {
    if (!session || session.over) return;
    session.over = true;
    boxes[session.from].querySelector(".akvar-button").setAttribute("aria-pressed", "false");
    if (session.recorder?.state === "recording") session.recorder.stop();
  }

  boxes.forEach((box, i) => {
    const button = box.querySelector(".akvar-button");
    button.addEventListener("pointerdown", (event) => { if (!event.button) start(i); });
    // A long press on phones: no selecting, no menu. Pointer events still come.
    button.addEventListener("touchstart", (event) => event.preventDefault());
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    button.addEventListener("keydown", (event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat) { event.preventDefault(); start(i); } });
    button.addEventListener("keyup", (event) => { if (event.key === " " || event.key === "Enter") stop(); });
    // Only its own message: pressing the other button blurs this one.
    button.addEventListener("blur", () => { if (recording?.from === i) stop(); });
  });
  // Lifting a finger is the first moment a browser lets a touch start sound.
  addEventListener("pointerup", () => { audio?.resume(); stop(); });
  addEventListener("pointercancel", () => stop());
  addEventListener("pagehide", closeMic);
}
