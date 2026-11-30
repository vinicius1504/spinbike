"use client";

/* eslint-disable @next/next/no-img-element -- miniaturas pequenas vindas do YouTube */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TopBar } from "@/components/TopBar";
import { useBike } from "@/components/BikeProvider";
import { AutoSavedBanner, FinishButton } from "@/components/WorkoutControls";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import {
  YOUTUBE_API_KEY,
  YT_STATE,
  clampYouTubeRate,
  describeYouTubeError,
  loadSavedVideos,
  loadYouTubeApi,
  parseYouTubeId,
  saveVideos,
  searchYouTube,
  type YTPlayer,
  type YouTubeVideo,
} from "@/lib/youtube";
import s from "./cenario.module.css";

export type VideoItem = { src: string; name: string };

/** Um cenário é um arquivo de vídeo (pasta do app ou do computador) ou um vídeo do YouTube. */
type Scene = { kind: "file"; src: string; name: string } | { kind: "youtube"; id: string; name: string };
const sceneKey = (sc: Scene) => (sc.kind === "file" ? sc.src : `yt:${sc.id}`);

const PREF_KEY = "spinbike.cenario.v1";
const MIN_RATE = 0.3;
const MAX_RATE = 2.5;
const STOP_AFTER_MS = 1200;
/** o YouTube engasga se a velocidade muda o tempo todo: no máximo uma troca a cada ~0,8 s */
const YT_RATE_EVERY_MS = 800;

type Prefs = { src?: string; refSpeed?: number };
function readPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") as Prefs;
  } catch {
    return {};
  }
}
function writePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ ...readPrefs(), ...p }));
  } catch {
    /* ignora */
  }
}

export function CenarioView({ videos }: { videos: VideoItem[] }) {
  const { snap, setMode } = useBike();
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytHost = useRef<HTMLDivElement>(null);
  const ytPlayer = useRef<YTPlayer | null>(null);
  const [localVideos, setLocalVideos] = useState<VideoItem[]>([]);
  const [saved, setSaved] = useState<YouTubeVideo[]>([]);
  const [current, setCurrent] = useState<Scene | null>(null);
  const [picking, setPicking] = useState(false);
  const [refSpeed, setRefSpeed] = useState(20);
  const [rate, setRate] = useState(1);
  const [paused, setPaused] = useState(true);
  const [videoError, setVideoError] = useState<string | null>(null);

  const speedRef = useRef(0);
  const refSpeedRef = useRef(refSpeed);
  useEffect(() => {
    speedRef.current = snap.live.speedKmh;
  }, [snap.live.speedKmh]);
  useEffect(() => {
    refSpeedRef.current = refSpeed;
  }, [refSpeed]);

  useEffect(() => setMode("cenario"), [setMode]);

  // restaura o último cenário escolhido (arquivo da pasta ou YouTube salvo)
  useEffect(() => {
    const p = readPrefs();
    const yt = loadSavedVideos();
    /* eslint-disable react-hooks/set-state-in-effect -- preferências ficam no localStorage */
    setSaved(yt);
    const files: Scene[] = videos.map((v) => ({ kind: "file", ...v }));
    const tubes: Scene[] = yt.map((v) => ({ kind: "youtube", id: v.id, name: v.title }));
    const found = [...files, ...tubes].find((sc) => sceneKey(sc) === p.src) ?? files[0] ?? tubes[0] ?? null;
    setCurrent(found);
    setPicking(!found);
    if (p.refSpeed) setRefSpeed(p.refSpeed);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [videos]);

  // libera os arquivos locais ao sair
  useEffect(() => () => localVideos.forEach((v) => URL.revokeObjectURL(v.src)), [localVideos]);

  // cria o player do YouTube quando o cenário escolhido é do YouTube
  const ytId = current?.kind === "youtube" ? current.id : null;
  useEffect(() => {
    if (!ytId || !ytHost.current) return;
    let cancelled = false;
    const mount = document.createElement("div");
    ytHost.current.appendChild(mount);
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        ytPlayer.current = new YT.Player(mount, {
          videoId: ytId,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            loop: 1,
            playlist: ytId,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            mute: 1,
          },
          events: {
            onReady: (e) => {
              e.target.mute();
              setVideoError(null);
            },
            onError: (e) => setVideoError(describeYouTubeError(e.data)),
          },
        });
      })
      .catch((e: Error) => !cancelled && setVideoError(e.message));
    return () => {
      cancelled = true;
      try {
        ytPlayer.current?.destroy();
      } catch {
        /* ignora */
      }
      ytPlayer.current = null;
      mount.remove();
    };
  }, [ytId]);

  // velocidade da pedalada → velocidade do vídeo, suavizada; pausa quando para
  useEffect(() => {
    let raf = 0;
    let smooth = 1;
    let lastMovingAt = 0;
    let lastT = performance.now();
    let shownRate = 1;
    let shownPaused = true;
    let ytRateAt = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.2, (t - lastT) / 1000);
      lastT = t;
      const speed = speedRef.current;
      if (speed > 0.5) lastMovingAt = t;
      const moving = t - lastMovingAt < STOP_AFTER_MS;
      const target = Math.min(MAX_RATE, Math.max(MIN_RATE, speed / refSpeedRef.current));
      smooth += (target - smooth) * (1 - Math.exp(-dt * 1.5)); // ~0,7 s para acompanhar
      let applied = smooth;

      const v = videoRef.current;
      const yt = ytPlayer.current;
      if (v) {
        if (moving) {
          if (Math.abs(v.playbackRate - smooth) > 0.02) v.playbackRate = smooth;
          if (v.paused && v.readyState >= 2) void v.play().catch(() => {});
        } else if (!v.paused) {
          v.pause();
        }
      } else if (yt?.getPlayerState) {
        try {
          const state = yt.getPlayerState();
          applied = clampYouTubeRate(smooth);
          if (moving) {
            if (t - ytRateAt > YT_RATE_EVERY_MS && Math.abs(yt.getPlaybackRate() - applied) >= 0.05) {
              yt.setPlaybackRate(applied);
              ytRateAt = t;
            }
            if (state !== YT_STATE.PLAYING && state !== YT_STATE.BUFFERING) yt.playVideo();
          } else if (state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING) {
            yt.pauseVideo();
          }
        } catch {
          /* player ainda montando */
        }
      }

      if (Math.abs(shownRate - applied) > 0.05 || shownPaused !== !moving) {
        shownRate = applied;
        shownPaused = !moving;
        setRate(Math.round(applied * 10) / 10);
        setPaused(!moving);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const choose = (sc: Scene) => {
    setVideoError(null);
    setCurrent(sc);
    setPicking(false);
    if (!(sc.kind === "file" && sc.src.startsWith("blob:"))) writePrefs({ src: sceneKey(sc) });
  };

  const onFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const added = Array.from(files).map((f) => ({ src: URL.createObjectURL(f), name: f.name.replace(/\.[^.]+$/, "") }));
    setLocalVideos((prev) => [...prev, ...added]);
    choose({ kind: "file", ...added[0] });
  };

  const addYouTube = (v: YouTubeVideo) => {
    const next = [v, ...saved.filter((x) => x.id !== v.id)];
    setSaved(next);
    saveVideos(next);
    choose({ kind: "youtube", id: v.id, name: v.title });
  };

  const removeYouTube = (id: string) => {
    const next = saved.filter((x) => x.id !== id);
    setSaved(next);
    saveVideos(next);
  };

  const l = snap.live;
  const dist = fmtDistance(l.distanceM);
  const files = [...videos, ...localVideos];

  return (
    <main className={s.page}>
      {current?.kind === "file" ? (
        <video
          key={current.src}
          ref={videoRef}
          className={s.video}
          src={current.src}
          muted
          loop
          playsInline
          preload="auto"
          onError={() => setVideoError(`Não consegui abrir “${current.name}”. Use .mp4 (H.264) ou .webm.`)}
          onLoadedData={() => setVideoError(null)}
        />
      ) : (
        <div className={s.video} />
      )}
      {current?.kind === "youtube" && <div key={current.id} ref={ytHost} className={s.yt} aria-hidden="true" />}

      <TopBar overlay>
        {current && (
          <span className={`pill ${s.glass} ${s.sceneName}`}>
            {current.name} · vídeo {rate.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}×
          </span>
        )}
        <button type="button" className={`pill ${s.glass}`} onClick={() => setPicking(true)}>
          {current ? "Trocar vídeo" : "Escolher vídeo"}
        </button>
        <FinishButton />
      </TopBar>

      {!picking &&
        (videoError ? (
          <div className={s.paused} role="alert">
            {videoError}
          </div>
        ) : current ? (
          paused && <div className={s.paused}>Pausado · pedale para continuar</div>
        ) : (
          <button type="button" className={`pill pill-accent ${s.emptyCta}`} onClick={() => setPicking(true)}>
            Escolher o cenário
          </button>
        ))}

      {picking && (
        <Picker
          files={files}
          saved={saved}
          current={current}
          refSpeed={refSpeed}
          onRefSpeed={(n) => {
            setRefSpeed(n);
            writePrefs({ refSpeed: n });
          }}
          onChoose={choose}
          onFiles={onFiles}
          onAddYouTube={addYouTube}
          onRemoveYouTube={removeYouTube}
          onClose={() => setPicking(false)}
        />
      )}

      <div className={s.hud}>
        <div className={`${s.hudBox} ${s.hudMain}`}>
          <span className="label">Cadência</span>
          <span className={`num ${s.cad}`}>
            {Math.round(l.cadenceRpm)} <span className={`unit ${s.unitL}`}>rpm</span>
          </span>
        </div>
        <div className={`${s.hudBox} ${s.hudGrid}`}>
          <Item label="Velocidade" value={fmtSpeed(l.speedKmh)} unit="km/h" />
          <Item label="Batimento" value={l.heartRateBpm > 0 ? String(l.heartRateBpm) : "—"} unit="bpm" heart />
          <Item label="Distância" value={dist.value} unit={dist.unit} />
          <Item label="Tempo" value={fmtTime(l.elapsedS)} />
        </div>
      </div>
      <AutoSavedBanner />
    </main>
  );
}

function Picker({
  files,
  saved,
  current,
  refSpeed,
  onRefSpeed,
  onChoose,
  onFiles,
  onAddYouTube,
  onRemoveYouTube,
  onClose,
}: {
  files: VideoItem[];
  saved: YouTubeVideo[];
  current: Scene | null;
  refSpeed: number;
  onRefSpeed: (n: number) => void;
  onChoose: (sc: Scene) => void;
  onFiles: (f: FileList | null) => void;
  onAddYouTube: (v: YouTubeVideo) => void;
  onRemoveYouTube: (id: string) => void;
  onClose: () => void;
}) {
  const [linkError, setLinkError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YouTubeVideo[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const curKey = current ? sceneKey(current) : null;

  const addLink = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = parseYouTubeId(String(f.get("link") ?? ""));
    if (!id) return setLinkError("Não reconheci o link. Cole o endereço do vídeo, ex.: youtube.com/watch?v=…");
    const title = String(f.get("title") ?? "").trim() || "Vídeo do YouTube";
    setLinkError(null);
    e.currentTarget.reset();
    onAddYouTube({ id, title, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` });
  };

  const search = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      setResults(await searchYouTube(q));
    } catch (err) {
      setSearchError((err as Error).message);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className={s.pickerWrap} role="dialog" aria-modal="true" aria-labelledby="cenario-titulo">
      <div className={s.picker}>
        <div className={s.pickerHead}>
          <h2 id="cenario-titulo" className={s.pickerTitle}>Escolha o cenário</h2>
          <button type="button" className={s.close} aria-label="Fechar" onClick={onClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div className={s.pickerBody}>
          <section className={s.section}>
            <h3 className={s.sectionTitle}>YouTube</h3>
            <p className={s.muted}>Toca direto do YouTube (precisa de internet). Procure vídeos de pedal em primeira pessoa, tipo “cycling POV 4K”.</p>

            {YOUTUBE_API_KEY && (
              <form className={s.row} onSubmit={search}>
                <label className={s.grow}>
                  <span className="sr-only">Buscar no YouTube</span>
                  <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar: cycling POV, estrada da serra…" />
                </label>
                <button type="submit" className="pill pill-accent" disabled={searching}>{searching ? "Buscando…" : "Buscar"}</button>
              </form>
            )}
            {searchError && <p className={s.error}>{searchError}</p>}
            {results && (
              <ul className={s.thumbs}>
                {results.length === 0 && <li className={s.muted}>Nada encontrado.</li>}
                {results.map((v) => (
                  <li key={v.id}>
                    <button type="button" className={s.thumb} onClick={() => onAddYouTube(v)}>
                      {v.thumb ? <img src={v.thumb} alt="" loading="lazy" /> : <span className={s.thumbEmpty} />}
                      <span className={s.thumbTitle}>{v.title}</span>
                      {v.channel && <span className={s.thumbSub}>{v.channel}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form className={s.row} onSubmit={addLink}>
              <label className={s.grow}>
                <span className="sr-only">Link do vídeo</span>
                <input className={s.input} name="link" inputMode="url" autoComplete="off" placeholder="Cole o link do vídeo do YouTube" />
              </label>
              <label className={s.titleField}>
                <span className="sr-only">Nome do cenário</span>
                <input className={s.input} name="title" maxLength={60} autoComplete="off" placeholder="Nome (opcional)" />
              </label>
              <button type="submit" className="pill">Adicionar</button>
            </form>
            {linkError && <p className={s.error}>{linkError}</p>}

            {saved.length > 0 && (
              <ul className={s.thumbs}>
                {saved.map((v) => {
                  const on = curKey === `yt:${v.id}`;
                  return (
                    <li key={v.id} className={s.thumbItem}>
                      <button type="button" className={`${s.thumb} ${on ? s.videoOn : ""}`} aria-pressed={on} onClick={() => onChoose({ kind: "youtube", id: v.id, name: v.title })}>
                        <img src={v.thumb ?? `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                        <span className={s.thumbTitle}>{v.title}</span>
                      </button>
                      <button type="button" className={s.remove} aria-label={`Remover ${v.title}`} onClick={() => onRemoveYouTube(v.id)}>×</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={s.section}>
            <h3 className={s.sectionTitle}>Vídeos neste aparelho</h3>
            {files.length > 0 ? (
              <ul className={s.videoList}>
                {files.map((v) => (
                  <li key={v.src}>
                    <button type="button" className={`${s.videoItem} ${curKey === v.src ? s.videoOn : ""}`} onClick={() => onChoose({ kind: "file", ...v })}>
                      {v.name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.muted}>Funcionam sem internet. Abra um .mp4 do computador ou coloque arquivos na pasta <code>public/videos</code> do app.</p>
            )}
            <label className={`pill ${s.fileBtn}`}>
              Abrir vídeo do computador
              <input type="file" accept="video/*" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            </label>
          </section>

          <label className={s.refRow}>
            <span>O vídeo anda em velocidade normal a</span>
            <select value={refSpeed} onChange={(e) => onRefSpeed(Number(e.target.value))}>
              {[15, 20, 25, 30].map((n) => (
                <option key={n} value={n}>{n} km/h</option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}

function Item({ label, value, unit, heart }: { label: string; value: string; unit?: string; heart?: boolean }) {
  return (
    <div className={s.item}>
      <span className="label">{label}</span>
      <span className={`num ${s.itemValue}`} style={heart ? { color: "var(--heart)" } : undefined}>
        {value} {unit && <span className={`unit ${s.unitS}`}>{unit}</span>}
      </span>
    </div>
  );
}
