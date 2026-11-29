"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConnectButton, ConnectionError } from "@/components/ConnectButton";
import { FullscreenButton } from "@/components/TopBar";
import { IconClock, IconFlag, IconLogo, IconPanel, IconScene } from "@/components/icons";
import { useBike } from "@/components/BikeProvider";
import { MusicPicker } from "@/components/Music";
import { StreamingRow } from "@/components/StreamingRow";
import { Splash } from "@/components/Splash";
import { Clock } from "@/components/Clock";
import { loadHistory } from "@/lib/history";
import { fmtDate, fmtDistance, fmtTime } from "@/lib/format";
import type { WorkoutSummary } from "@/lib/workout";
import s from "./page.module.css";

const MODES = [
  { href: "/painel", title: "Painel", text: "Números grandes", Icon: IconPanel },
  { href: "/cenario", title: "Cenário", text: "Estrada no seu ritmo", Icon: IconScene },
  { href: "/corrida", title: "Corrida 3D", text: "Contra bots ou passeio", Icon: IconFlag },
  { href: "/historico", title: "Histórico", text: "Treinos salvos aqui", Icon: IconClock },
] as const;

export default function Menu() {
  const { bike, snap } = useBike();
  const [last, setLast] = useState<WorkoutSummary | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage só existe no navegador
    setLast(loadHistory()[0] ?? null);
  }, []);

  const offline = snap.status === "idle" || snap.status === "error" || snap.status === "unsupported";

  return (
    <main className={s.page}>
      <div className={s.ring1} aria-hidden="true" />
      <div className={s.ring2} aria-hidden="true" />

      <header className={s.header}>
        <div className={s.brand}>
          <IconLogo />
          <span>SPINBIKE</span>
        </div>
        <div className={s.headerRight}>
          <ConnectButton />
          <FullscreenButton />
          <Clock className={s.clock} />
        </div>
      </header>

      <section className={s.hero}>
        <h1 className={s.title}>Treinar</h1>
        <p className={s.subtitle}>
          {snap.status === "unsupported"
            ? "Este navegador não tem Bluetooth. Abra no Chrome ou no Edge."
            : offline
              ? "Ligue a bike, feche o app FitShow e clique em Conectar bike."
              : "Bora pedalar. Escolha como quer treinar hoje."}
        </p>
        <ConnectionError />
      </section>

      <nav className={s.grid} aria-label="Modos de treino">
        {MODES.map((m) => (
          <Link key={m.title} href={m.href} className={s.card}>
            <m.Icon size={44} />
            <div className={s.cardText}>
              <span className={s.cardTitle}>{m.title}</span>
              <span className={s.cardDesc}>{m.text}</span>
            </div>
          </Link>
        ))}
      </nav>

      <StreamingRow />

      <MusicPicker />

      <footer className={s.footer}>
        {last ? (
          <>
            <span className={s.footerStrong}>Último treino</span>
            <span>{fmtDate(last.startedAt)}</span>
            <span>{fmtTime(last.durationS)}</span>
            <span>{Object.values(fmtDistance(last.distanceM)).join(" ")}</span>
            <span>{last.energyKcal} kcal</span>
          </>
        ) : (
          <span>Nenhum treino salvo ainda.</span>
        )}
        {offline && snap.status !== "unsupported" && (
          <button type="button" className={s.demo} onClick={() => bike.startDemo()}>
            Testar sem a bike (demonstração)
          </button>
        )}
      </footer>
      <Splash />
    </main>
  );
}
