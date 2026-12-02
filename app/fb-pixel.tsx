"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { pageview } from "../lib/fpixel";

/**
 * Fires a pixel PageView on client-side route changes.
 * The base pixel code in the root layout already fires PageView for the
 * initial page load, so the first render here is skipped to avoid
 * double-counting; every later pathname/search change fires one.
 */
export default function FacebookPixel() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    pageview();
  }, [pathname, searchParams]);

  return null;
}
