import { describe, expect, it } from "vitest";
import { clampYouTubeRate, parseYouTubeId } from "./youtube";

describe("parseYouTubeId", () => {
  const id = "dQw4w9WgXcQ";
  it("entende os formatos de link", () => {
    for (const u of [
      id,
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=30s`,
      `youtube.com/watch?v=${id}`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
    ]) {
      expect(parseYouTubeId(u), u).toBe(id);
    }
  });
  it("recusa o que não é vídeo do YouTube", () => {
    expect(parseYouTubeId("")).toBeNull();
    expect(parseYouTubeId("https://vimeo.com/123")).toBeNull();
    expect(parseYouTubeId("https://www.youtube.com/@canal")).toBeNull();
    expect(parseYouTubeId("https://evil.com/watch?v=" + id)).toBeNull();
  });
});

describe("clampYouTubeRate", () => {
  it("fica entre 0,25 e 2 em passos de 0,05", () => {
    expect(clampYouTubeRate(0.1)).toBe(0.25);
    expect(clampYouTubeRate(3)).toBe(2);
    expect(clampYouTubeRate(1.234)).toBe(1.25);
  });
});
