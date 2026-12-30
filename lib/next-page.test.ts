// Unit tests for the redirect after an email link. Run with: npm test
import { describe, expect, it } from "vitest";
import { nextPage } from "./next-page";

describe("page after an email link", () => {
  it("accepts the two known pages", () => {
    expect(nextPage("/wells")).toBe("/wells");
    expect(nextPage("/reset")).toBe("/reset");
  });
  it("uses /wells when nothing is given", () => {
    expect(nextPage(null)).toBe("/wells");
  });
  it("never leaves the site", () => {
    const base = "https://quicklook.example/auth/confirm";
    for (const bad of [
      "/\\evil.example",
      "//evil.example",
      "/\\/evil.example",
      "https://evil.example",
      "/\t/evil.example",
      "/wells/../../\\evil.example",
      "javascript:alert(1)",
      "/reset?x=//evil.example",
      "",
    ]) {
      expect(nextPage(bad)).toBe("/wells");
      expect(new URL(nextPage(bad), base).host).toBe("quicklook.example");
    }
  });
});
