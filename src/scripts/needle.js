// The head of the machine over the patch (drawn in components/StitchIt.astro): how it goes up and down, its thread and its shadow.
// The needle goes into the cloth at 0,0 of the drawing, and up is negative.

const TRAVEL = 30, LIFT = 5; // how far up the needle goes, and the ring

/** @param {SVGSVGElement} svg as large as the patch */
export function needle(svg) {
  const head = svg.querySelector(".stitch-head"), shade = svg.querySelector(".stitch-shade"), threads = svg.querySelectorAll(".stitch-tail");
  const rising = svg.querySelectorAll(".stitch-bar"), ring = svg.querySelectorAll(".stitch-ring");
  const shift = (parts, y) => { for (const part of parts) part.setAttribute("transform", `translate(0 ${(-y).toFixed(2)})`); };
  /**
   * `x`, `y`: where it is on a patch `size` px wide. `up` 0 to 1: the needle deep in the cloth, or at the top.
   * `away` 0 to 1: how far the whole head has been pulled out of the picture. `hex`: the thread.
   */
  return ({ x, y, size, up, away, hex }) => {
    const scale = 0.8 * Math.min(1.05, Math.max(0.7, size / 540)), gone = (away * size * 1.1) / scale;
    const high = up * TRAVEL + gone, low = Math.max(0, (up - 0.4) / 0.6) * LIFT + gone; // the ring holds the cloth until the needle is out
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    head.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(3)})`);
    shift(rising, high);
    shift(ring, low);
    // To the lower right, as under the stitches. It draws together and darkens as the ring comes down.
    const shadow = { cx: 3 + low * 0.55, cy: 3 + low * 0.8, rx: 19 + low * 0.5, ry: 9.5 + low * 0.4, opacity: Math.max(0, 1 - low * 0.045) };
    for (const [name, value] of Object.entries(shadow)) shade.setAttribute(name, value.toFixed(2));
    // The thread comes from above, through the loop, down the needle, through its eye and into the last stitch.
    const loop = -91 - high, eye = -1.5 - high, slack = 3 + up * 4;
    const way = [`M-6 ${-2000 - high}L-6 ${loop - 60}C-9 ${loop - 30} -9 ${loop - 8} -4 ${loop}C-1 ${loop + 14} .4 ${eye - 40} .3 ${Math.min(0, eye)}`];
    if (eye < -2 && !away) way.push(`C${slack} ${eye + 3} ${slack * 0.8} -3 0 0`);
    for (const thread of threads) thread.setAttribute("d", way.join(""));
    threads[1].setAttribute("stroke", hex);
  };
}
