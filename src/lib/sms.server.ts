// MSG91 OTP SMS via the DLT-approved MNGLHD template ("Your OTP for MNGLHD login is ##OTP##...").
const MSG91_OTP_TEMPLATE_ID = "6a84a3c31ac20c6ca30c4a22";

export function toMsg91Mobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return null;
}

export async function sendOtpSms(mobile: string, code: string): Promise<boolean> {
  const authKey = process.env["MSG91_AUTH_KEY"];
  const to = toMsg91Mobile(mobile ?? "");
  if (!authKey || !to) return false;
  const url = new URL("https://control.msg91.com/api/v5/otp");
  url.searchParams.set("template_id", MSG91_OTP_TEMPLATE_ID);
  url.searchParams.set("mobile", to);
  url.searchParams.set("otp", code);
  url.searchParams.set("otp_expiry", "5");
  try {
    const res = await fetch(url, { method: "POST", headers: { authkey: authKey, "Content-Type": "application/json" }, body: "{}" });
    const body = await res.text();
    if (!res.ok || /"type"\s*:\s*"error"/.test(body)) {
      console.warn("MSG91 SMS failed", { status: res.status, body });
      return false;
    }
    return true;
  } catch (e) {
    console.warn("MSG91 SMS error", e);
    return false;
  }
}
