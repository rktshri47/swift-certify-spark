// Server-only Razorpay helpers (Web Crypto + fetch, works on the edge runtime).
export function razorpayKeys() {
  const keyId = process.env["RAZORPAY_KEY_ID"]; const secret = process.env["RAZORPAY_KEY_SECRET"];
  return keyId && secret ? { keyId, secret } : null;
}

function auth(k: { keyId: string; secret: string }) { return "Basic " + btoa(`${k.keyId}:${k.secret}`); }

export async function createRazorpayOrder(amountInr: number, receipt: string, notes: Record<string, string>) {
  const k = razorpayKeys(); if (!k) throw new Error("Online payment is not set up yet.");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST", headers: { Authorization: auth(k), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: Math.round(amountInr * 100), currency: "INR", receipt: receipt.slice(0, 40), notes }),
  });
  if (!res.ok) { console.error("Razorpay order failed", res.status, await res.text()); throw new Error("Could not start payment. Please try again."); }
  const o = (await res.json()) as { id: string; amount: number };
  return { keyId: k.keyId, orderId: o.id, amountPaise: o.amount };
}

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Verifies the checkout signature and re-reads the order from Razorpay so amount and notes cannot be faked. */
export async function verifyRazorpayPayment(p: { orderId: string; paymentId: string; signature: string }) {
  const k = razorpayKeys(); if (!k) throw new Error("Online payment is not set up yet.");
  const expected = await hmacHex(k.secret, `${p.orderId}|${p.paymentId}`);
  if (expected.length !== p.signature.length) throw new Error("Payment could not be verified.");
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ p.signature.charCodeAt(i);
  if (diff !== 0) throw new Error("Payment could not be verified.");
  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(p.orderId)}`, { headers: { Authorization: auth(k) } });
  if (!res.ok) throw new Error("Payment could not be verified.");
  const o = (await res.json()) as { amount: number; amount_paid: number; status: string; notes: Record<string, string> };
  if (o.status !== "paid" && o.amount_paid < o.amount) throw new Error("Payment is not complete yet.");
  return { amountInr: o.amount / 100, notes: o.notes ?? {} };
}
