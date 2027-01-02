import { rupees } from "./convenience-fee";

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendEmail(to: string, subject: string, htmlContent: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const brevoKey = process.env["BREVO_API_KEY"];
  if (!lovableKey || !brevoKey) return false;
  const res = await fetch("https://connector-gateway.lovable.dev/brevo/smtp/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": brevoKey },
    // Keep the existing Brevo sender until the new address is verified there.
    body: JSON.stringify({ sender: { name: "Utsara", email: "cergema.support@gmail.com" }, replyTo: { email: "help@mangalhands.com", name: "Utsara" }, to: [{ email: to }], subject, htmlContent }),
  });
  if (!res.ok) console.error("Email send failed", { status: res.status, subject });
  return res.ok;
}

export async function sendCertificateReadyEmail(p: { email: string; name: string; eventTitle: string; registrationId: string; origin: string }) {
  const link = `${p.origin}/download?id=${encodeURIComponent(p.registrationId)}`;
  return sendEmail(
    p.email,
    `Your certificate for ${p.eventTitle} is ready`,
    `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Your certificate is ready, ${escapeHtml(p.name)}</h1><p>Thank you for attending <b>${escapeHtml(p.eventTitle)}</b>.</p><p>Your Registration ID:</p><p style="font-size:24px;font-weight:700;letter-spacing:2px;font-family:monospace">${p.registrationId}</p><p><a href="${link}" style="display:inline-block;background:#17674f;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">Download certificate</a></p><p style="color:#555;font-size:13px">Use this Registration ID or this email address. We'll email you a 4-digit code to open your certificate.</p></div>`,
  );
}

export async function sendFeeReminderEmail(p: { email: string; name: string; eventTitle: string; registrationId: string; amount: number; convenienceFee: number; origin: string }) {
  const link = `${p.origin}/pay/${encodeURIComponent(p.registrationId)}`;
  const extra = p.convenienceFee > 0 ? `<p>Paying online adds an online convenience fee of ${rupees(p.convenienceFee)}, so the total is <b>${rupees(p.amount + p.convenienceFee)}</b>.</p>` : "";
  return sendEmail(
    p.email,
    `Complete your fee for ${p.eventTitle} to unlock your certificate`,
    `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Hello ${escapeHtml(p.name)},</h1><p>Thank you for being part of <b>${escapeHtml(p.eventTitle)}</b>.</p><p>One last step: your fee of <b>₹${p.amount}</b> is still pending. Once it is paid, your certificate will be unlocked.</p>${extra}<p>Your Registration ID: <b style="font-family:monospace">${escapeHtml(p.registrationId)}</b></p><p><a href="${link}" style="display:inline-block;background:#17674f;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">Pay ${rupees(p.amount + p.convenienceFee)} now</a></p><p style="color:#555;font-size:13px">No sign-in or password needed — pay by UPI or card from this link. If you have already paid in cash or another way, please contact the organizing team.</p></div>`,
  );
}
