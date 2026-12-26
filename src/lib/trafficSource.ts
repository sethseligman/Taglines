/**
 * Remembers which tagged link brought a player here (taglines.app/?from=fb-ad-a),
 * so events can be split by ad or post without the paid UTM reports.
 */
const KEY_SOURCE = "taglines_traffic_source";
const SOURCE_PATTERN = /^[a-z0-9-]{1,32}$/;

/** The tag in a URL query string, or null when absent or malformed. */
export function parseTrafficSource(search: string): string | null {
  const from = new URLSearchParams(search).get("from")?.toLowerCase();
  return from && SOURCE_PATTERN.test(from) ? from : null;
}

/** Stores the current URL's tag, if any, and returns it. The latest tag wins. */
export function captureTrafficSource(): string | null {
  const from = parseTrafficSource(window.location.search);
  if (from) {
    try {
      localStorage.setItem(KEY_SOURCE, from);
    } catch {
      // ignore
    }
  }
  return from;
}

/** The tag that last brought this player, kept so return visits still count for it. */
export function getTrafficSource(): string | null {
  const from = parseTrafficSource(window.location.search);
  if (from) return from;
  try {
    return localStorage.getItem(KEY_SOURCE);
  } catch {
    return null;
  }
}
