"use client";

import { useBike } from "./BikeProvider";
import { IconExpand } from "./icons";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import s from "./MiniPanel.module.css";

/** Conteúdo da janela flutuante (480×270). Tamanhos em vw da própria janela. */
export function MiniPanel({ onExpand }: { onExpand: () => void }) {
  const { snap } = useBike();
  const l = snap.live;
  const dist = fmtDistance(l.distanceM);
  const on = snap.status === "connected" || snap.status === "demo";

  return (
    <div className={s.root}>
      <div className={s.top}>
        <span className={s.status}>
          <span className={`dot ${on ? "on" : "warn"}`} />
          {on ? fmtTime(l.elapsedS) : "Reconectando…"}
        </span>
        <button type="button" className={s.expand} aria-label="Voltar para tela cheia" onClick={onExpand}>
          <IconExpand size={16} />
        </button>
      </div>
      <div className={s.main}>
        <div>
          <span className={s.label}>Cadência</span>
          <div className={s.row}>
            <span className={`num ${s.cad}`}>{Math.round(l.cadenceRpm)}</span>
            <span className={`unit ${s.unitBig}`}>rpm</span>
          </div>
        </div>
        <div className={s.right}>
          <span className={s.label}>Batimento</span>
          <div className={s.row}>
            <span className={`num ${s.hr}`}>{l.heartRateBpm > 0 ? l.heartRateBpm : "—"}</span>
            <span className={`unit ${s.unitSmall}`}>bpm</span>
          </div>
        </div>
      </div>
      <div className={s.bottom}>
        <span className="num">{fmtSpeed(l.speedKmh)} <span className={`unit ${s.unitSmall}`}>km/h</span></span>
        <span className="num">{dist.value} <span className={`unit ${s.unitSmall}`}>{dist.unit}</span></span>
        <span className="num">{l.energyKcal} <span className={`unit ${s.unitSmall}`}>kcal</span></span>
      </div>
    </div>
  );
}
