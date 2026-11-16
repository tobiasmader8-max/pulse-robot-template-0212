export type NavDirection = "push" | "pop" | "fade" | "none";

/** How deep a page sits in the hierarchy: tabs → gym → wall → boulder. */
function depth(path: string) {
  if (path.startsWith("/boulder/")) return path.endsWith("/edit") ? 4 : 3;
  if (path.startsWith("/wall/")) return path.endsWith("/new") ? 4 : 2;
  if (/^\/(gym|playlist|admin)/.test(path)) return 1;
  return 0;
}

let last: { path: string; direction: NavDirection } | null = null;

/**
 * Direction of the navigation that led to `path`, so pages can enter from the
 * side they spatially come from. Stable for repeated calls with the same path.
 */
export function navDirection(path: string): NavDirection {
  if (last?.path === path) return last.direction;
  const from = last ? depth(last.path) : null;
  const to = depth(path);
  const direction: NavDirection = from === null ? "none" : to > from ? "push" : to < from ? "pop" : "fade";
  last = { path, direction };
  return direction;
}
