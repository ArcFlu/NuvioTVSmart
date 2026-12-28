import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The LG build is a custom one. Installing an official release from inside the app would replace it.

test("the startup update check stops on webOS before anything is requested", async () => {
  const source = await readFile(new URL("../../app.js", import.meta.url), "utf8");
  const body = source.slice(
    source.indexOf("async function checkForAppUpdateOnStartup()"),
    source.indexOf("async function checkRelease()")
  );
  const stop = body.search(/if \(Platform\.isWebOS\(\)\) \{\s*return;/);
  assert.ok(stop > 0);
  assert.ok(stop < body.indexOf("initUpdateController("));
  assert.ok(stop < body.indexOf("checkRelease("));
});

test("Settings offers no manual update check on webOS", async () => {
  const source = await readFile(
    new URL(
      "../../ui/screens/settings/settingsScreenMethods-12-render-trakt-stats-strip.js",
      import.meta.url
    ),
    "utf8"
  );
  assert.match(
    source,
    /Platform\.isWebOS\(\)\s*\? ""\s*: this\.renderActionRow\(\{\s*focusKey: "about:checkUpdates"/
  );
});
