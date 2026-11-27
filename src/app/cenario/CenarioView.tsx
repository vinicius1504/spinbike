"use client";

import { useEffect, useRef, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { useBike } from "@/components/BikeProvider";
import { AutoSavedBanner, FinishButton } from "@/components/WorkoutControls";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import s from "./cenario.module.css";

export type VideoItem = { src: string; name: string };

const PREF_KEY = "spinbike.cenario.v1";
const MIN_RATE = 0.3;
const MAX_RATE = 2.5;
const STOP_AFTER_MS = 1200;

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
  const [localVideos, setLocalVideos] = useState<VideoItem[]>([]);
  const [current, setCurrent] = useState<VideoItem | null>(null);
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

  // restaura o último vídeo escolhido
  useEffect(() => {
    const p = readPrefs();
    const found = videos.find((v) => v.src === p.src) ?? videos[0] ?? null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferências ficam no localStorage
    setCurrent(found);
    setPicking(!found);
    if (p.refSpeed) setRefSpeed(p.refSpeed);
  }, [videos]);

  // libera os arquivos locais ao sair
  useEffect(() => () => localVideos.forEach((v) => URL.revokeObjectURL(v.src)), [localVideos]);

  // velocidade da pedalada → velocidade do vídeo, suavizada; pausa quando para
  useEffect(() => {
    let raf = 0;
    let smooth = 1;
    let lastMovingAt = 0;
    let lastT = performance.now();
    let shownRate = 1;
    const tick = (t: number) => {
      const dt = Math.min(0.2, (t - lastT) / 1000);
      lastT = t;
      const v = videoRef.current;
      const speed = speedRef.current;
      if (v) {
        if (speed > 0.5) lastMovingAt = t;
        const moving = t - lastMovingAt < STOP_AFTER_MS;
        const target = Math.min(MAX_RATE, Math.max(MIN_RATE, speed / refSpeedRef.current));
        smooth += (target - smooth) * (1 - Math.exp(-dt * 1.5)); // ~0,7 s para acompanhar
        if (moving) {
          if (Math.abs(v.playbackRate - smooth) > 0.02) v.playbackRate = smooth;
          if (v.paused && v.readyState >= 2) void v.play().catch(() => {});
        } else if (!v.paused) {
          v.pause();
        }
        if (Math.abs(shownRate - smooth) > 0.05 || v.paused !== !moving) {
          shownRate = smooth;
          setRate(Math.round(smooth * 10) / 10);
          setPaused(!moving);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const choose = (v: VideoItem) => {
    setCurrent(v);
    setPicking(false);
    if (!v.src.startsWith("blob:")) writePrefs({ src: v.src });
  };

  const onFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const added = Array.from(files).map((f) => ({ src: URL.createObjectURL(f), name: f.name.replace(/\.[^.]+$/, "") }));
    setLocalVideos((prev) => [...prev, ...added]);
    choose(added[0]);
  };

  const l = snap.live;
  const dist = fmtDistance(l.distanceM);
  const all = [...videos, ...localVideos];

  return (
    <main className={s.page}>
      {current ? (
        <video
          key={current.src}
          ref={videoRef}
          className={s.video}
          src={current.src}
          muted
          loop
          playsInline
          preload="auto"
          onError={() => setVideoError(current.name)}
          onLoadedData={() => setVideoError(null)}
        />
      ) : (
        <div className={s.video} />
      )}

      <TopBar overlay>
        {current && (
          <span className={`pill ${s.glass}`}>
            {current.name} · vídeo {rate.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}×
          </span>
        )}
        <button type="button" className={`pill ${s.glass}`} onClick={() => setPicking(true)}>
          Trocar vídeo
        </button>
        <FinishButton />
      </TopBar>

      {videoError && !picking ? (
        <div className={s.paused} role="alert">
          Não consegui abrir “{videoError}”. Use .mp4 (H.264) ou .webm.
        </div>
      ) : (
        current && paused && !picking && <div className={s.paused}>Pausado · pedale para continuar</div>
      )}

      {picking && (
        <div className={s.pickerWrap} role="dialog" aria-label="Escolher vídeo">
          <div className={s.picker}>
            <h2 className={s.pickerTitle}>Escolha o cenário</h2>
            {all.length > 0 ? (
              <ul className={s.videoList}>
                {all.map((v) => (
                  <li key={v.src}>
                    <button type="button" className={`${s.videoItem} ${current?.src === v.src ? s.videoOn : ""}`} onClick={() => choose(v)}>
                      {v.name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.muted}>
                Nenhum vídeo em <code>public/videos</code>. Coloque arquivos .mp4 lá ou abra um do computador.
              </p>
            )}
            <label className={`pill ${s.fileBtn}`}>
              Abrir vídeo do computador
              <input type="file" accept="video/*" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            </label>
            <label className={s.refRow}>
              <span>O vídeo anda em velocidade normal a</span>
              <select
                value={refSpeed}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setRefSpeed(n);
                  writePrefs({ refSpeed: n });
                }}
              >
                {[15, 20, 25, 30].map((n) => (
                  <option key={n} value={n}>{n} km/h</option>
                ))}
              </select>
            </label>
            {current && (
              <button type="button" className="pill" onClick={() => setPicking(false)}>
                Fechar
              </button>
            )}
          </div>
        </div>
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
