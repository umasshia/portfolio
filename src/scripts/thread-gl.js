// Draws stitches with WebGL2. Each is one small rectangle, and what it looks like is worked out for every pixel:
// a loose bundle of fibers, thick in the middle, dark where it goes into the cloth, with a glint of its own.

/** Room around the picture, both sides together, in its pixels: for thread that reaches over the edge, and its shadow. */
export const ROOM = 16;
const CLOTH = [0.93, 0.915, 0.87];
const AT_ONCE = 2500; // stitches a frame: a whole patch in one held up the page for 0.2 s without a graphics card
const FIELDS = [["a", 2], ["b", 2], ["color", 3], ["kind", 1], ["shade", 1]], WIDE = 9; // what the card gets for each stitch, in numbers

const THREAD = [`#version 300 es
in vec2 a, b; in vec3 color; in float kind, shade;
uniform vec2 size; uniform float side, head, spread, first;
out vec2 at; flat out float len, sort, seed; flat out vec2 dir; flat out vec3 tint;
void main() {
  // The stitches up to \`head\` are begun, and each takes as long as \`spread\` others to reach its full length.
  float id = float(gl_InstanceID) + first, grown = clamp((head - id) / spread, 0., 1.);
  if (grown <= 0.) { gl_Position = vec4(2., 2., 0., 1.); return; }
  grown = 1. - (1. - grown) * (1. - grown);
  vec2 d = b - a; float whole = max(length(d), .01); d /= whole;
  len = whole * grown; dir = d; sort = kind; tint = color; seed = shade;
  const float PAD = 4.; vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  at = vec2(mix(-PAD, len + PAD, corner.x), mix(-PAD, PAD, corner.y));
  vec2 q = a + d * at.x + vec2(-d.y, d.x) * at.y;
  gl_Position = vec4((q - size / 2.) / side * 2. * vec2(1., -1.), 0., 1.);
}`, `#version 300 es
precision highp float;
in vec2 at; flat in float len, sort, seed; flat in vec2 dir; flat in vec3 tint; out vec4 o;
uniform float px;
const vec2 SUN = vec2(-.421, -.607);
float far(vec2 p) { return length(vec2(max(max(-p.x, p.x - len), 0.), p.y)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  bool satin = sort > .5 && sort < 1.5, under = sort > 1.5;
  float s2 = hash(vec2(seed, 1.7)), s3 = hash(vec2(seed, 5.1));
  float along = clamp(at.x / max(len, .01), 0., 1.), swell = pow(sin(3.1416 * clamp(along, .03, .97)), .45);
  float wide = (satin ? 1.12 : 1.3) * (.9 + .25 * s2) * mix(.62, 1., swell);
  float body = 1. - smoothstep(wide - px * .6, wide + px * .6, far(at));
  vec2 away = vec2(dot(-SUN, dir), dot(-SUN, vec2(-dir.y, dir.x)) * .25) * (satin ? 1.6 : .8);
  float shadow = (satin ? .5 : .34) * (1. - smoothstep(wide * .5, wide * .5 + 1.9, far(at - away)));
  // Fibers run along the thread and break the light into streaks.
  float x = clamp(at.y / wide, -1., 1.);
  float hair = grain(vec2(at.x * .55 + seed * 91., x * 2.6 + s2 * 17.)), fine = grain(vec2(at.x * .3 + s3 * 50., x * 5. + seed * 40.));
  // Brightest where it lies across the light, whichever way it was sewn: the same shape has the same light all round.
  float facing = abs(dot(dir, normalize(SUN))), mid = along - (.5 + (s2 - .5) * .36), spot = exp(-mid * mid * (satin ? 9. : 15.));
  float glint = spot * (1. - x * x * .8) * smoothstep(.3, .85, hair * .65 + fine * .45) * mix(1., .55, facing) * (.35 + s3);
  float lit = (1. - .55 * (1. - swell) - .22 * x * x - .2 * (1. - spot) * (1. - hair)) * (.8 + .3 * seed);
  // Light goes through thread, so its shadows keep its color.
  float pale = min(tint.r, min(tint.g, tint.b)), bright = max(tint.r, max(tint.g, tint.b));
  vec3 deep = (tint * tint * .55 + tint * .12) * mix(1., .72, pale), c = mix(deep, tint * 1.06, clamp(lit, 0., 1.));
  c += (mix(tint, vec3(1.), .62) * mix(.42, 1., bright) + .05 - c * .55) * clamp(glint, 0., 1.) * .8;
  if (under) { c = mix(deep, tint, .25 + .2 * hair); shadow *= .5; }
  o = vec4(clamp(c, 0., 1.) * body + deep * .25 * shadow * (1. - body), body + shadow * (1. - body));
}`];

// Twill in the shape of the picture, and its shadow on the page.
const TWILL = [`#version 300 es
uniform vec2 size; uniform float side; out vec2 q;
void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * side - (side - size) / 2.; gl_Position = vec4((q - size / 2.) / side * 2. * vec2(1., -1.), 0., 1.); }`, `#version 300 es
precision highp float;
in vec2 q; uniform vec2 size; uniform sampler2D shape; uniform vec3 cloth; out vec4 o;
float on(vec2 p) { vec2 c = p / size; return any(lessThan(c, vec2(0.))) || any(greaterThan(c, vec2(1.))) ? 0. : texture(shape, c).r; }
void main() {
  float near = on(q), under = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * .5236; near = max(near, on(q + 2. * vec2(cos(a), sin(a)))); }
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.4, r = sqrt(float(i) / 16.) * 4.; under += on(q - vec2(2.6, 3.8) + r * vec2(cos(a), sin(a))); }
  float inside = smoothstep(.3, .7, near), weave = .8 + .2 * sin(3.1416 * fract((q.x + q.y) / 5.)) * (.75 + .25 * sin(3.1416 * fract((q.x - q.y) / 3.6)));
  o = vec4(cloth * weave * inside, inside + (1. - inside) * .3 * under / 16.);
}`];

/** What the card gets: `data`, FIELDS for each stitch, and `mask`, where there is cloth. Made ahead and bit by bit, as in stitches.js: with the upload it would be one long task. */
export function* pack({ stitches, kinds, shades, runs, map }) {
  const data = new Float32Array(kinds.length * WIDE), mask = new Uint8Array(map.length);
  for (const { thread: { hex }, from, to } of runs) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    for (let n = from; n < to; n++) {
      if (!(n & 4095)) yield;
      const i = n * WIDE;
      for (let k = 0; k < 4; k++) data[i + k] = stitches[n * 4 + k];
      data[i + 4] = r; data[i + 5] = g; data[i + 6] = b; data[i + 7] = kinds[n]; data[i + 8] = shades[n];
    }
  }
  for (let i = 0; i < map.length; i++) { if (!(i & 65535)) yield; mask[i] = map[i] === 255 ? 0 : 255; }
  return { data, mask };
}

/** The drawing on a canvas, or null where there is no WebGL2. */
export function loom(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return null;
  let thread, twill, places, list, shape, layer, store, kept;
  let patch = null;
  let busy = null; // tells when the card has drawn the last large part
  let sound = null; // whether the shaders compiled, null until that is known

  function program(sources) {
    const made = gl.createProgram();
    for (const [i, source] of sources.entries()) {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    for (const [i, [name]] of FIELDS.entries()) gl.bindAttribLocation(made, i, name);
    gl.linkProgram(made);
    return { made, at: {} };
  }
  function use(one, numbers) {
    gl.useProgram(one.made);
    for (const [name, value] of Object.entries(numbers)) {
      const at = (one.at[name] ??= gl.getUniformLocation(one.made, name));
      if (Array.isArray(value)) gl[`uniform${value.length}fv`](at, value); else gl.uniform1f(at, value);
    }
  }

  /** Has the shaders ready before they are needed; the browser compiles them on the side. */
  function warm() {
    if (thread || gl.isContextLost()) return;
    thread = program(THREAD);
    twill = program(TWILL);
    places = gl.createVertexArray();
    list = gl.createBuffer();
    shape = gl.createTexture();
    layer = gl.createFramebuffer();
    store = gl.createRenderbuffer();
    kept = { to: 0, size: 0 };
  }

  function load(next) {
    patch = next;
    warm();
    if (gl.isContextLost()) return;
    const { data, mask, w, h } = patch;
    gl.bindBuffer(gl.ARRAY_BUFFER, list);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, shape);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
    for (const [name, value] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], gl[value]);
    kept.to = Infinity; // nothing kept is of this patch
  }

  /**
   * The stitches up to `head`, the last `spread` of them still growing, on a canvas `W` wide.
   * False when there were too many for one frame: the canvas is as it was, and the next call goes on.
   * False too when a shader did not compile. Then `lost` says so.
   */
  function draw(W, head, spread) {
    if (!patch || gl.isContextLost()) return false;
    // Sent all at once, the parts would only wait in line, and the page with them.
    if (busy) {
      if (gl.getSyncParameter(busy, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
      gl.deleteSync(busy);
      busy = null;
    }
    // Asked here and not in `warm`: by now the browser has had time to compile them.
    sound ??= [thread, twill].every(({ made }) => gl.getProgramParameter(made, gl.LINK_STATUS));
    if (!sound) return false;
    const { w, h, kinds } = patch, side = Math.max(w, h) + ROOM, all = Math.min(kinds.length, Math.ceil(head));
    // What is kept stays kept: when a color gathers speed, more stitches move at a time, but none starts again.
    const again = kept.size !== W || head < kept.to, still = Math.max(again ? 0 : kept.to, Math.min(kinds.length, Math.floor(head - spread)));
    const threads = (from, to, upTo) => {
      if (to <= from) return;
      use(thread, { size: [w, h], side, px: side / W, head: upTo, spread, first: from });
      gl.bindVertexArray(places);
      gl.bindBuffer(gl.ARRAY_BUFFER, list);
      let at = from * WIDE * 4;
      for (const [i, [, many]] of FIELDS.entries()) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, many, gl.FLOAT, false, WIDE * 4, at);
        gl.vertexAttribDivisor(i, 1);
        at += many * 4;
      }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    };
    gl.viewport(0, 0, W, W);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // What lies still is kept as a picture, so a frame costs only the stitches that move.
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer);
    if (again) {
      if (kept.size !== W) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, store);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, W);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      use(twill, { size: [w, h], side, cloth: CLOTH });
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      kept = { to: 0, size: W };
    }
    const reached = Math.min(still, kept.to + AT_ONCE);
    threads(kept.to, reached, 1e9);
    const many = again || reached - kept.to > AT_ONCE / 4; // the cloth is a large part too
    kept.to = reached;
    if (many) { busy = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
    if (many || reached < still) return false;
    if (canvas.width !== W) canvas.width = canvas.height = W;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT); // or the browser may do it after the copy, with the first stitch, and wipe it
    gl.blitFramebuffer(0, 0, W, W, 0, 0, W, W, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    threads(still, all, head);
    return true;
  }

  return {
    warm, load, draw,
    /** There is nothing to draw with: the browser took the drawing away, or a shader did not compile. */
    get lost() { return sound === false || gl.isContextLost(); },
    /** After the browser took the drawing away and gave it back: everything on the card is gone. */
    renew() { thread = busy = sound = null; if (patch) load(patch); },
  };
}
