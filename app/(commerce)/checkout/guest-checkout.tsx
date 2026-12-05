"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { api, errorMessage, formatMoney } from "../../../lib/api";
import {
  clearGuestCart,
  readGuestCart,
  type GuestCartLine,
} from "../../../lib/guest-cart";
import { findGuestOrder, saveGuestOrder } from "../../../lib/guest-orders";
import { event as pixelEvent } from "../../../lib/fpixel";
import { PageTitle } from "../../shop-shell";

type GuestCheckoutResponse = {
  orderNumber: string;
  totalMinor: number;
  // The backend returns the one-time guest token only when the order is
  // first created; an idempotent replay returns guestToken: null.
  guestToken: string | null;
  payments: { id: number; provider: string }[];
};

const PHONE_PATTERN = /^01[3-9]\d{8}$/;
const IDEMPOTENCY_STORAGE_KEY = "orbix-guest-checkout-key";

// One key per checkout attempt: kept in sessionStorage so a double submit or
// a retry after a network hiccup replays the same key and the backend
// returns the already-created order instead of placing a duplicate.
function checkoutIdempotencyKey() {
  try {
    const existing = sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    sessionStorage.setItem(IDEMPOTENCY_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

function clearCheckoutIdempotencyKey() {
  try {
    sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

const EPS_PENDING_STORAGE_KEY = "orbix-guest-eps-pending";

type PendingEpsPayment = {
  orderNumber: string;
  paymentId: number;
};

// Written once a guest EPS order exists but before its payment session is
// created. While this record is present, submitting the form retries the
// payment on that order instead of placing a second one. The guest token
// itself stays in localStorage (lib/guest-orders) and is read back from
// there when the payment is retried.
function readPendingEpsPayment(): PendingEpsPayment | null {
  try {
    const raw = sessionStorage.getItem(EPS_PENDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingEpsPayment>;
    if (
      typeof parsed.orderNumber !== "string" ||
      typeof parsed.paymentId !== "number"
    )
      return null;
    return { orderNumber: parsed.orderNumber, paymentId: parsed.paymentId };
  } catch {
    return null;
  }
}

function savePendingEpsPayment(pending: PendingEpsPayment) {
  try {
    sessionStorage.setItem(EPS_PENDING_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    /* ignore */
  }
}

function clearPendingEpsPayment() {
  try {
    sessionStorage.removeItem(EPS_PENDING_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export default function GuestCheckout() {
  const [lines, setLines] = useState<GuestCartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [area, setArea] = useState("");
  const [city, setCity] = useState("Dhaka");
  const [postalCode, setPostalCode] = useState("");
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState<"cod" | "eps">("cod");
  // The methods endpoint needs an account today; if it answers we honour its
  // EPS flag, and if it does not we still offer EPS and let the checkout
  // endpoint itself report (inline) when online payment is not configured.
  const [epsAvailable, setEpsAvailable] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [placedOrder, setPlacedOrder] = useState("");
  const [pendingEpsOrder, setPendingEpsOrder] = useState("");
  const checkoutTracked = useRef(false);

  useEffect(() => {
    const pending = readPendingEpsPayment();
    if (pending) setPendingEpsOrder(pending.orderNumber);
  }, []);

  useEffect(() => {
    const refresh = () => setLines(readGuestCart());
    refresh();
    window.addEventListener("orbix-cart-change", refresh);
    return () => window.removeEventListener("orbix-cart-change", refresh);
  }, []);

  useEffect(() => {
    let live = true;
    api<{ methods: { provider: string; enabled: boolean }[] }>(
      "/payments/methods",
      {},
      false,
    )
      .then((data) => {
        if (live)
          setEpsAvailable(
            Boolean(
              data.methods.find((method) => method.provider === "eps")
                ?.enabled,
            ),
          );
      })
      .catch(() => {
        if (live) setEpsAvailable(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const subtotal = lines.reduce(
    (sum, line) => sum + line.priceMinor * line.quantity,
    0,
  );
  const numItems = lines.reduce((sum, line) => sum + line.quantity, 0);

  useEffect(() => {
    if (!lines.length || checkoutTracked.current) return;
    checkoutTracked.current = true;
    pixelEvent("InitiateCheckout", {
      value: subtotal / 100,
      currency: "BDT",
      content_type: "product",
      content_ids: lines.map((line) => line.sku ?? line.productId),
      contents: lines.map((line) => ({
        id: line.sku ?? line.productId,
        quantity: line.quantity,
        item_price: line.priceMinor / 100,
      })),
      num_items: numItems,
    });
  }, [lines, subtotal, numItems]);

  const shippingMinor = city.trim()
    ? city.trim().toLowerCase() === "dhaka"
      ? 8000
      : 14000
    : 0;
  const estimatedTotal = subtotal + shippingMinor;

  function applyCoupon() {
    if (!coupon.trim()) return;
    setAppliedCoupon(coupon.trim().toUpperCase());
    setSuccess("Coupon saved — any discount is applied when your order is placed.");
    setError("");
  }

  // Creates the EPS payment session for an order that already exists and
  // sends the browser to the gateway. The idempotency key and the pending
  // record are cleared only once the redirect is on its way, so a failed
  // attempt leaves both in place and the next submit retries this payment.
  async function initializeEpsPayment(pending: PendingEpsPayment) {
    const guestToken = findGuestOrder(pending.orderNumber)?.guestToken;
    const result = await api<{
      paymentId: number;
      orderNumber: string;
      redirectUrl?: string;
      message?: string;
    }>(
      `/payments/guest/${pending.paymentId}/initialize`,
      {
        method: "POST",
        headers: guestToken ? { "X-Guest-Token": guestToken } : {},
      },
      false,
    );
    if (!result.redirectUrl) {
      // The server answered without a gateway redirect (e.g. the order is
      // already paid or its payment window has closed): there is nothing
      // left to retry, so drop the pending record and show what it said.
      clearPendingEpsPayment();
      clearCheckoutIdempotencyKey();
      setPendingEpsOrder("");
      setError(
        result.message ??
          "Online payment is no longer available for this order.",
      );
      setBusy(false);
      return;
    }
    clearCheckoutIdempotencyKey();
    clearPendingEpsPayment();
    clearGuestCart();
    window.location.assign(result.redirectUrl);
  }

  async function placeGuestOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // An EPS order from an earlier attempt is still waiting on its payment:
    // retry the payment on that order rather than placing a duplicate.
    const pending = readPendingEpsPayment();
    if (pending) {
      setBusy(true);
      setError("");
      try {
        await initializeEpsPayment(pending);
      } catch (reason) {
        setError(errorMessage(reason));
        setBusy(false);
      }
      return;
    }
    if (!lines.length) {
      setError("Your bag is empty.");
      return;
    }
    if (!PHONE_PATTERN.test(phone.trim())) {
      setError("Enter a valid mobile number, e.g. 01XXXXXXXXX.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const order = await api<GuestCheckoutResponse>(
        "/orders/guest-checkout",
        {
          method: "POST",
          headers: { "Idempotency-Key": checkoutIdempotencyKey() },
          body: JSON.stringify({
            items: lines.map((line) => ({
              variantId: line.variantId,
              quantity: line.quantity,
            })),
            customerName: customerName.trim(),
            phone: phone.trim(),
            address: {
              addressLine: addressLine.trim(),
              area: area.trim(),
              city: city.trim(),
              postalCode: postalCode.trim() || undefined,
              notes: notes.trim() || undefined,
            },
            couponCode: appliedCoupon || undefined,
            paymentProvider: payment,
          }),
        },
        false,
      );
      // Persist the guest token the moment it arrives — it is only issued
      // once. On an idempotent replay guestToken is null, so fall back to
      // the token saved by the original attempt and never overwrite it.
      if (order.guestToken) {
        saveGuestOrder({
          orderNumber: order.orderNumber,
          guestToken: order.guestToken,
          phone: phone.trim(),
        });
      }
      if (payment === "eps") {
        const epsPayment =
          order.payments.find((entry) => entry.provider === "eps") ??
          order.payments[0];
        // Record the pending payment BEFORE initializing: if the gateway
        // call fails, the next submit retries this payment instead of
        // creating a second order.
        const pendingPayment: PendingEpsPayment = {
          orderNumber: order.orderNumber,
          paymentId: epsPayment.id,
        };
        savePendingEpsPayment(pendingPayment);
        setPendingEpsOrder(order.orderNumber);
        await initializeEpsPayment(pendingPayment);
        return;
      }
      clearCheckoutIdempotencyKey();
      pixelEvent(
        "Purchase",
        {
          value: order.totalMinor / 100,
          currency: "BDT",
          content_type: "product",
          content_ids: lines.map((line) => line.sku ?? line.productId),
          contents: lines.map((line) => ({
            id: line.sku ?? line.productId,
            quantity: line.quantity,
            item_price: line.priceMinor / 100,
          })),
          num_items: numItems,
        },
        order.orderNumber,
      );
      clearGuestCart();
      setPlacedOrder(order.orderNumber);
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  if (placedOrder) {
    return (
      <div className="store-page return-page">
        <div className="return-icon success">✓</div>
        <PageTitle
          eyebrow="ORDER RECEIVED"
          title="Your order is in good hands."
          text="We've received your cash-on-delivery order and reserved your pieces."
        />
        <div className="order-reference">
          <small>ORDER REFERENCE</small>
          <b>{placedOrder}</b>
        </div>
        <p className="muted">
          Save this order number — together with your phone number you can
          check your order status at any time, no account needed.
        </p>
        <div className="return-actions">
          <Link className="primary-button" href="/track-order">
            Track your order <span>→</span>
          </Link>
          <Link className="under-link" href="/products">
            Continue exploring
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="store-page">
      <div className="checkout-head">
        <PageTitle
          eyebrow="ALMOST HOME"
          title="A few final details."
          text="Your order is checked against live prices and stock when you place it."
        />
        <div className="checkout-steps">
          <span className="done">01 &nbsp; BAG</span>
          <i />
          <span className="current">02 &nbsp; DELIVERY</span>
          <i />
          <span>03 &nbsp; PAYMENT</span>
        </div>
      </div>
      <p className="muted">
        You are checking out as a guest — no account needed. Have an account?{" "}
        <Link href="/login?next=%2Fcheckout">Sign in</Link>
      </p>
      {error && <div className="inline-error">{error}</div>}
      {success && <div className="inline-success">{success}</div>}
      {pendingEpsOrder && (
        <div className="inline-error">
          Payment not completed for order {pendingEpsOrder} — submit the form
          again to retry the payment on the same order. No new order will be
          created.
        </div>
      )}
      <form onSubmit={placeGuestOrder}>
        <div className="checkout-layout">
          <div className="checkout-main">
            <section className="checkout-section">
              <div className="checkout-section-head">
                <div>
                  <small>01</small>
                  <h2>Delivery details</h2>
                </div>
              </div>
              <div className="address-form">
                <label>
                  Full name
                  <input
                    name="customerName"
                    required
                    minLength={3}
                    autoComplete="name"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                  />
                </label>
                <label>
                  Phone
                  <input
                    name="phone"
                    required
                    type="tel"
                    autoComplete="tel"
                    placeholder="01XXXXXXXXX"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </label>
                <label className="span-two">
                  Address line
                  <input
                    name="addressLine"
                    required
                    autoComplete="address-line1"
                    placeholder="House, road, area"
                    value={addressLine}
                    onChange={(event) => setAddressLine(event.target.value)}
                  />
                </label>
                <label>
                  Area
                  <input
                    name="area"
                    required
                    autoComplete="address-line2"
                    value={area}
                    onChange={(event) => setArea(event.target.value)}
                  />
                </label>
                <label>
                  City
                  <input
                    name="city"
                    required
                    autoComplete="address-level2"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                  />
                </label>
                <label>
                  Postal code <span className="optional-label">OPTIONAL</span>
                  <input
                    name="postalCode"
                    autoComplete="postal-code"
                    value={postalCode}
                    onChange={(event) => setPostalCode(event.target.value)}
                  />
                </label>
                <label className="span-two">
                  Delivery notes <span className="optional-label">OPTIONAL</span>
                  <input
                    name="notes"
                    placeholder="Anything the courier should know"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </label>
              </div>
            </section>
            <section className="checkout-section">
              <div className="checkout-section-head">
                <div>
                  <small>02</small>
                  <h2>Payment method</h2>
                </div>
              </div>
              <div className="payment-options">
                <label
                  className={
                    payment === "cod" ? "payment-option selected" : "payment-option"
                  }
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={payment === "cod"}
                    onChange={() => setPayment("cod")}
                  />
                  <span className="payment-mark">৳</span>
                  <span>
                    <b>Cash on delivery</b>
                    <small>Pay the courier when your order arrives.</small>
                  </span>
                  <span className="radio-dot" />
                </label>
                {epsAvailable && (
                  <label
                    className={
                      payment === "eps"
                        ? "payment-option selected"
                        : "payment-option"
                    }
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={payment === "eps"}
                      onChange={() => setPayment("eps")}
                    />
                    <span className="payment-mark">↗</span>
                    <span>
                      <b>Online payment</b>
                      <img
                        className="checkout-payment-methods"
                        src="/images/payment-footer.png"
                        alt="Supported online payment methods"
                      />
                    </span>
                    <span className="radio-dot" />
                  </label>
                )}
              </div>
            </section>
            <section className="checkout-section">
              <div className="checkout-section-head">
                <div>
                  <small>03</small>
                  <h2>Discount code</h2>
                </div>
              </div>
              <div className="coupon-entry">
                <input
                  value={coupon}
                  onChange={(event) => setCoupon(event.target.value.toUpperCase())}
                  placeholder="Enter a coupon code"
                />
                <button type="button" onClick={applyCoupon}>
                  Apply
                </button>
              </div>
            </section>
            <div className="checkout-safe">
              ⌑ &nbsp; Your details are encrypted and your order is confirmed
              against the store’s live inventory.
            </div>
          </div>
          <aside className="order-summary checkout-summary">
            <span>YOUR ORDER</span>
            <div className="checkout-items">
              {lines.map((line) => (
                <div key={line.variantId}>
                  <span className="checkout-item-thumb">
                    {line.image && <img src={line.image} alt={line.name} />}
                    <em>{line.quantity}</em>
                  </span>
                  <span>{line.name}</span>
                  <b>{formatMoney(line.priceMinor * line.quantity)}</b>
                </div>
              ))}
            </div>
            <div>
              <label>Subtotal</label>
              <b>{formatMoney(subtotal)}</b>
            </div>
            <div>
              <label>Delivery{city.trim() ? ` · ${city.trim()}` : ""}</label>
              <b>{city.trim() ? formatMoney(shippingMinor) : "Add delivery details"}</b>
            </div>
            <div className="summary-total">
              <label>Total</label>
              <b>{formatMoney(estimatedTotal)}</b>
            </div>
            <p>Dhaka delivery ৳80 · Outside Dhaka ৳140</p>
            <button
              className="primary-button"
              type="submit"
              disabled={busy || !lines.length}
            >
              {busy
                ? "Placing your order…"
                : pendingEpsOrder
                  ? "Retry payment"
                  : "Place order"}
              <span>→</span>
            </button>
            <small>
              By placing your order, you agree to our{" "}
              <Link href="/terms">terms</Link>.
            </small>
          </aside>
        </div>
      </form>
    </div>
  );
}
