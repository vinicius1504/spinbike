"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBike } from "./BikeProvider";

export function useFinishAndShow() {
  const { finishWorkout } = useBike();
  const router = useRouter();
  return () => {
    const summary = finishWorkout();
    router.push(summary ? `/historico#${summary.id}` : "/");
  };
}

export function FinishButton({ overlay = false }: { overlay?: boolean }) {
  const { workoutStartedAt } = useBike();
  const finish = useFinishAndShow();
  if (!workoutStartedAt) return null;
  return (
    <button type="button" className="pill pill-solid" onClick={finish} style={overlay ? undefined : undefined}>
      Encerrar treino
    </button>
  );
}

/** Estado do treino em texto curto, já que o painel da bike apaga quando conecta. */
export function WorkoutState() {
  const { snap, workoutStartedAt } = useBike();
  const { status, live } = snap;
  let text = "Pedale para começar";
  let cls = "dot";
  if (status === "reconnecting") {
    text = "Conexão caiu, reconectando…";
    cls = "dot warn";
  } else if (status !== "connected" && status !== "demo") {
    text = "Bike desconectada";
  } else if (workoutStartedAt && live.cadenceRpm === 0) {
    text = "Pausado";
    cls = "dot warn";
  } else if (workoutStartedAt) {
    text = "Treino em andamento";
    cls = "dot on";
  }
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: "calc(var(--u) * 1.1)", color: "var(--muted)" }}>
      <span className={cls} />
      {text}
    </span>
  );
}

export function AutoSavedBanner() {
  const { autoSaved, dismissAutoSaved } = useBike();
  if (!autoSaved) return null;
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        left: "50%",
        bottom: 24,
        transform: "translateX(-50%)",
        zIndex: 20,
        display: "flex",
        gap: 16,
        alignItems: "center",
        padding: "14px 18px 14px 22px",
        borderRadius: 16,
        background: "var(--surface-2)",
        border: "1px solid var(--line-strong)",
        fontSize: "calc(var(--u) * 1.1)",
      }}
    >
      A bike encerrou o treino e ele foi salvo.
      <Link href={`/historico#${autoSaved.id}`} className="pill pill-accent" onClick={dismissAutoSaved}>
        Ver resumo
      </Link>
      <button type="button" className="pill" onClick={dismissAutoSaved}>
        Fechar
      </button>
    </div>
  );
}
