import { describe, expect, it } from "vitest";
import { readAuthReturn } from "./auth-return";

describe("returning to the sign-in page", () => {
  it("is quiet on a normal visit", () => { expect(readAuthReturn("", "")).toEqual({ kind: "none" }); });
  it("knows a finished Google sign-in", () => { expect(readAuthReturn("#access_token=a&refresh_token=b", "").kind).toBe("signing-in"); });
  it("explains a cancelled sign-in instead of showing the plain form", () => {
    const r = readAuthReturn("#error=access_denied&error_description=The+user+denied", "");
    expect(r.kind === "failed" && r.message).toMatch(/cancelled/);
  });
  it("explains an expired email link", () => {
    const r = readAuthReturn("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired", "");
    expect(r.kind === "failed" && r.message).toMatch(/expired/);
  });
  it("reads errors from the address query too", () => { expect(readAuthReturn("", "?error=server_error").kind).toBe("failed"); });
});
