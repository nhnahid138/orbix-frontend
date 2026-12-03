"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { api, formatMoney, type ApiError } from "../../../lib/api";
import { readGuestOrders, type SavedGuestOrder } from "../../../lib/guest-orders";
import { PageTitle } from "../../shop-shell";

type TrackedOrder = {
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  totalMinor: number;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  createdAt: string;
  items: {
    id: number;
    productName: string;
    sku: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }[];
  payments: { id: number; provider: string; status: string }[];
};

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<SavedGuestOrder[]>([]);
  const [summaries, setSummaries] = useState<Record<string, TrackedOrder>>({});

  useEffect(() => {
    const entries = readGuestOrders();
    setSaved(entries);
    let cancelled = false;
    // Enrich each remembered order with its live details (placed date,
    // status, total, products) using the one-time guest token saved at
    // checkout — the same fetch the payment return page uses. Failures are
    // silent: the card simply falls back to the order number.
    entries.forEach((entry) => {
      api<TrackedOrder>(
        `/orders/guest/${encodeURIComponent(entry.orderNumber)}`,
        { headers: { "X-Guest-Token": entry.guestToken } },
        false,
      )
        .then((result) => {
          if (!cancelled) {
            setSummaries((current) => ({
              ...current,
              [entry.orderNumber]: result,
            }));
          }
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function track(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setOrder(null);
    try {
      const query = new URLSearchParams({
        orderNumber: orderNumber.trim(),
        phone: phone.trim(),
      });
      const result = await api<TrackedOrder>(
        `/orders/track?${query.toString()}`,
        {},
        false,
      );
      setOrder(result);
    } catch (reason) {
      if ((reason as ApiError)?.status === 404) {
        setError(
          "We couldn't find an order with that order number and phone number. Check both and try again.",
        );
      } else if (reason instanceof Error) {
        setError(reason.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  function useSaved(entry: SavedGuestOrder) {
    setOrderNumber(entry.orderNumber);
    setPhone(entry.phone);
    setOrder(null);
    setError("");
  }

  return (
    <div className="store-page">
      <PageTitle
        eyebrow="ORDER TRACKING"
        title="Where is my order?"
        text="Enter the order reference from your confirmation together with the phone number you ordered with — no account needed."
      />
      <div className="track-saved" style={{ marginBottom: 28 }}>
        <h2 style={{ font: "22px var(--serif)", margin: "0 0 6px" }}>
          Guest orders placed on this device
        </h2>
        {saved.length > 0 ? (
          <>
            <p className="muted" style={{ marginTop: 0 }}>
              Tap an order to track it below.
            </p>
            <div className="orders-list">
              {saved.map((entry) => {
                const summary = summaries[entry.orderNumber];
                return (
                  <button
                    key={entry.orderNumber}
                    type="button"
                    className="order-card"
                    style={{
                      width: "100%",
                      border: 0,
                      color: "inherit",
                      fontFamily: "inherit",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                    onClick={() => useSaved(entry)}
                  >
                    <div className="order-card-head">
                      <span>
                        <small>ORDER</small>
                        <b>{entry.orderNumber}</b>
                      </span>
                      <span>
                        <small>PLACED</small>
                        <b>
                          {summary
                            ? new Date(summary.createdAt).toLocaleString(
                                "en-BD",
                                {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                  timeZone: "Asia/Dhaka",
                                },
                              )
                            : "…"}
                        </b>
                      </span>
                      <span>
                        <small>STATUS</small>
                        {summary ? (
                          <b
                            className={`status-pill status-${summary.orderStatus}`}
                          >
                            {summary.orderStatus.replaceAll("_", " ")}
                          </b>
                        ) : (
                          <b>Checking…</b>
                        )}
                      </span>
                      <strong>
                        {summary ? formatMoney(summary.totalMinor) : ""}
                      </strong>
                      <span aria-hidden="true">Track →</span>
                    </div>
                    {summary && summary.items.length > 0 && (
                      <div className="order-item-preview">
                        {summary.items.map((item) => (
                          <span key={item.id}>
                            {item.productName} <small>× {item.quantity}</small>
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="muted" style={{ marginTop: 0 }}>
            No guest orders on this device yet. When you check out as a guest,
            your orders will appear here so you can track them in one tap.
          </p>
        )}
      </div>
      <form className="address-form track-form" onSubmit={track}>
        <label>
          Order number
          <input
            name="orderNumber"
            required
            autoComplete="off"
            placeholder="e.g. ORB-2026-000123"
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value)}
          />
        </label>
        <label>
          Phone number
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
        <button className="primary-button span-two" disabled={busy}>
          {busy ? "Checking…" : "Track order"}
          <span>→</span>
        </button>
      </form>
      {error && <div className="inline-error">{error}</div>}
      {order && (
        <section className="checkout-section track-result">
          <div className="order-detail-heading">
            <div>
              <small>ORDER {order.orderNumber}</small>
              <h2>
                {order.orderStatus === "cancelled"
                  ? "This order was cancelled."
                  : "Here is the latest on your order."}
              </h2>
              <p className="muted">
                Placed{" "}
                {new Date(order.createdAt).toLocaleDateString("en-BD", {
                  dateStyle: "long",
                })}
                .{" "}
                {order.paymentStatus === "paid"
                  ? "Payment confirmed."
                  : `Payment: ${order.paymentStatus.replaceAll("_", " ")}.`}
              </p>
            </div>
            <span className={`status-pill status-${order.orderStatus}`}>
              {order.orderStatus.replaceAll("_", " ")}
            </span>
          </div>
          {order.items.map((item) => (
            <div className="detail-order-item" key={item.id}>
              <span>
                <b>{item.productName}</b>
                <small>
                  SKU {item.sku} · Quantity {item.quantity}
                </small>
              </span>
              <b>{formatMoney(item.lineTotalMinor)}</b>
            </div>
          ))}
          <div className="summary-lines">
            <div>
              <span>Subtotal</span>
              <b>{formatMoney(order.subtotalMinor)}</b>
            </div>
            {order.discountMinor > 0 && (
              <div>
                <span>Discount</span>
                <b>−{formatMoney(order.discountMinor)}</b>
              </div>
            )}
            <div>
              <span>Delivery</span>
              <b>{formatMoney(order.shippingMinor)}</b>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <b>{formatMoney(order.totalMinor)}</b>
            </div>
          </div>
          <p className="muted">
            Anything wrong? <Link href="/contact">Contact us</Link> and quote
            your order number.
          </p>
        </section>
      )}
    </div>
  );
}
