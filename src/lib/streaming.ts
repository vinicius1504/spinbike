/** Serviços que aparecem em "Assistir enquanto pedala" no Início. */
export type StreamingService = {
  id: string;
  name: string;
  url: string;
  /** cor do tracinho no bloco */
  tone: string;
  custom?: boolean;
};

export const DEFAULT_SERVICES: StreamingService[] = [
  { id: "youtube", name: "YouTube", url: "https://www.youtube.com", tone: "#ff7a59" },
  { id: "netflix", name: "Netflix", url: "https://www.netflix.com/browse", tone: "#ff7a59" },
  { id: "prime", name: "Prime Video", url: "https://www.primevideo.com", tone: "#6e8bff" },
  { id: "disney", name: "Disney+", url: "https://www.disneyplus.com", tone: "#6e8bff" },
  { id: "globoplay", name: "Globoplay", url: "https://globoplay.globo.com", tone: "#ffb547" },
  { id: "max", name: "Max", url: "https://play.max.com", tone: "#b48cff" },
];

const KEY = "spinbike.streaming.custom";
const TONES = ["#c8f031", "#6e8bff", "#ffb547", "#b48cff", "#ff7a59"];

export function loadCustomServices(): StreamingService[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter(isService) : [];
  } catch {
    return [];
  }
}

export function saveCustomServices(list: StreamingService[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* sem armazenamento: só não guarda */
  }
}

/** Aceita "netflix.com" ou "https://..."; devolve null se não for um endereço http(s). */
export function normalizeUrl(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function makeCustomService(name: string, url: string, index: number): StreamingService {
  return {
    id: `custom-${Date.now().toString(36)}`,
    name: name.trim().slice(0, 30),
    url,
    tone: TONES[index % TONES.length],
    custom: true,
  };
}

function isService(x: unknown): x is StreamingService {
  const o = x as StreamingService;
  return !!o && typeof o.id === "string" && typeof o.name === "string" && typeof o.url === "string" && normalizeUrl(o.url) !== null;
}
