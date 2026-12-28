import assert from "node:assert/strict";
import test from "node:test";
import { shouldHideEpisodeDescription } from "./episodeDescriptionSpoiler.js";

const hidden = (overrides) =>
  shouldHideEpisodeDescription({
    description: "Plot",
    blurUnwatched: true,
    watched: false,
    current: false,
    revealed: false,
    ...overrides
  });

test("only the description of an episode still ahead is hidden", () => {
  assert.equal(hidden(), true);
  assert.equal(hidden({ watched: true }), false);
  assert.equal(hidden({ current: true }), false);
  assert.equal(hidden({ revealed: true }), false);
});

test("nothing is hidden when the setting is off or there is no description", () => {
  assert.equal(hidden({ blurUnwatched: false }), false);
  assert.equal(hidden({ description: " " }), false);
  assert.equal(hidden({ description: null }), false);
});
