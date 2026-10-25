// Browser-only: opens Razorpay Checkout and resolves with the payment proof, or null if closed.
export type RazorpayProof = { orderId: string; paymentId: string; signature: string };

function loadScript(): Promise<void> {
  if ((window as any).Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(); s.onerror = () => reject(new Error("Payment window could not load."));
    document.body.appendChild(s);
  });
}

export async function openRazorpay(o: { keyId: string; orderId: string; amountPaise: number; description: string; prefill?: { name?: string; email?: string; contact?: string } }): Promise<RazorpayProof | null> {
  await loadScript();
  return new Promise((resolve) => {
    const rzp = new (window as any).Razorpay({
      key: o.keyId, order_id: o.orderId, amount: o.amountPaise, currency: "INR", name: "CerGeMA", description: o.description, prefill: o.prefill,
      handler: (r: any) => resolve({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on("payment.failed", () => {});
    rzp.open();
  });
}
