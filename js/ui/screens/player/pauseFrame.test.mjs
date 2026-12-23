import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import * as policy from "./pauseFramePolicy.js";

const FILES = {
  19: "playerScreenMethods-19-refresh-loading-overlay-progress.js",
  20: "playerScreenMethods-20-sync-native-paused-state-for-pause-overlay.js",
  29: "playerScreenMethods-29-sync-post-play-player-surface.js",
  30: "playerScreenMethods-30-schedule-buffering-spinner-refresh.js",
  70: "playerScreenMethods-70-on-pointer-activate.js",
  71: "playerScreenMethods-71-on-key-down.js"
};
const stripModule = (source) =>
  source.replace(/^import [\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, "").replace(/^export /gm, "");
const sources = Object.fromEntries(
  await Promise.all(
    Object.entries(FILES).map(async ([id, file]) => [
      id,
      await readFile(new URL(`./${file}`, import.meta.url), "utf8")
    ])
  )
);

const [OK, UP, DOWN] = [13, 38, 40];

function player(overrides = {}) {
  let now = 1_000_000;
  let nextId = 1;
  const timers = new Map();
  const clock = {
    setTimeout: (fn, delay = 0) => (timers.set(nextId, { fn, at: now + delay }), nextId++),
    clearTimeout: (id) => timers.delete(id),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers]
          .filter(([, timer]) => timer.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    }
  };
  class FakeDate extends Date {
    static now() {
      return now;
    }
  }
  const sandbox = {
    ...policy,
    isPausedByViewer: policy.isPausedByViewer,
    isDismissRightAfterPauseClear: (screen) => policy.isDismissRightAfterPauseClear(screen, now),
    internals: {
      PlayerController: { getPlaybackReadyState: () => 4 },
      PlayerSettingsStore: { getSnapshot: () => ({}) },
      Router: {},
      isBackEvent: () => false,
      isSelectKeyCode: (code) => code === OK
    },
    CONTROLS_HIDE_TRANSITION_MS: 200,
    syncHtmlSubtitleClearance() {},
    isStreamInfoKey: () => false,
    document: { activeElement: null },
    console,
    Date: FakeDate,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout
  };
  vm.createContext(sandbox);
  const methods = {};
  for (const [id, source] of Object.entries(sources)) {
    vm.runInContext(
      `(() => {${stripModule(source)}\nglobalThis.__factory = createPlayerScreenMethods${id};})()`,
      sandbox
    );
    Object.assign(methods, sandbox.__factory());
  }
  const screen = Object.assign(methods, {
    uiRefs: { controlsOverlay: { classList: { toggle() {}, contains: () => false } } },
    paused: true,
    controlsVisible: false,
    controlFocusZone: "buttons",
    seekPreviewSeconds: null,
    exits: 0,
    renderPauseOverlay() {},
    renderSeekOverlay() {},
    syncPlayerOverlayLayoutState() {},
    updateSkipIntroCountdown() {},
    renderSkipIntroButton() {},
    renderControlButtons() {},
    renderNextEpisodeCard() {},
    focusFirstControl() {},
    focusPlayerRootForHiddenControls() {},
    isExternalFrameMode: () => false,
    isDialogOpen: () => false,
    isNextEpisodeCardVisible: () => false,
    isNextEpisodeCardFocusable: () => false,
    isSkipIntroButtonFocusable: () => false,
    isStartupErrorVisible: () => false,
    isPostPlayVisible: () => false,
    isLivePlayback: () => false,
    resolveMediaAction: () => null,
    getPostPlayState: () => ({}),
    pauseOverlayDelayMs: 30000,
    navigateBackToStreamScreen() {
      this.exits += 1;
      return true;
    },
    ...overrides
  });
  const press = (keyCode, repeat = false) => screen.onKeyDown({ keyCode, repeat });
  // What togglePauseLocally does when the viewer pauses.
  screen.setControlsVisible(true);
  if (screen.paused) screen.schedulePauseOverlay();
  const shown = () =>
    screen.pauseOverlayVisible ? "details" : screen.controlsVisible ? "controls" : "clear";
  return { screen, clock, press, shown };
}

test("a paused frame clears after 5 s and the details wait for 30 s", () => {
  const { clock, shown } = player();
  clock.advance(4900);
  assert.equal(shown(), "controls");
  clock.advance(200);
  assert.equal(shown(), "clear");
  clock.advance(24000);
  assert.equal(shown(), "clear");
  clock.advance(1000);
  assert.equal(shown(), "details");
});

test("Down clears the controls or the details and holds the frame", async () => {
  for (const wait of [1000, 31000]) {
    const { clock, press, shown } = player();
    clock.advance(wait);
    await press(DOWN);
    assert.equal(shown(), "clear");
    clock.advance(120000);
    assert.equal(shown(), "clear");
    await press(DOWN);
    assert.equal(shown(), "controls");
    clock.advance(31000);
    assert.equal(shown(), "details");
  }
});

test("Down held, or pressed just as the controls fade, still leaves a clear frame", async () => {
  const held = player();
  await held.press(DOWN);
  for (let i = 0; i < 5; i += 1) await held.press(DOWN, true);
  assert.equal(held.shown(), "clear");
  const late = player();
  late.clock.advance(5300);
  await late.press(DOWN);
  late.clock.advance(60000);
  assert.equal(late.shown(), "clear");
  const later = player();
  later.clock.advance(8000);
  await later.press(DOWN);
  assert.equal(later.shown(), "controls");
});

test("moving between the controls while paused keeps them up", async () => {
  const { clock, press, shown } = player({ moveControlFocus() {} });
  for (let i = 0; i < 4; i += 1) {
    clock.advance(3000);
    await press(39);
    assert.equal(shown(), "controls");
  }
  clock.advance(5100);
  assert.equal(shown(), "clear");
});

test("any other key on the details screen brings the controls back", async () => {
  const { clock, press, shown } = player();
  clock.advance(31000);
  await press(UP);
  assert.equal(shown(), "controls");
});

test("Back leaves in one press while paused, from every pause state", async () => {
  for (const wait of [1000, 10000, 31000]) {
    const { screen, clock } = player({ activeSkipInterval: { startTime: 1 } });
    clock.advance(wait);
    screen.consumeBackRequest();
    assert.equal(screen.exits, 1);
  }
});

test("Back closes an open menu first, and hides the controls first while playing or buffering", () => {
  const menu = player({ audioDialogVisible: true, closeAudioDialog() {} }).screen;
  menu.consumeBackRequest();
  assert.equal(menu.exits, 0);
  for (const state of [{ paused: false }, { bufferingActive: true }]) {
    const { screen, shown } = player(state);
    screen.consumeBackRequest();
    assert.equal(screen.exits, 0);
    assert.equal(shown(), "clear");
    screen.consumeBackRequest();
    assert.equal(screen.exits, 1);
  }
});

test("while playing the controls still hide after 4.2 s and Down still hides them", async () => {
  const { screen, clock, press, shown } = player({ paused: false });
  clock.advance(4300);
  assert.equal(shown(), "clear");
  await press(DOWN);
  assert.equal(shown(), "controls");
  await press(DOWN);
  assert.equal(shown(), "clear");
  assert.equal(Boolean(screen.pauseFrameHeld), false);
});
