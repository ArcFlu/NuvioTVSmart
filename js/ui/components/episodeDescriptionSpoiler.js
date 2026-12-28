/**
 * Whether an episode description is hidden as a spoiler: only episodes still ahead of the viewer.
 * Watched episodes, the one being watched or up next (current) and revealed ones stay readable.
 */
export function shouldHideEpisodeDescription({
  description,
  blurUnwatched,
  watched,
  current,
  revealed
}) {
  return Boolean(
    blurUnwatched && !watched && !current && !revealed && String(description || "").trim()
  );
}

/** Shows or hides a rendered description. */
export function setEpisodeDescriptionHidden(node, hidden) {
  if (!node) return;
  node.classList.toggle("is-spoiler", hidden);
  if (hidden) node.setAttribute("aria-hidden", "true");
  else node.removeAttribute("aria-hidden");
}

export function isNextEpisode(next, episode) {
  return (
    Boolean(next) &&
    Number(next.season) === Number(episode.season) &&
    Number(next.episode) === Number(episode.episode)
  );
}
