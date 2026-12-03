/**
 * Descobre se o computador é fraco para 3D (placa de vídeo integrada antiga, pouca memória
 * ou navegador desenhando por software) e guarda o nível de economia que funcionou da última vez.
 */

export type Tier = "fraco" | "normal";

export function classifyGpu(renderer: string, memoryGb?: number, cores?: number): Tier {
  const r = renderer.toLowerCase();
  // sem aceleração: o processador desenha tudo
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(r)) return "fraco";
  // Intel integrada (HD/UHD/Iris antigas). Arc e Iris Xe aguentam bem.
  if (/intel/.test(r) && !/arc|iris\(r\) xe|iris xe/.test(r)) return "fraco";
  // celulares, tablets e TVs
  if (/mali|adreno|powervr|videocore/.test(r)) return "fraco";
  if (memoryGb !== undefined && memoryGb <= 4) return "fraco";
  if (cores !== undefined && cores <= 2) return "fraco";
  return "normal";
}

let cached: { tier: Tier; renderer: string } | null = null;

export function detectGpu(): { tier: Tier; renderer: string } {
  if (cached) return cached;
  let renderer = "";
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    /* sem WebGL: segue como fraco pela memória, ou normal */
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  cached = { tier: classifyGpu(renderer, nav.deviceMemory, nav.hardwareConcurrency), renderer };
  return cached;
}

const LEVEL_KEY = "spinbike.gfx.v1";

/** Nível de economia em que a última corrida terminou (0 = nada cortado). */
export function loadLevel(): number {
  try {
    const n = Number(localStorage.getItem(LEVEL_KEY));
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function saveLevel(level: number) {
  try {
    localStorage.setItem(LEVEL_KEY, String(level));
  } catch {
    /* sem armazenamento: só não guarda */
  }
}
