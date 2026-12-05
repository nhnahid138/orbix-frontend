import { productImageUrl } from "./product-image";
import { event as pixelEvent } from "./fpixel";
export type GuestCartLine = { variantId: number; productId: number; name: string; slug: string; image: string; sku?: string; priceMinor: number; quantity: number; attributes?: Record<string,string> };
const KEY = "orbix_cart_v1";
export function readGuestCart(): GuestCartLine[] {
  if (typeof window === "undefined") return [];
  try { const data = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(data) ? data.map(line => ({ ...line, image: productImageUrl(line.image) })) : []; } catch { return []; }
}
export function writeGuestCart(lines: GuestCartLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event("orbix-cart-change"));
}
export function addGuestLine(line: GuestCartLine) {
  const lines = readGuestCart();
  const found = lines.find((item) => item.variantId === line.variantId);
  if (found) found.quantity = Math.min(found.quantity + line.quantity, 99); else lines.push(line);
  writeGuestCart(lines);
  // Meta Pixel: every add-to-cart path (product page, catalog, homepage)
  // funnels through this helper, so AddToCart is fired here once per add.
  // content_ids must be the variant SKU — that is the id used in the Meta
  // catalog feed, so events only match catalog products when the SKU is
  // sent. Lines added before SKUs were wired through keep the numeric
  // product id as a fallback so the event still fires.
  pixelEvent("AddToCart", {
    content_ids: [line.sku ?? line.productId],
    content_name: line.name,
    content_type: "product",
    contents: [
      {
        id: line.sku ?? line.productId,
        quantity: line.quantity,
        item_price: line.priceMinor / 100,
      },
    ],
    value: (line.priceMinor / 100) * line.quantity,
    currency: "BDT",
  });
}
export function clearGuestCart() { writeGuestCart([]); }
