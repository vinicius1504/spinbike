import { describe, expect, it } from "vitest";
import { classifyGpu } from "./perf";

describe("classifyGpu", () => {
  it("trata a Intel integrada do notebook como fraca", () => {
    expect(classifyGpu("ANGLE (Intel, Mesa Intel(R) HD Graphics 520 (SKL GT2), OpenGL 4.6)", 8, 4)).toBe("fraco");
    expect(classifyGpu("ANGLE (Intel, Mesa Intel(R) HD Graphics 5500 (BDW GT2), OpenGL 4.6)", 8, 4)).toBe("fraco");
  });
  it("trata desenho por software como fraco", () => {
    expect(classifyGpu("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)", 16, 8)).toBe("fraco");
    expect(classifyGpu("llvmpipe (LLVM 15.0.7, 256 bits)", 16, 8)).toBe("fraco");
  });
  it("trata pouca memória como fraco", () => {
    expect(classifyGpu("ANGLE (NVIDIA, NVIDIA GeForce GTX 1650, D3D11)", 4, 8)).toBe("fraco");
  });
  it("deixa placas dedicadas e Intel novas no normal", () => {
    expect(classifyGpu("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060, D3D11)", 8, 12)).toBe("normal");
    expect(classifyGpu("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics, D3D11)", 8, 8)).toBe("normal");
    expect(classifyGpu("ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics, D3D11)", 8, 8)).toBe("normal");
    expect(classifyGpu("", undefined, undefined)).toBe("normal");
  });
});
