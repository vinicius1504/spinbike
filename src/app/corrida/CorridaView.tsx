"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBike } from "@/components/BikeProvider";
import { TopBar } from "@/components/TopBar";
import { AutoSavedBanner, FinishButton } from "@/components/WorkoutControls";
import { DIFFICULTY, RaceSim, type Difficulty } from "@/lib/race";
import { saveWorkout } from "@/lib/history";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import { Track, WORLDS, type TimeOfDay, type WorldId } from "@/three/track";
import { setSceneDensity, type Quality } from "@/three/kit";
import s from "./corrida.module.css";

const RaceScene = dynamic(() => import("@/three/RaceScene"), {
  ssr: false,
  loading: () => <div className={s.loading}>Montando a pista…</div>,
});

type Mode = "corrida" | "passeio";
type Setup = { world: WorldId; time: TimeOfDay; mode: Mode; lengthKm: number; difficulty: Difficulty; bots: number; dogs: "nao" | "sim"; quality: Quality };

const DEFAULT_SETUP: Setup = { world: "cidade", time: "dia", mode: "corrida", lengthKm: 5, difficulty: "medio", bots: 3, dogs: "sim", quality: "auto" };
const PREF_KEY = "spinbike.corrida.v1";

function readSetup(): Setup {
  try {
    return { ...DEFAULT_SETUP, ...(JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") as Partial<Setup>) };
  } catch {
    return DEFAULT_SETUP;
  }
}

export function CorridaView() {
  const { bike, setMode, finishWorkout } = useBike();
  const [setup, setSetup] = useState<Setup>(DEFAULT_SETUP);
  const [running, setRunning] = useState<{ sim: RaceSim; setup: Setup; key: number } | null>(null);

  useEffect(() => setMode("corrida"), [setMode]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferências ficam no localStorage
    setSetup(readSetup());
  }, []);

  const start = useCallback((cfg: Setup) => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(cfg));
    } catch {
      /* ignora */
    }
    // modo leve: menos objetos de cenário
    setSceneDensity(cfg.quality === "leve" ? 0.5 : 1);
    const sim = new RaceSim({
      lengthM: cfg.mode === "corrida" ? cfg.lengthKm * 1000 : null,
      bots: cfg.mode === "corrida" ? cfg.bots : 0,
      difficulty: cfg.difficulty,
      dogs: cfg.dogs === "sim",
    });
    setRunning({ sim, setup: cfg, key: Date.now() });
  }, []);

  const getLive = useCallback(() => bike.getSnapshot().live, [bike]);

  if (!running) return <SetupScreen setup={setup} onChange={setSetup} onStart={() => start(setup)} />;

  return (
    <main className={s.page}>
      <RaceScene key={running.key} world={running.setup.world} time={running.setup.time} sim={running.sim} getLive={getLive} quality={running.setup.quality} />
      <RaceHud
        sim={running.sim}
        setup={running.setup}
        onRestart={() => start(running.setup)}
        onExit={() => setRunning(null)}
        finishWorkout={finishWorkout}
      />
      <AutoSavedBanner />
    </main>
  );
}

// ---------------------------------------------------------------- setup

function Choice<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: { v: T; label: string; text?: string }[]; onPick: (v: T) => void }) {
  return (
    <fieldset className={s.field}>
      <legend className="label">{label}</legend>
      <div className={s.options}>
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={`${s.opt} ${o.v === value ? s.optOn : ""}`} aria-pressed={o.v === value} onClick={() => onPick(o.v)}>
            <span className={s.optTitle}>{o.label}</span>
            {o.text && <span className={s.optText}>{o.text}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function SetupScreen({ setup, onChange, onStart }: { setup: Setup; onChange: (fn: (s: Setup) => Setup) => void; onStart: () => void }) {
  const set = <K extends keyof Setup>(k: K) => (v: Setup[K]) => onChange((prev) => ({ ...prev, [k]: v }));
  return (
    <main className={s.setupPage}>
      <TopBar />
      <div className={s.setupBody}>
        <h1 className={s.title}>Corrida 3D</h1>
        <Choice
          label="Pista"
          value={setup.world}
          onPick={set("world")}
          options={(Object.keys(WORLDS) as WorldId[]).map((w) => ({ v: w, label: WORLDS[w].label, text: WORLDS[w].text }))}
        />
        <div className={s.row}>
          <Choice label="Hora" value={setup.time} onPick={set("time")} options={[{ v: "dia", label: "Dia" }, { v: "noite", label: "Noite" }]} />
          <Choice
            label="Modo"
            value={setup.mode}
            onPick={set("mode")}
            options={[
              { v: "corrida", label: "Corrida", text: "Contra bots, com chegada" },
              { v: "passeio", label: "Passeio", text: "Pedalar livre, sem fim" },
            ]}
          />
        </div>
        {setup.mode === "corrida" && (
          <div className={s.row}>
            <Choice label="Distância" value={setup.lengthKm} onPick={set("lengthKm")} options={[2, 5, 10, 20].map((k) => ({ v: k, label: `${k} km` }))} />
            <Choice
              label="Bots"
              value={setup.difficulty}
              onPick={set("difficulty")}
              options={(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => ({ v: d, label: DIFFICULTY[d].label, text: `~${DIFFICULTY[d].baseKmh} km/h` }))}
            />
            <Choice label="Quantos" value={setup.bots} onPick={set("bots")} options={[1, 3, 5].map((n) => ({ v: n, label: String(n) }))} />
          </div>
        )}
        <Choice
          label="Cachorros"
          value={setup.dogs}
          onPick={set("dogs")}
          options={[
            { v: "sim", label: "Jacan e Zarah", text: setup.mode === "corrida" ? "O salsicha e a pit monster entram na disputa" : "O salsicha e a pit monster correm do seu lado" },
            { v: "nao", label: "Sem cachorros" },
          ]}
        />
        <Choice
          label="Gráficos"
          value={setup.quality}
          onPick={set("quality")}
          options={[
            { v: "auto", label: "Automático", text: "Reduz sombras e resolução se começar a travar" },
            { v: "leve", label: "Leve", text: "Sem sombras e com menos cenário, para TV ou notebook fraco" },
            { v: "alta", label: "Alto", text: "Sombras melhores e mais nitidez" },
          ]}
        />
        <div className={s.startRow}>
          <button type="button" className={`pill pill-accent ${s.startBtn}`} onClick={onStart}>
            Ir para a largada
          </button>
          <span className={s.muted}>Começa quando você pedalar.</span>
        </div>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- HUD

function RaceHud({
  sim,
  setup,
  onRestart,
  onExit,
  finishWorkout,
}: {
  sim: RaceSim;
  setup: Setup;
  onRestart: () => void;
  onExit: () => void;
  finishWorkout: () => ReturnType<ReturnType<typeof useBike>["finishWorkout"]>;
}) {
  const { snap } = useBike();
  const [, setTick] = useState(0);
  const [savedId, setSavedId] = useState<string | null>(null);
  const savedRef = useRef(false);
  const lapLength = useMemo(() => new Track(setup.world).length, [setup.world]);

  // o 3D anda a 60 fps; o painel só precisa de ~4 atualizações por segundo
  useEffect(() => {
    const id = setInterval(() => {
      setTick((t) => t + 1);
      // cruzou a chegada: salva o treino com o resultado
      if (sim.finished && !savedRef.current) {
        savedRef.current = true;
        const summary = finishWorkout();
        if (summary) {
          const withRace = {
            ...summary,
            race: {
              place: sim.playerPosition(),
              of: sim.racers.length,
              lengthM: sim.lengthM ?? 0,
              timeS: Math.round(sim.player.finishTimeS ?? sim.elapsedS),
              world: setup.world,
            },
          };
          saveWorkout(withRace);
          setSavedId(withRace.id);
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [sim, finishWorkout, setup.world]);

  const l = snap.live;
  const standings = sim.standings();
  const pos = sim.playerPosition();
  const me = sim.player;
  const isRace = sim.lengthM !== null;
  const remaining = isRace ? Math.max(0, (sim.lengthM ?? 0) - me.distanceM) : 0;
  const lap = Math.floor(me.distanceM / lapLength) + 1;
  const dist = fmtDistance(me.distanceM);

  return (
    <>
      <TopBar overlay backLabel="Sair" onBack={onExit}>
        {isRace ? (
          <div className={s.progress}>
            <div className={s.progressText}>
              <span>Corrida de {setup.lengthKm} km</span>
              <span>{Object.values(fmtDistance(remaining)).join(" ")} restantes</span>
            </div>
            <div className={s.track} aria-hidden="true">
              <div className={s.fill} style={{ width: `${(me.distanceM / (sim.lengthM ?? 1)) * 100}%` }} />
              {sim.racers.filter((r) => !r.isPlayer).map((r) => (
                <span key={r.id} className={s.marker} style={{ left: `${(r.distanceM / (sim.lengthM ?? 1)) * 100}%`, background: r.color }} />
              ))}
            </div>
          </div>
        ) : (
          <span className={`pill ${s.glass}`}>
            Passeio · volta {lap} · {dist.value} {dist.unit}
          </span>
        )}
        {isRace && (
          <span className={`num ${s.place}`}>
            {pos}º <span className={`unit ${s.placeOf}`}>de {sim.racers.length}</span>
          </span>
        )}
        {!isRace && <FinishButton />}
      </TopBar>

      {isRace && (
        <aside className={s.board} aria-label="Posições">
          <span className="label">Posições</span>
          {standings.map((r, i) => {
            const gap = r.distanceM - me.distanceM;
            return (
              <div key={r.id} className={`${s.boardRow} ${r.isPlayer ? s.boardMe : ""}`}>
                <span>
                  <span style={{ color: r.color, fontWeight: 700 }}>{i + 1}</span>&nbsp;&nbsp;{r.name}
                </span>
                <span className={s.muted}>
                  {r.isPlayer ? "—" : r.finishTimeS !== null ? fmtTime(r.finishTimeS) : `${gap >= 0 ? "+" : "−"}${Math.abs(Math.round(gap))} m`}
                </span>
              </div>
            );
          })}
        </aside>
      )}

      {!sim.started && (
        <div className={s.center}>
          <span className={s.bigCall}>Pedale para largar</span>
          <span className={s.muted}>{snap.status === "connected" || snap.status === "demo" ? "Tudo pronto." : "Conecte a bike primeiro."}</span>
        </div>
      )}

      {sim.finished && (
        <div className={s.resultsWrap} role="dialog" aria-label="Resultado da corrida">
          <div className={s.results}>
            <span className="label">Chegada · {WORLDS[setup.world].label}</span>
            <h2 className={s.resultTitle}>{pos === 1 ? "Você venceu!" : `${pos}º lugar`}</h2>
            <p className={s.muted}>
              {setup.lengthKm} km em {fmtTime(me.finishTimeS ?? sim.elapsedS)} · média {fmtSpeed(((sim.lengthM ?? 0) / Math.max(1, me.finishTimeS ?? 1)) * 3.6)} km/h
            </p>
            <div className={s.resultActions}>
              <button type="button" className="pill pill-accent" onClick={onRestart}>Correr de novo</button>
              {savedId && <Link href={`/historico#${savedId}`} className="pill">Ver resumo</Link>}
              <button type="button" className="pill" onClick={onExit}>Trocar pista</button>
            </div>
          </div>
        </div>
      )}

      <div className={s.hud}>
        <Metric label="Cadência" value={String(Math.round(l.cadenceRpm))} unit="rpm" accent />
        <Metric label="Velocidade" value={fmtSpeed(l.speedKmh)} unit="km/h" />
        <Metric label="Batimento" value={l.heartRateBpm > 0 ? String(l.heartRateBpm) : "—"} unit="bpm" heart />
        <Metric label="Tempo" value={fmtTime(sim.elapsedS)} />
      </div>
    </>
  );
}

function Metric({ label, value, unit, accent, heart }: { label: string; value: string; unit?: string; accent?: boolean; heart?: boolean }) {
  return (
    <div className={s.metric}>
      <span className="label">{label}</span>
      <span className={`num ${s.metricValue}`} style={{ color: accent ? "var(--accent)" : heart ? "var(--heart)" : undefined }}>
        {value} {unit && <span className={`unit ${s.metricUnit}`}>{unit}</span>}
      </span>
    </div>
  );
}
