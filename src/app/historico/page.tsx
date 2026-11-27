"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { deleteWorkout, loadHistory } from "@/lib/history";
import { fmtDate, fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import type { WorkoutSummary } from "@/lib/workout";
import s from "./historico.module.css";

const MODE_LABEL = { painel: "Painel", cenario: "Cenário", corrida: "Corrida 3D" } as const;

export default function HistoricoPage() {
  const [list, setList] = useState<WorkoutSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openedAt, setOpenedAt] = useState(0);

  useEffect(() => {
    const items = loadHistory();
    const fromHash = decodeURIComponent(location.hash.slice(1));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage e hash só existem no navegador
    setList(items);
    setOpenedAt(Date.now());
    setSelectedId(items.some((w) => w.id === fromHash) ? fromHash : (items[0]?.id ?? null));
  }, []);

  if (list === null) return <main className={s.page} />;

  const selected = list.find((w) => w.id === selectedId) ?? null;
  const justFinished = selected && openedAt - selected.endedAt < 60_000;

  const remove = (id: string) => {
    if (!confirm("Apagar este treino do histórico? Não dá para desfazer.")) return;
    const next = deleteWorkout(id);
    setList(next);
    setSelectedId(next[0]?.id ?? null);
  };

  return (
    <main className={s.page}>
      <TopBar />
      {list.length === 0 ? (
        <section className={s.empty}>
          <h1 className={s.title}>Nenhum treino ainda.</h1>
          <p className={s.muted}>Os treinos aparecem aqui quando você encerra um. Ficam salvos só neste navegador.</p>
          <Link href="/painel" className="pill pill-accent">Ir para o painel</Link>
        </section>
      ) : (
        <div className={s.layout}>
          {selected && <Summary w={selected} justFinished={!!justFinished} onDelete={() => remove(selected.id)} />}
          <aside className={s.side}>
            <span className="label">Histórico</span>
            <ul className={s.list}>
              {list.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    className={`${s.item} ${w.id === selectedId ? s.itemOn : ""}`}
                    aria-current={w.id === selectedId}
                    onClick={() => {
                      setSelectedId(w.id);
                      history.replaceState(null, "", `#${w.id}`);
                    }}
                  >
                    <span className={s.itemText}>
                      <span className={s.itemTitle}>{fmtDate(w.startedAt)}</span>
                      <span className={s.muted}>
                        {MODE_LABEL[w.mode]}
                        {w.race ? ` · ${w.race.place}º de ${w.race.of}` : ""} · {Object.values(fmtDistance(w.distanceM)).join(" ")} · {w.energyKcal} kcal
                      </span>
                    </span>
                    <span className={`num ${s.itemTime}`}>{fmtTime(w.durationS)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className={s.note}>Os treinos ficam salvos só neste navegador.</p>
          </aside>
        </div>
      )}
    </main>
  );
}

function Summary({ w, justFinished, onDelete }: { w: WorkoutSummary; justFinished: boolean; onDelete: () => void }) {
  const dist = fmtDistance(w.distanceM);
  const maxBar = Math.max(1, ...w.cadenceSeries);
  return (
    <section className={s.summary}>
      <div className={s.head}>
        <span className="label">
          {justFinished ? "Treino concluído" : "Treino"} · {fmtDate(w.startedAt)} · {MODE_LABEL[w.mode]}
          {w.race ? ` · ${w.race.place}º lugar de ${w.race.of}` : ""}
        </span>
        <h1 className={s.title}>
          {justFinished ? "Boa! " : ""}
          {fmtTime(w.durationS)} pedalando.
        </h1>
      </div>

      <div className={s.stats}>
        <Stat label="Distância" value={dist.value} unit={dist.unit} />
        <Stat label="Calorias" value={String(w.energyKcal)} unit="kcal" />
        <Stat label="Cadência média" value={String(w.avgCadenceRpm)} unit="rpm" accent />
        <Stat label="Cadência máx." value={String(w.maxCadenceRpm)} unit="rpm" />
        <Stat label="Velocidade média" value={fmtSpeed(w.avgSpeedKmh)} unit="km/h" />
        <Stat label="Velocidade máx." value={fmtSpeed(w.maxSpeedKmh)} unit="km/h" />
        <Stat label="Batimento máx." value={w.maxHeartRateBpm ? String(w.maxHeartRateBpm) : "—"} unit="bpm" heart />
        <Stat label="Potência média (est.)" value={String(w.avgPowerW)} unit="W" />
      </div>

      <div className={s.chartBox}>
        <span className="label">Cadência no treino</span>
        <div className={s.chart} role="img" aria-label={`Cadência ao longo do treino, máxima de ${w.maxCadenceRpm} rpm`}>
          {w.cadenceSeries.map((c, i) => (
            <div
              key={i}
              className={s.bar}
              style={{ height: `${Math.max(2, (c / maxBar) * 100)}%`, background: c >= w.avgCadenceRpm && c > 0 ? "var(--accent)" : "var(--accent-dim)" }}
            />
          ))}
        </div>
        <div className={s.axis}>
          <span>0:00</span>
          <span>{fmtTime(w.durationS)}</span>
        </div>
      </div>

      <div className={s.actions}>
        <Link href="/" className="pill pill-accent">Voltar ao menu</Link>
        <button type="button" className="pill" onClick={onDelete}>Apagar treino</button>
      </div>
    </section>
  );
}

function Stat({ label, value, unit, accent, heart }: { label: string; value: string; unit: string; accent?: boolean; heart?: boolean }) {
  return (
    <div className={s.stat}>
      <span className={s.statLabel}>{label}</span>
      <span className={`num ${s.statValue}`} style={{ color: accent ? "var(--accent)" : heart ? "var(--heart)" : undefined }}>
        {value} <span className={`unit ${s.statUnit}`}>{unit}</span>
      </span>
    </div>
  );
}
