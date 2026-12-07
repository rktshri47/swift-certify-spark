import { describe, expect, it } from "vitest";
import { MAX_LANGUAGES, resolveLanguages } from "./languages";

describe("languages offered", () => {
  it("never offers more than two languages, even from an older three-language choice", () => {
    expect(MAX_LANGUAGES).toBe(2);
    expect(resolveLanguages(["en", "hi", "ar"], null)).toEqual(["en", "hi"]);
    expect(resolveLanguages(null, ["en", "mr", "ar"])).toEqual(["en", "mr"]);
  });
  it("falls back to English and Hindi", () => {
    expect(resolveLanguages(null, null)).toEqual(["en", "hi"]);
  });
});
