import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeSubtitleMojibake } from "../js/core/player/subtitleMojibakeSanitizer.js";

test("repairs any double-encoded character", () => {
  assert.equal(sanitizeSubtitleMojibake("made in Italy\u00e2\u201d\u20ac"), "made in Italy\u2500");
  assert.equal(
    sanitizeSubtitleMojibake("\u00f0\u0178\u017d\u00a8 caf\u00c3\u00a9"),
    "\u{1f3a8} caf\u00e9"
  );
  assert.equal(sanitizeSubtitleMojibake("\u00e2\u2122\u00ab la \u00e2\u2122"), "\u266b la \u266a");
});

test("leaves accented text unchanged", () => {
  const clean = "ch\u00e2teau, \u00c9\u2026 voil\u00e0 \u00bb \u00e2g\u00e9";
  assert.equal(sanitizeSubtitleMojibake(clean), clean);
});
