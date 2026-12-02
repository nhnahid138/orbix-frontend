// Meta (Facebook) Pixel helpers for Orbix.
// The pixel ID is public (it is visible in the page source of every site
// that runs a pixel), so it is kept here as a constant instead of an env
// var — that keeps the pixel working with no extra Vercel setup.
// It can still be overridden with NEXT_PUBLIC_FACEBOOK_PIXEL_ID.
export const FB_PIXEL_ID =
  process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID ?? "1622356075845063";

type FbqParams = Record<string, unknown>;

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

/** Fire a PageView event. */
export function pageview() {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  window.fbq("track", "PageView");
}

/**
 * Fire a standard (or custom) pixel event, e.g. event("AddToCart", {...}).
 * Pass an eventID to deduplicate against a future server-side (CAPI) copy
 * of the same event.
 */
export function event(name: string, params: FbqParams = {}, eventID?: string) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  if (eventID) window.fbq("track", name, params, { eventID });
  else window.fbq("track", name, params);
}
