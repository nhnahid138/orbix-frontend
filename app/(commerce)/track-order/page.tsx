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

  useEffect(() => {
    setSaved(readGuestOrders());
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
      {saved.length > 0 && (
        <div className="track-saved">
          <p className="muted">Guest orders placed on this device:</p>
          <div className="return-actions">
            {saved.map((entry) => (
              <button
                key={entry.orderNumber}
                type="button"
                className="under-link"
                onClick={() => useSaved(entry)}
              >
                {entry.orderNumber}
              </button>
            ))}
          </div>
        </div>
      )}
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
