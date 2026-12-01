/**
 * Centralized route/view synchronization helpers for top-level views and forensic utilities.
 */

export type AppView = "main" | "duplicate" | "sha256" | "exif" | "signature" | "hex";

export interface LocationLike {
  pathname?: string;
  search?: string;
  hash?: string;
}

const VIEW_ROUTES: ReadonlyArray<{ view: Exclude<AppView, "main">; path: string; hash: string }> = [
  { view: "duplicate", path: "/duplicate-detection", hash: "#duplicate-detection" },
  { view: "sha256", path: "/sha256-generator", hash: "#sha256-generator" },
  { view: "exif", path: "/exif-viewer", hash: "#exif-viewer" },
  { view: "signature", path: "/file-signature-analyzer", hash: "#file-signature-analyzer" },
  { view: "hex", path: "/hex-viewer", hash: "#hex-viewer" },
];

export const VIEW_HASH_MAP: Record<AppView, string> = {
  main: "",
  duplicate: "#duplicate-detection",
  sha256: "#sha256-generator",
  exif: "#exif-viewer",
  signature: "#file-signature-analyzer",
  hex: "#hex-viewer",
};

const KNOWN_VIEW_PATHS = new Set(VIEW_ROUTES.map((route) => route.path));

/**
 * Resolves the active React view from window.location pathname and hash.
 */
export function resolveViewFromLocation(location: LocationLike): AppView {
  const pathname = location.pathname ?? "/";
  const hash = location.hash ?? "";

  for (const route of VIEW_ROUTES) {
    if (pathname === route.path || hash === route.hash) {
      return route.view;
    }
  }
  return "main";
}

/**
 * Builds a consistent relative URL (preserving non-route path & query string) for a target view.
 */
export function buildUrlForView(view: AppView, location: LocationLike = {}): string {
  const rawPath = location.pathname || "/";
  const basePath = KNOWN_VIEW_PATHS.has(rawPath) ? "/" : rawPath;
  const search = location.search ?? "";
  const hash = VIEW_HASH_MAP[view];
  return `${basePath}${search}${hash}`;
}

export interface NavigationTransition {
  view: AppView;
  url: string;
  shouldPushHistory: boolean;
  clearHexLaunchContext: boolean;
}

/**
 * Computes the state + URL transition for an explicit navigation action.
 * Clears stale Hex Viewer launch context unless explicitly launching Hex Viewer with context.
 */
export function computeNavigationTransition(
  targetView: AppView,
  location: LocationLike,
  options?: { preserveHexLaunchContext?: boolean }
): NavigationTransition {
  const targetUrl = buildUrlForView(targetView, location);
  const currentUrl = `${location.pathname || "/"}${location.search ?? ""}${location.hash ?? ""}`;
  const preserveLaunch = Boolean(options?.preserveHexLaunchContext) && targetView === "hex";

  return {
    view: targetView,
    url: targetUrl,
    shouldPushHistory: currentUrl !== targetUrl,
    clearHexLaunchContext: !preserveLaunch,
  };
}

/**
 * Computes state updates when browser history changes via popstate/hashchange.
 * Always clears stale launch context on history traversal.
 */
export function computeHistoryLocationSync(location: LocationLike): {
  view: AppView;
  clearHexLaunchContext: boolean;
} {
  return {
    view: resolveViewFromLocation(location),
    clearHexLaunchContext: true,
  };
}
