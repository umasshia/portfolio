// The nearest PolyNeon thread to a color, by Ptchwrk's rules: a port of find_best_polyneon in its
// extract_colors.py, held to it by tests/threads.test.js. No page here: the build uses it too.
import { polyneon } from "../data/polyneon.js";

const RAD = Math.PI / 180;
const linear = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const bend = (t) => (t > 0.008856 ? t ** (1 / 3) : 7.787 * t + 16 / 116);

/** CIELAB: a space where distance is close to how different two colors look. */
export function lab(red, green, blue) {
  const r = linear[red], g = linear[green], b = linear[blue];
  const x = bend((r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047);
  const y = bend(r * 0.2126729 + g * 0.7151522 + b * 0.072175);
  const z = bend((r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIEDE2000, which corrects CIELAB where the eye disagrees with it, mostly in the blues. */
export function difference([L1, a1, b1], [L2, a2, b2]) {
  const far = 25 ** 7, mean7 = ((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(mean7 / (mean7 + far)));
  const p1 = a1 * (1 + G), p2 = a2 * (1 + G), C1 = Math.hypot(p1, b1), C2 = Math.hypot(p2, b2);
  const h1 = (Math.atan2(b1, p1) / RAD + 360) % 360, h2 = (Math.atan2(b2, p2) / RAD + 360) % 360;
  let turn = 0, hue = h1 + h2;
  if (C1 * C2) {
    turn = h2 - h1;
    if (turn > 180) turn -= 360; else if (turn < -180) turn += 360;
    if (Math.abs(h1 - h2) <= 180) hue /= 2; else hue = (hue < 360 ? hue + 360 : hue - 360) / 2;
  }
  const L = (L1 + L2) / 2, C = (C1 + C2) / 2, C7 = C ** 7;
  const T = 1 - 0.17 * Math.cos((hue - 30) * RAD) + 0.24 * Math.cos(2 * hue * RAD) + 0.32 * Math.cos((3 * hue + 6) * RAD) - 0.2 * Math.cos((4 * hue - 63) * RAD);
  const dL = (L2 - L1) / (1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2));
  const dC = (C2 - C1) / (1 + 0.045 * C);
  const dH = (2 * Math.sqrt(C1 * C2) * Math.sin((turn / 2) * RAD)) / (1 + 0.015 * C * T);
  const twist = -2 * Math.sqrt(C7 / (C7 + far)) * Math.sin(60 * RAD * Math.exp(-(((hue - 275) / 25) ** 2)));
  return Math.sqrt(dL * dL + dC * dC + dH * dH + twist * dC * dH);
}

export const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };

const threads = polyneon.map(([code, name, hex]) => ({ code, name, hex, lab: lab(...rgbOf(hex)) }));
const PREFERRED = "1800"; // wins when two threads are exactly as near
const WHITE = "1802"; // the shop's thread for pure white, though 1804 is nearer

/** @param {string} hex such as "#1B2A4A" */
export function nearest(hex) {
  if (hex.toLowerCase() === "#ffffff") return { ...threads.find((t) => t.code === WHITE), difference: 0 };
  const target = lab(...rgbOf(hex));
  let best = null, least = Infinity;
  for (const thread of threads) {
    const d = difference(target, thread.lab);
    if (d < least || (d === least && thread.code === PREFERRED)) { best = thread; least = d; }
  }
  return { ...best, difference: least };
}
