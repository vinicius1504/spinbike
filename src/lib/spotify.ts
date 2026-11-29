/**
 * Spotify: login PKCE (sem Client Secret), Web API e Web Playback SDK.
 * Tudo roda no navegador; os tokens ficam no localStorage deste aparelho.
 */

export const SPOTIFY_CLIENT_ID = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "";

const SCOPES = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

const K_TOKEN = "spinbike.spotify.token";
const K_VERIFIER = "spinbike.spotify.verifier";
const K_RETURN = "spinbike.spotify.return";

type Token = { access: string; refresh: string | null; expiresAt: number };

export class SpotifyError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type Playlist = {
  id: string;
  uri: string;
  name: string;
  image: string | null;
  tracks: number | null;
  /** "Álbum · Artista" ou dono da playlist, nos resultados de busca */
  detail?: string;
  /** o que é: playlist/álbum tocam como lista; música toca sozinha */
  kind?: "playlist" | "album" | "track";
};

export type SearchResults = { tracks: Playlist[]; contexts: Playlist[] };

function redirectUri() {
  return `${location.origin}/spotify/callback`;
}

function readToken(): Token | null {
  try {
    return JSON.parse(localStorage.getItem(K_TOKEN) ?? "null") as Token | null;
  } catch {
    return null;
  }
}

function saveToken(data: { access_token: string; refresh_token?: string; expires_in: number }, previous?: Token | null) {
  const token: Token = {
    access: data.access_token,
    refresh: data.refresh_token ?? previous?.refresh ?? null,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  localStorage.setItem(K_TOKEN, JSON.stringify(token));
  return token;
}

export function hasSession() {
  return readToken() !== null;
}

export function logout() {
  localStorage.removeItem(K_TOKEN);
}

function base64url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Manda o usuário para a tela de autorização do Spotify. */
export async function beginLogin(returnTo = location.pathname) {
  // O Spotify não aceita "localhost" como endereço de retorno: em desenvolvimento usamos 127.0.0.1.
  if (location.hostname === "localhost") {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- troca de origem (localhost -> 127.0.0.1), não é navegação interna
    location.href = `${location.protocol}//127.0.0.1:${location.port}${location.pathname}?spotify=login`;
    return;
  }
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  localStorage.setItem(K_VERIFIER, verifier);
  localStorage.setItem(K_RETURN, returnTo);
  const params = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: base64url(new Uint8Array(digest)),
    scope: SCOPES,
  });
  location.href = `https://accounts.spotify.com/authorize?${params}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new SpotifyError(res.status, data.error_description ?? data.error ?? "Falha ao autenticar no Spotify");
  return data as { access_token: string; refresh_token?: string; expires_in: number };
}

/** Troca o código de retorno pelos tokens. Devolve para onde voltar no app. */
export async function finishLogin(code: string): Promise<string> {
  const verifier = localStorage.getItem(K_VERIFIER);
  if (!verifier) throw new SpotifyError(0, "Login expirado. Tente conectar de novo.");
  const data = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier });
  saveToken(data);
  localStorage.removeItem(K_VERIFIER);
  const back = localStorage.getItem(K_RETURN) ?? "/";
  localStorage.removeItem(K_RETURN);
  return back.startsWith("/") ? back : "/";
}

let refreshing: Promise<string> | null = null;

/** Token válido, renovando quando está para vencer. */
export async function getAccessToken(): Promise<string> {
  const token = readToken();
  if (!token) throw new SpotifyError(401, "Spotify desconectado");
  if (token.expiresAt - Date.now() > 60_000) return token.access;
  if (!token.refresh) {
    logout();
    throw new SpotifyError(401, "Sessão do Spotify expirou");
  }
  refreshing ??= tokenRequest({ grant_type: "refresh_token", refresh_token: token.refresh })
    .then((data) => saveToken(data, token).access)
    .catch((e) => {
      logout();
      throw e;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T | null> {
  const access = await getAccessToken();
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${access}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  const data = text ? (JSON.parse(text) as { error?: { message?: string; reason?: string } }) : {};
  if (!res.ok) throw new SpotifyError(res.status, data.error?.message ?? `Erro ${res.status} do Spotify`);
  return data as T;
}

export async function fetchPlaylists(): Promise<Playlist[]> {
  type Raw = { items: ({ id: string; uri: string; name: string; images?: { url: string }[] | null; tracks?: { total?: number }; items?: { total?: number } } | null)[] };
  const data = await api<Raw>("/me/playlists?limit=50");
  return (data?.items ?? [])
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({ id: p.id, uri: p.uri, name: p.name, image: p.images?.[0]?.url ?? null, tracks: p.tracks?.total ?? p.items?.total ?? null }));
}

/** Busca músicas, playlists e álbuns no catálogo do Spotify. */
export async function searchCatalog(query: string, signal?: AbortSignal): Promise<SearchResults> {
  type Img = { url: string }[] | null | undefined;
  type Raw = {
    tracks?: { items: ({ id: string; uri: string; name: string; artists?: { name: string }[]; album?: { name?: string; images?: Img } } | null)[] };
    playlists?: { items: ({ id: string; uri: string; name: string; images?: Img; owner?: { display_name?: string }; tracks?: { total?: number } } | null)[] };
    albums?: { items: ({ id: string; uri: string; name: string; images?: Img; artists?: { name: string }[]; total_tracks?: number } | null)[] };
  };
  const q = new URLSearchParams({ q: query, type: "track,playlist,album", limit: "10" });
  const data = await api<Raw>(`/search?${q}`, { signal });
  const tracks: Playlist[] = (data?.tracks?.items ?? [])
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map((t) => ({
      id: t.id,
      uri: t.uri,
      name: t.name,
      image: t.album?.images?.[t.album.images.length - 1]?.url ?? t.album?.images?.[0]?.url ?? null,
      tracks: null,
      detail: (t.artists ?? []).map((x) => x.name).join(", "),
      kind: "track",
    }));
  const playlists: Playlist[] = (data?.playlists?.items ?? [])
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({ id: p.id, uri: p.uri, name: p.name, image: p.images?.[0]?.url ?? null, tracks: p.tracks?.total ?? null, detail: `Playlist${p.owner?.display_name ? ` · ${p.owner.display_name}` : ""}`, kind: "playlist" }));
  const albums: Playlist[] = (data?.albums?.items ?? [])
    .filter((a): a is NonNullable<typeof a> => !!a)
    .map((a) => ({ id: a.id, uri: a.uri, name: a.name, image: a.images?.[0]?.url ?? null, tracks: a.total_tracks ?? null, detail: `Álbum · ${(a.artists ?? []).map((x) => x.name).join(", ")}`, kind: "album" }));
  // intercala para os dois tipos aparecerem logo no começo
  const contexts: Playlist[] = [];
  for (let i = 0; i < Math.max(playlists.length, albums.length); i++) {
    if (playlists[i]) contexts.push(playlists[i]);
    if (albums[i]) contexts.push(albums[i]);
  }
  return { tracks, contexts };
}

export async function playContext(deviceId: string, contextUri: string, shuffle: boolean) {
  await api(`/me/player/shuffle?state=${shuffle}&device_id=${deviceId}`, { method: "PUT" }).catch(() => {});
  // uma música avulsa vai em "uris"; playlist e álbum vão como contexto
  const body = contextUri.startsWith("spotify:track:") ? { uris: [contextUri] } : { context_uri: contextUri };
  await api(`/me/player/play?device_id=${deviceId}`, { method: "PUT", body: JSON.stringify(body) });
}

// ---------------------------------------------------------------- Web Playback SDK

export type SdkTrack = { name: string; artists: { name: string }[]; album: { images: { url: string }[] } };
export type SdkState = { paused: boolean; track_window: { current_track: SdkTrack | null } } | null;

export type SdkPlayer = {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, cb: (payload: never) => void): void;
  togglePlay(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  nextTrack(): Promise<void>;
  previousTrack(): Promise<void>;
  activateElement?(): Promise<void>;
};

type SdkWindow = Window & {
  Spotify?: { Player: new (opts: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number }) => SdkPlayer };
  onSpotifyWebPlaybackSDKReady?: () => void;
};

let sdkLoading: Promise<void> | null = null;

export function loadSdk(): Promise<void> {
  const w = window as SdkWindow;
  if (w.Spotify) return Promise.resolve();
  sdkLoading ??= new Promise<void>((resolve, reject) => {
    w.onSpotifyWebPlaybackSDKReady = () => resolve();
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    s.async = true;
    s.onerror = () => reject(new SpotifyError(0, "Não consegui carregar o player do Spotify"));
    document.head.appendChild(s);
  });
  return sdkLoading;
}

export function createPlayer(name: string): SdkPlayer {
  const w = window as SdkWindow;
  return new w.Spotify!.Player({
    name,
    volume: 0.8,
    getOAuthToken: (cb) => {
      getAccessToken().then(cb).catch(() => {});
    },
  });
}
