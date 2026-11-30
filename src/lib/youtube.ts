/**
 * YouTube no Cenário: toca pelo player oficial (IFrame API), sem baixar nada.
 * O player deixa mudar a velocidade (0,25× a 2×) e pausar, então o vídeo anda com a pedalada.
 */

export const YOUTUBE_API_KEY = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY ?? "";

export type YouTubeVideo = { id: string; title: string; channel?: string; thumb?: string | null };

const ID = /^[A-Za-z0-9_-]{11}$/;

/** Aceita link do YouTube (watch, youtu.be, shorts, embed, live) ou o próprio id. */
export function parseYouTubeId(input: string): string | null {
  const t = input.trim();
  if (ID.test(t)) return t;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v");
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
    if (!id && m) id = m[1];
  }
  return id && ID.test(id) ? id : null;
}

const SAVED_KEY = "spinbike.cenario.youtube";

export function loadSavedVideos(): YouTubeVideo[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((v) => v && typeof v.id === "string" && ID.test(v.id) && typeof v.title === "string") : [];
  } catch {
    return [];
  }
}

export function saveVideos(list: YouTubeVideo[]) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    /* ignora */
  }
}

/** Velocidades que o player do YouTube aceita: de 0,25 a 2, em passos de 0,05. */
export function clampYouTubeRate(rate: number) {
  return Math.round(Math.min(2, Math.max(0.25, rate)) * 20) / 20;
}

/** Busca vídeos que podem ser tocados dentro de outro site (precisa de NEXT_PUBLIC_YOUTUBE_API_KEY). */
export async function searchYouTube(query: string, signal?: AbortSignal): Promise<YouTubeVideo[]> {
  const q = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    maxResults: "12",
    q: query,
    key: YOUTUBE_API_KEY,
  });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${q}`, { signal });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string } } } }[];
  };
  if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} do YouTube`);
  return (data.items ?? [])
    .filter((i) => i.id?.videoId)
    .map((i) => ({
      id: i.id!.videoId!,
      title: decodeEntities(i.snippet?.title ?? "Vídeo"),
      channel: i.snippet?.channelTitle,
      thumb: i.snippet?.thumbnails?.medium?.url ?? null,
    }));
}

function decodeEntities(s: string) {
  return s.replace(/&(amp|quot|#39|lt|gt);/g, (_, e: string) => ({ amp: "&", quot: '"', "#39": "'", lt: "<", gt: ">" })[e] ?? _);
}

// ---------------------------------------------------------------- IFrame API

export type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  setPlaybackRate(r: number): void;
  getPlaybackRate(): number;
  getPlayerState(): number;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: { onReady?: (e: { target: YTPlayer }) => void; onError?: (e: { data: number }) => void; onStateChange?: (e: { data: number; target: YTPlayer }) => void };
    },
  ) => YTPlayer;
};
type YTWindow = Window & { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };

/** Estados do player do YouTube */
export const YT_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

let loading: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as YTWindow;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  loading ??= new Promise<YTNamespace>((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      loading = null;
      reject(new Error("Sem internet ou YouTube bloqueado: não consegui carregar o player."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function describeYouTubeError(code: number) {
  if (code === 101 || code === 150 || code === 153) return "O dono deste vídeo não deixa tocar fora do YouTube. Escolha outro.";
  if (code === 100) return "Vídeo não encontrado (removido ou privado).";
  if (code === 2) return "Link de vídeo inválido.";
  return "O YouTube não conseguiu tocar este vídeo.";
}
