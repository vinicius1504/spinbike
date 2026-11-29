"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBike } from "./BikeProvider";
import {
  SPOTIFY_CLIENT_ID,
  beginLogin,
  createPlayer,
  fetchPlaylists,
  hasSession,
  loadSdk,
  logout as clearSession,
  playContext,
  type Playlist,
  type SdkPlayer,
  type SdkState,
} from "@/lib/spotify";

export type MusicStatus = "unconfigured" | "disconnected" | "connecting" | "ready" | "error";
export type NowPlaying = { name: string; artist: string; image: string | null };

type Ctx = {
  status: MusicStatus;
  error: string | null;
  playlists: Playlist[];
  selected: Playlist | null;
  shuffle: boolean;
  track: NowPlaying | null;
  paused: boolean;
  login: () => void;
  logout: () => void;
  select: (p: Playlist | null) => void;
  setShuffle: (v: boolean) => void;
  /** toca a playlist escolhida do começo */
  start: () => void;
  /** escolhe e já toca (música, playlist ou álbum) */
  play: (p: Playlist) => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
};

const SpotifyCtx = createContext<Ctx | null>(null);
const K_PREFS = "spinbike.spotify.prefs";

function savePrefs(patch: { playlistId?: string | null; playlist?: Playlist | null; shuffle?: boolean }) {
  try {
    localStorage.setItem(K_PREFS, JSON.stringify({ ...JSON.parse(localStorage.getItem(K_PREFS) ?? "{}"), ...patch }));
  } catch {
    /* ignora */
  }
}

function describe(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/premium/i.test(msg)) return "O Spotify só deixa tocar por aqui em conta Premium.";
  return msg;
}

export function SpotifyProvider({ children }: { children: ReactNode }) {
  const { workoutStartedAt } = useBike();
  const [status, setStatus] = useState<MusicStatus>(SPOTIFY_CLIENT_ID ? "disconnected" : "unconfigured");
  const [error, setError] = useState<string | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selected, setSelected] = useState<Playlist | null>(null);
  const [shuffle, setShuffleState] = useState(true);
  const [track, setTrack] = useState<NowPlaying | null>(null);
  const [paused, setPaused] = useState(true);
  const player = useRef<SdkPlayer | null>(null);
  const deviceId = useRef<string | null>(null);
  const started = useRef(false);

  const fail = useCallback((e: unknown) => {
    setError(describe(e));
    setStatus("error");
  }, []);

  const connect = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    try {
      const [lists] = await Promise.all([fetchPlaylists(), loadSdk()]);
      setPlaylists(lists);
      try {
        const prefs = JSON.parse(localStorage.getItem(K_PREFS) ?? "{}") as { playlistId?: string; playlist?: Playlist | null; shuffle?: boolean };
        // a escolha pode ser uma playlist sua ou um resultado da busca (salvo inteiro)
        setSelected(lists.find((p) => p.id === prefs.playlistId) ?? prefs.playlist ?? null);
        if (typeof prefs.shuffle === "boolean") setShuffleState(prefs.shuffle);
      } catch {
        /* sem preferências */
      }
      if (player.current) return;
      const p = createPlayer("SpinBike");
      player.current = p;
      p.addListener("ready", ((d: { device_id: string }) => {
        deviceId.current = d.device_id;
        setStatus("ready");
      }) as never);
      p.addListener("not_ready", (() => {
        deviceId.current = null;
      }) as never);
      p.addListener("player_state_changed", ((s: SdkState) => {
        const t = s?.track_window.current_track;
        setPaused(s?.paused ?? true);
        setTrack(t ? { name: t.name, artist: t.artists.map((a) => a.name).join(", "), image: t.album.images[0]?.url ?? null } : null);
      }) as never);
      for (const ev of ["initialization_error", "authentication_error", "account_error", "playback_error"]) {
        p.addListener(ev, ((e: { message: string }) => {
          if (ev === "playback_error") setError(describe(e.message));
          else fail(ev === "account_error" ? "premium" : e.message);
        }) as never);
      }
      const ok = await p.connect();
      if (!ok) throw new Error("O player do Spotify não conectou neste navegador.");
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  // sessão salva ou retorno do login em 127.0.0.1
  useEffect(() => {
    if (!SPOTIFY_CLIENT_ID) return;
    if (new URLSearchParams(location.search).get("spotify") === "login") {
      history.replaceState(null, "", location.pathname);
      void beginLogin(location.pathname);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a sessão fica no localStorage
    if (hasSession()) void connect();
  }, [connect]);

  const start = useCallback(async () => {
    if (!selected || !deviceId.current) return;
    try {
      await player.current?.activateElement?.();
      await playContext(deviceId.current, selected.uri, shuffle);
      started.current = true;
      setError(null);
    } catch (e) {
      setError(describe(e));
    }
  }, [selected, shuffle]);

  const play = useCallback(
    async (p: Playlist) => {
      setSelected(p);
      savePrefs({ playlistId: p.id, playlist: p });
      if (!deviceId.current) return;
      try {
        await player.current?.activateElement?.();
        await playContext(deviceId.current, p.uri, shuffle);
        started.current = true;
        setError(null);
      } catch (e) {
        setError(describe(e));
      }
    },
    [shuffle],
  );

  // a música acompanha o treino: começa na primeira pedalada e pausa ao encerrar
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  }, [start]);
  useEffect(() => {
    if (workoutStartedAt) {
      if (!started.current) void startRef.current();
      else void player.current?.resume().catch(() => {});
    } else if (started.current) {
      void player.current?.pause().catch(() => {});
    }
  }, [workoutStartedAt]);

  useEffect(() => () => player.current?.disconnect(), []);


  const value = useMemo<Ctx>(
    () => ({
      status,
      error,
      playlists,
      selected,
      shuffle,
      track,
      paused,
      login: () => void beginLogin(),
      logout: () => {
        player.current?.disconnect();
        player.current = null;
        deviceId.current = null;
        started.current = false;
        clearSession();
        setPlaylists([]);
        setSelected(null);
        setTrack(null);
        setStatus("disconnected");
      },
      select: (p) => {
        setSelected(p);
        started.current = false;
        savePrefs({ playlistId: p?.id ?? null, playlist: p });
        // o clique libera o áudio do navegador para a música começar sozinha depois
        void player.current?.activateElement?.();
      },
      setShuffle: (v) => {
        setShuffleState(v);
        savePrefs({ shuffle: v });
      },
      start: () => void start(),
      play: (p) => void play(p),
      toggle: () => {
        if (!started.current) void start();
        else void player.current?.togglePlay().catch(() => {});
      },
      next: () => void player.current?.nextTrack().catch(() => {}),
      previous: () => void player.current?.previousTrack().catch(() => {}),
    }),
    [status, error, playlists, selected, shuffle, track, paused, start, play],
  );

  return <SpotifyCtx.Provider value={value}>{children}</SpotifyCtx.Provider>;
}

export function useSpotify() {
  const ctx = useContext(SpotifyCtx);
  if (!ctx) throw new Error("useSpotify precisa estar dentro de <SpotifyProvider>");
  return ctx;
}
