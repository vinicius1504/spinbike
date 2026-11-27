"use client";

import { useEffect } from "react";
import { TopBar } from "@/components/TopBar";
import { LiveMetrics } from "@/components/LiveMetrics";
import { MiniPanel } from "@/components/MiniPanel";
import { AutoSavedBanner, FinishButton, WorkoutState } from "@/components/WorkoutControls";
import { IconPip } from "@/components/icons";
import { usePip } from "@/components/usePip";
import { useBike } from "@/components/BikeProvider";
import { fmtTime } from "@/lib/format";
import s from "./painel.module.css";

export default function PainelPage() {
  const { snap, setMode } = useBike();
  const pip = usePip();

  useEffect(() => setMode("painel"), [setMode]);

  return (
    <main className={s.page}>
      <TopBar>
        <WorkoutState />
        {pip.supported && (
          <button type="button" className="pill icon-btn" aria-label="Abrir como janela flutuante" title="Janela flutuante" onClick={() => void pip.open()}>
            <IconPip />
          </button>
        )}
        <FinishButton />
      </TopBar>

      {pip.isOpen ? (
        <section className={s.pipNotice}>
          <IconPip size={56} />
          <p className={s.pipTitle}>Painel na janela flutuante</p>
          <p className={s.pipText}>
            Pode abrir sua série em outra aba ou app: a janelinha fica por cima. Tempo atual {fmtTime(snap.live.elapsedS)}.
          </p>
          <button type="button" className="pill pill-accent" onClick={pip.close}>
            Voltar para tela cheia
          </button>
        </section>
      ) : (
        <LiveMetrics />
      )}

      <footer className={s.footer}>
        <span>Potência estimada {snap.live.powerW} W</span>
        {snap.status === "demo" && <span>Modo demonstração: números simulados</span>}
      </footer>

      <pip.Portal>
        <MiniPanel onExpand={() => { window.focus(); pip.close(); }} />
      </pip.Portal>
      <AutoSavedBanner />
    </main>
  );
}
