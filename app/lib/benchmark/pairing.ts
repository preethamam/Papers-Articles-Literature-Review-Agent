/**
 * Deterministic filename → pairing-key normalization for batch benchmark matching.
 * Two files map to the same article iff their normalized stems are equal.
 */

/** basename without directory segments (handles both / and \\ separators). */
function basename(path: string): string {
  const n = path.replace(/\\/g, "/");
  const i = n.lastIndexOf("/");
  return i >= 0 ? n.slice(i + 1) : n;
}

/**
 * Normalize a filename into a stable pairing key:
 * strip directory + extension, lowercase, drop trailing copy/(n) markers,
 * collapse separators to single spaces.
 */
export function pairKey(filename: string): string {
  let s = basename(filename || "");
  s = s.replace(/\.[a-z0-9]{1,8}$/i, ""); // strip extension
  s = s.toLowerCase();
  s = s.replace(/[_\-.]+/g, " "); // separators → space
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/\s*\(\d+\)$/, ""); // trailing "(1)"
  s = s.replace(/\s+copy(\s+\d+)?$/, ""); // trailing "copy" / "copy 2"
  return s.trim();
}
