import assert from "node:assert/strict";
import test from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear()
};

const { libraryItemFromPlayback, saveToLibraryOnPlay } = await import("./libraryOnPlay.js");
const { SavedLibraryStore } = await import("../../data/local/savedLibraryStore.js");
const { libraryRepository } = await import("../../data/repository/libraryRepository.js");
const internals = await import("../player/playerController.js");
const { createPlayerControllerMethods19 } =
  await import("../player/playerControllerMethods-19-pause.js");
const { createPlayerControllerMethods20 } =
  await import("../player/playerControllerMethods-20-flush-progress.js");

const show = {
  itemId: "tt1",
  itemType: "series",
  title: "Show",
  season: 1,
  episode: 2,
  poster: "p.jpg"
};
const library = async () => libraryRepository;
const saved = () => SavedLibraryStore.listForProfile("1").map((item) => item.contentId);

function reset() {
  storage.clear();
  SavedLibraryStore.replaceAll([]);
}

test("a played show is added once, not once per episode", async () => {
  reset();
  assert.equal(await saveToLibraryOnPlay(show, {}, library), true);
  assert.equal(await saveToLibraryOnPlay({ ...show, episode: 3 }, {}, library), false);
  assert.deepEqual(saved(), ["tt1"]);
  assert.equal(SavedLibraryStore.findByContentId("tt1", "1").title, "Show");
});

test("removing the show during playback is not undone by the next progress save", async () => {
  reset();
  const session = {};
  await saveToLibraryOnPlay(show, session, library);
  SavedLibraryStore.remove("tt1", "1");
  await saveToLibraryOnPlay(show, session, library);
  assert.deepEqual(saved(), []);
});

test("nothing is written when a tracker is the library source", async () => {
  reset();
  const original = libraryRepository.getSourceMode;
  libraryRepository.getSourceMode = async () => "trakt";
  try {
    assert.equal(await saveToLibraryOnPlay(show, {}, library), false);
  } finally {
    libraryRepository.getSourceMode = original;
  }
  assert.deepEqual(saved(), []);
});

test("channels, cloud files, server items and untitled items are skipped", () => {
  assert.equal(
    libraryItemFromPlayback({
      itemId: "ch1",
      itemType: "tv",
      title: "News",
      season: null,
      episode: null
    }),
    null
  );
  assert.equal(libraryItemFromPlayback({ ...show, itemType: "channel" }), null);
  assert.equal(libraryItemFromPlayback({ ...show, itemType: "cloud" }), null);
  assert.equal(libraryItemFromPlayback({ ...show, itemId: "server:a:b" }), null);
  assert.equal(libraryItemFromPlayback({ ...show, itemId: "srv1:a:b" }), null);
  assert.equal(libraryItemFromPlayback({ ...show, title: null }), null);
  assert.equal(libraryItemFromPlayback({ ...show, itemType: "tv" }).itemId, "tt1");
  assert.equal(
    libraryItemFromPlayback({ itemId: "tt2", itemType: "movie", title: "Film" }).imdbId,
    "tt2"
  );
});

test("a library failure is swallowed and retried on the next save", async () => {
  const session = {};
  const broken = async () => ({ saveFromPlayback: async () => Promise.reject(new Error("full")) });
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await saveToLibraryOnPlay(show, session, broken), false);
  } finally {
    console.warn = warn;
  }
  reset();
  assert.equal(await saveToLibraryOnPlay(show, session, library), true);
});

test("the player's progress save reaches the library", async () => {
  reset();
  internals.watchProgressRepository.saveProgress = async () => {};
  const player = {
    ...createPlayerControllerMethods19(),
    ...createPlayerControllerMethods20(),
    currentItemId: "tt9",
    currentItemType: "movie",
    currentItemTitle: "Film"
  };
  await player.flushProgress(300000, 1000000, false, null, {
    allowCloudSync: false,
    syncRemote: false
  });
  for (let i = 0; i < 50 && !saved().length; i += 1)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(saved(), ["tt9"]);
});
