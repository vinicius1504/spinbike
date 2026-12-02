"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { BikeClient, type BikeSnapshot } from "@/lib/bike";
import { WorkoutTracker, type WorkoutMode, type WorkoutSummary } from "@/lib/workout";
import { saveWorkout } from "@/lib/history";

type Ctx = {
  bike: BikeClient;
  snap: BikeSnapshot;
  workoutStartedAt: number | null;
  /** Último treino salvo automaticamente (bike voltou a "Parada"). */
  autoSaved: WorkoutSummary | null;
  dismissAutoSaved: () => void;
  finishWorkout: () => WorkoutSummary | null;
  setMode: (m: WorkoutMode) => void;
};

const BikeCtx = createContext<Ctx | null>(null);

let singleton: BikeClient | null = null;
function getClient() {
  if (!singleton) singleton = new BikeClient();
  return singleton;
}

const SERVER_SNAPSHOT: BikeSnapshot = {
  status: "idle",
  deviceName: null,
  error: null,
  live: {
    speedKmh: 0, cadenceRpm: 0, distanceM: 0, powerW: 0, energyKcal: 0,
    heartRateBpm: 0, elapsedS: 0, resistance: 0, trainingStatus: null, lastPacketAt: 0,
  },
  workoutSignal: { kind: null, at: 0 },
};

/** tempo parado (sem girar o pedal) até o treino ser encerrado e salvo sozinho */
const IDLE_FINISH_MS = 60_000;

export function BikeProvider({ children }: { children: ReactNode }) {
  const bike = getClient();
  const snap = useSyncExternalStore(bike.subscribe, bike.getSnapshot, () => SERVER_SNAPSHOT);
  const tracker = useRef(new WorkoutTracker());
  const [workoutStartedAt, setWorkoutStartedAt] = useState<number | null>(null);
  const [autoSaved, setAutoSaved] = useState<WorkoutSummary | null>(null);
  const prevElapsed = useRef(0);

  const finishWorkout = useCallback(() => {
    const summary = tracker.current.finish();
    setWorkoutStartedAt(null);
    if (summary) saveWorkout(summary);
    return summary;
  }, []);

  // modo TV: fica tentando a bike já autorizada até conectar (ligou o notebook, ligou a bike)
  useEffect(() => {
    bike.startAutoRestore();
    return () => bike.stopAutoRestore();
  }, [bike]);

  // alimenta o treino com cada leitura da bike
  useEffect(() => {
    let lastLive = bike.getSnapshot().live;
    let lastSignalAt = bike.getSnapshot().workoutSignal.at;
    return bike.subscribe(() => {
      const cur = bike.getSnapshot();

      // a bike avisou que voltou a "Parada": fecha e salva
      if (cur.workoutSignal.at !== lastSignalAt) {
        lastSignalAt = cur.workoutSignal.at;
        if (cur.workoutSignal.kind === "idle" && tracker.current.active) {
          const s = finishWorkout();
          if (s) setAutoSaved(s);
        }
      }

      const live = cur.live;
      if (live === lastLive || !live.lastPacketAt) return;
      lastLive = live;
      // contadores da bike zeraram no meio do treino → treino novo no painel
      if (tracker.current.active && prevElapsed.current > 30 && live.elapsedS + 5 < prevElapsed.current) {
        const s = finishWorkout();
        if (s) setAutoSaved(s);
      }
      prevElapsed.current = live.elapsedS;
      if (tracker.current.push(live)) setWorkoutStartedAt(tracker.current.startedAt);
    });
  }, [bike, finishWorkout]);

  // parou de pedalar por 1 minuto (ou a bike sumiu): encerra e salva o treino sozinho
  useEffect(() => {
    if (!workoutStartedAt) return;
    const t = setInterval(() => {
      const tr = tracker.current;
      if (tr.active && tr.lastMovingAt && Date.now() - tr.lastMovingAt >= IDLE_FINISH_MS) {
        const s = finishWorkout();
        if (s) setAutoSaved(s);
      }
    }, 5000);
    return () => clearInterval(t);
  }, [workoutStartedAt, finishWorkout]);

  // mantém a tela do notebook acesa enquanto a bike estiver conectada
  const active = snap.status === "connected" || snap.status === "reconnecting" || snap.status === "demo";
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) void lock.release();
      } catch {
        /* sem permissão: segue sem */
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
    };
  }, [active]);

  const setMode = useCallback((m: WorkoutMode) => {
    tracker.current.mode = m;
  }, []);
  const dismissAutoSaved = useCallback(() => setAutoSaved(null), []);

  const value = useMemo<Ctx>(
    () => ({ bike, snap, workoutStartedAt, autoSaved, dismissAutoSaved, finishWorkout, setMode }),
    [bike, snap, workoutStartedAt, autoSaved, dismissAutoSaved, finishWorkout, setMode],
  );

  return <BikeCtx.Provider value={value}>{children}</BikeCtx.Provider>;
}

export function useBike() {
  const ctx = useContext(BikeCtx);
  if (!ctx) throw new Error("useBike precisa estar dentro de <BikeProvider>");
  return ctx;
}
