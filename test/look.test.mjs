import assert from "node:assert/strict";
import { test } from "node:test";
import { alignRightEdge } from "../diagrams.mjs";
import { fontCssProblems, rewriteWeightRanges } from "../scripts/font-css.mjs";

const face = (weight) => `@font-face{font-family:"Inter-0f51";src:url("/a.woff2") format("woff2");font-weight:${weight};font-style:normal}`;

test("Blume's dotted weight ranges fail the check, and pass once the build rewrites them", () => {
  const page = `<style>${face("400..700")}${face("100..900")}${face("600")}</style><p>font-weight:400..700</p>`;
  const css = (html) => html.match(/<style>(.*)<\/style>/)[1];
  assert.equal(fontCssProblems(css(page)).length, 2);
  const rewritten = rewriteWeightRanges(page);
  assert.equal(rewritten, `<style>${face("400 700")}${face("100 900")}${face("600")}</style><p>font-weight:400..700</p>`);
  assert.deepEqual(fontCssProblems(css(rewritten)), []);
});

test("any other weight that browsers drop fails the check, and a rule outside @font-face is left alone", () => {
  for (const weight of ["400-700", "0", "400 1001", "400 500 600", "bolder", "heavy"]) assert.equal(fontCssProblems(face(weight)).length, 1, weight);
  for (const weight of ["1", "1000", "normal", "bold", "auto", "normal bold", "400  700"]) assert.deepEqual(fontCssProblems(face(weight)), [], weight);
  assert.deepEqual(fontCssProblems("b{font-weight:bolder}i{font-weight:var(--w)}"), []);
});

test("turning optical sizing off fails the check, inside a media query too", () => {
  assert.equal(fontCssProblems("body{font-optical-sizing:none}@media print{h1{font-optical-sizing: none !important}}").length, 2);
  assert.deepEqual(fontCssProblems("body{font-optical-sizing:auto}"), []);
});

test("rows a few characters short of a box's top edge are padded to it, and other lines stay as written", () => {
  const box = ["┌──────┐", "│ ab   │", "│ abc │", "│   │", "└──────┘", "│ x │ outside", "  │"].join("\n");
  assert.equal(alignRightEdge(box), ["┌──────┐", "│ ab   │", "│ abc  │", "│      │", "└──────┘", "│ x │ outside", "  │"].join("\n"));
  assert.equal(alignRightEdge("├── a\n│ b │\n"), "├── a\n│ b │\n");
});
