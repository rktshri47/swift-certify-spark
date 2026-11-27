import { createFileRoute } from "@tanstack/react-router";

// Razorpay calls this after a payment. The body is never trusted: we only take the order id and re-read it from Razorpay.
export const Route = createFileRoute("/api/public/razorpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: any; try { body = await request.json(); } catch { return new Response("ok"); }
        const orderId = body?.payload?.payment?.entity?.order_id ?? body?.payload?.order?.entity?.id;
        if (typeof orderId !== "string" || !/^order_[A-Za-z0-9]{6,40}$/.test(orderId)) return new Response("ok");
        try {
          const { settleFeeOrder } = await import("@/lib/fee-settle.server");
          await settleFeeOrder(orderId);
          return new Response("ok");
        } catch (e) { console.error("razorpay webhook", e); return new Response("retry", { status: 503 }); }
      },
    },
  },
});
