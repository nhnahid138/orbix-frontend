"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { PageTitle } from "../../../shop-shell";
import { api } from "../../../../lib/api";
import { event as pixelEvent } from "../../../../lib/fpixel";
import { findGuestOrder } from "../../../../lib/guest-orders";

type OrderSummary = {
  totalMinor: number;
  paymentStatus: string;
  // Order items carry the variant SKU captured at order time (the id used
  // in the Meta catalog feed) and the unit price paid.
  items: { quantity: number; sku?: string; unitPriceMinor?: number }[];
  payments: { provider: string; status: string }[];
};

// Fires the Meta Pixel "Purchase" event for online (EPS) payments once the
// server confirms the order is paid. Cash-on-delivery orders return here
// with status=confirmed (not paid) and their Purchase already fired at
// placement; the check below additionally requires an EPS payment record,
// so a COD order can never double-fire from this page.
function EpsPurchaseTracker({ order, status }: { order: string | null; status: string }) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (!order || (status !== "paid" && status !== "success") || firedRef.current) return;
    const storageKey = `orbix-pixel-purchase:${order}`;
    try {
      if (sessionStorage.getItem(storageKey)) { firedRef.current = true; return; }
    } catch { /* storage unavailable — the ref guard still applies */ }
    let cancelled = false;
    // Logged-in visitors fetch the order with their session. Guests have no
    // session, so when that fails we fall back to the guest order saved at
    // checkout and fetch it with its one-time guest token instead.
    const fetchOrder = async (): Promise<OrderSummary> => {
      try {
        return await api<OrderSummary>(`/orders/${encodeURIComponent(order)}`);
      } catch {
        const saved = findGuestOrder(order);
        if (!saved) throw new Error("Order is not available on this device");
        return api<OrderSummary>(
          `/orders/guest/${encodeURIComponent(order)}`,
          { headers: { "X-Guest-Token": saved.guestToken } },
          false,
        );
      }
    };
    (async () => {
      // The EPS IPN can land a few seconds after the gateway redirect, so
      // retry a few times before giving up.
      for (let attempt = 0; attempt < 4 && !cancelled && !firedRef.current; attempt++) {
        try {
          const fetched = await fetchOrder();
          if (fetched.paymentStatus === "paid" && fetched.payments?.some((payment) => payment.provider === "eps")) {
            firedRef.current = true;
            try { sessionStorage.setItem(storageKey, "1"); } catch { /* ignore */ }
            // Match the purchased items to the Meta catalog by variant
            // SKU when the order payload carries it; items without a SKU
            // are left out of contents rather than sent with a wrong id.
            const skuItems = fetched.items.filter((item) => item.sku);
            pixelEvent("Purchase", {
              value: fetched.totalMinor / 100,
              currency: "BDT",
              content_type: "product",
              ...(skuItems.length
                ? {
                    content_ids: skuItems.map((item) => item.sku),
                    contents: skuItems.map((item) => ({
                      id: item.sku,
                      quantity: item.quantity,
                      ...(item.unitPriceMinor != null
                        ? { item_price: item.unitPriceMinor / 100 }
                        : {}),
                    })),
                  }
                : {}),
              num_items: fetched.items.reduce((sum, item) => sum + item.quantity, 0),
            }, order);
            return;
          }
        } catch { /* fail silently — tracking must never affect the page */ }
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    })();
    return () => { cancelled = true; };
  }, [order, status]);
  return null;
}

export default function CheckoutReturnPage(){const params=useSearchParams();const order=params.get("order");const status=params.get("status")??"verification_pending";const paid=status==="paid"||status==="success";const confirmed=status==="confirmed";return <div className="store-page return-page"><EpsPurchaseTracker order={order} status={status}/><div className={paid||confirmed?"return-icon success":"return-icon pending"}>{paid||confirmed?"✓":"…"}</div><PageTitle eyebrow={paid?"PAYMENT CONFIRMED":confirmed?"ORDER RECEIVED":"PAYMENT STATUS"} title={paid?"It's on its way to you.":confirmed?"Your order is in good hands.":"We're checking your payment."} text={paid?"Your payment was verified. Thank you for choosing Orbix.":confirmed?"We've received your cash-on-delivery order and reserved your pieces.":"The payment gateway has returned you to Orbix. Our server is confirming the transaction."}/>{order&&<div className="order-reference"><small>ORDER REFERENCE</small><b>{order}</b></div>}<div className="return-actions"><Link className="primary-button" href={order?`/account/orders/${encodeURIComponent(order)}`:"/account/orders"}>View your order <span>→</span></Link><Link className="under-link" href="/track-order">Track order</Link><Link className="under-link" href="/products">Continue exploring</Link></div></div>}
