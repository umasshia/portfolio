import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { polyneon } from "../src/data/polyneon.js";
import { nearest } from "../src/scripts/threads.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const { cases } = JSON.parse(read("polyneon-cases.json"));

// The cases are Ptchwrk's own answers, written by tools/polyneon.py.
test("every case has the thread and difference of Ptchwrk", () => {
  const asked = new Set(cases.map(([hex]) => hex));
  assert.ok(cases.length >= 713, `only ${cases.length} cases`);
  assert.ok(polyneon.every(([, , hex]) => asked.has(hex)), "a thread's own color is not among the cases");
  for (const [hex, code, difference] of cases) {
    const match = nearest(hex);
    assert.equal(match.code, code, hex);
    // Ptchwrk rounds to one decimal.
    assert.ok(Math.abs(match.difference - difference) <= 0.0500001, `${hex}: ${match.difference} for ${difference}`);
  }
});

test("the badge, white and almost white", () => {
  const fills = [...read("../public/img/stitch-badge.svg").matchAll(/fill="(#\w{6})"/g)].map((m) => m[1]);
  assert.deepEqual(fills.map((hex) => nearest(hex).code), ["1966", "1949", "1965", "1949", "1685"]);
  assert.deepEqual(["#FFFFFF", "#ffffff", "#FFFFFE"].map((hex) => nearest(hex).code), ["1802", "1802", "1804"]);
});
