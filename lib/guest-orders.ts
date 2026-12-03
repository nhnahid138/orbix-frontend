// Saved guest orders for this browser. When a visitor checks out without an
// account, the backend returns a one-time guest token; keeping it (with the
// order number and phone) lets the same browser view the order again — e.g.
// on the payment return page — without signing in.
export type SavedGuestOrder = {
  orderNumber: string;
  guestToken: string;
  phone: string;
};

const KEY = "orbix-guest-orders";

export function readGuestOrders(): SavedGuestOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(data)) return [];
    return data.filter(
      (entry): entry is SavedGuestOrder =>
        Boolean(entry) &&
        typeof entry.orderNumber === "string" &&
        typeof entry.guestToken === "string" &&
        typeof entry.phone === "string",
    );
  } catch {
    return [];
  }
}

export function saveGuestOrder(entry: SavedGuestOrder) {
  if (typeof window === "undefined") return;
  // The token is issued only once; an idempotent replay returns none, and a
  // tokenless save must never clobber the token stored by the first attempt.
  if (!entry.guestToken) return;
  try {
    const rest = readGuestOrders().filter(
      (order) => order.orderNumber !== entry.orderNumber,
    );
    localStorage.setItem(KEY, JSON.stringify([entry, ...rest].slice(0, 10)));
  } catch {
    /* storage unavailable — tracking by order number + phone still works */
  }
}

export function findGuestOrder(
  orderNumber: string | null | undefined,
): SavedGuestOrder | undefined {
  if (!orderNumber) return undefined;
  return readGuestOrders().find((order) => order.orderNumber === orderNumber);
}
