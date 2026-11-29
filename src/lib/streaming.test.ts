import { describe, expect, it } from "vitest";
import { normalizeUrl } from "./streaming";

describe("normalizeUrl", () => {
  it("completa https quando falta", () => {
    expect(normalizeUrl("netflix.com")).toBe("https://netflix.com/");
  });
  it("mantém endereços completos", () => {
    expect(normalizeUrl("https://www.youtube.com/tv")).toBe("https://www.youtube.com/tv");
  });
  it("recusa o que não é site", () => {
    expect(normalizeUrl("")).toBeNull();
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("file:///etc/passwd")).toBeNull();
    expect(normalizeUrl("netflix")).toBeNull();
  });
});
