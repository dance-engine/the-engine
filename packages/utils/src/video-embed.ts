/**
 * Turns a YouTube or Vimeo address, as people copy it from the browser or a Share button, into the address of
 * its embeddable player. Shared by the Sanity Studio (to check the address an editor enters) and the solo site
 * (to show the player), so both agree on which addresses work.
 *
 * Accepted:
 *   YouTube  youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/live/ID, youtube.com/embed/ID,
 *            youtube-nocookie.com/embed/ID (a start time in ?t= or ?start= is kept)
 *   Vimeo    vimeo.com/ID, vimeo.com/ID/HASH (unlisted), player.vimeo.com/video/ID
 *
 * YouTube videos use youtube-nocookie.com, which sets no tracking cookies until the video is played.
 * Returns undefined for anything else.
 */
export function videoEmbedUrl(address: string | null | undefined): string | undefined {
  const value = address?.trim();
  if (!value) return undefined;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return undefined;
  }

  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  const path = url.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be") {
    const id =
      host === "youtu.be"
        ? path[0]
        : path[0] === "watch"
          ? url.searchParams.get("v")
          : ["embed", "shorts", "live"].includes(path[0] ?? "")
            ? path[1]
            : undefined;
    if (!id || !/^[\w-]{6,}$/.test(id)) return undefined;
    const start = youtubeStartSeconds(url.searchParams.get("t") ?? url.searchParams.get("start"));
    return `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`;
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const [id, hash] = host === "player.vimeo.com" && path[0] === "video" ? [path[1], url.searchParams.get("h")] : path;
    if (!id || !/^\d+$/.test(id)) return undefined;
    return `https://player.vimeo.com/video/${id}${hash && /^[\da-f]+$/i.test(hash) ? `?h=${hash}` : ""}`;
  }

  return undefined;
}

/** "90", "90s" or "1m30s" as whole seconds; 0 when missing or not understood. */
function youtubeStartSeconds(value: string | null): number {
  if (!value) return 0;
  if (/^\d+s?$/.test(value)) return parseInt(value, 10);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match) return 0;
  const [, hours = "0", minutes = "0", seconds = "0"] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}
