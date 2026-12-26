import { isDeviceLocalWatchId } from "../profile/syncLocalIds.js";
import { isServerContentId } from "../tracking/libraryEntryFilters.js";

const TITLE_TYPES = new Set(["movie", "series", "anime"]);
// "tv" is also used for live channels, so it only counts as a show with an episode.
const EPISODE_ONLY_TYPES = new Set(["tv", "show"]);

export function libraryItemFromPlayback(active) {
  const id = String(active?.itemId || "").trim();
  const title = String(active?.title || "").trim();
  // Media-server titles live in the server's own library ("srv1:" ids come from the Android app).
  if (!id || !title || isDeviceLocalWatchId(id) || isServerContentId(id)) return null;
  const type = String(active.itemType || "movie")
    .trim()
    .toLowerCase();
  const isEpisode = Number.isFinite(active.season) && Number.isFinite(active.episode);
  if (!TITLE_TYPES.has(type) && !(EPISODE_ONLY_TYPES.has(type) && isEpisode)) return null;
  return {
    itemId: id,
    itemType: active.itemType || "movie",
    title,
    imdbId: active.imdbId || (id.startsWith("tt") ? id : null),
    tmdbId: active.tmdbId || null,
    traktId: active.traktId || null,
    poster: active.poster || null,
    background: active.background || null
  };
}

/** Adds what is playing to the local library, once per playback. Never blocks or fails the progress save. */
export async function saveToLibraryOnPlay(active, session, loadLibrary) {
  const item = libraryItemFromPlayback(active);
  if (!item || session.libraryItemId === item.itemId) return false;
  session.libraryItemId = item.itemId;
  try {
    return await (await loadLibrary()).saveFromPlayback(item);
  } catch (error) {
    session.libraryItemId = null;
    console.warn("Library on play failed", error);
    return false;
  }
}
