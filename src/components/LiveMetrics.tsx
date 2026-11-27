"use client";

import { useBike } from "./BikeProvider";
import { IconHeart } from "./icons";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import s from "./LiveMetrics.module.css";

const CADENCE_MAX = 140;

/** Grade grande de números do modo Painel. */
export function LiveMetrics() {
  const { snap } = useBike();
  const l = snap.live;
  const dist = fmtDistance(l.distanceM);
  const pct = Math.min(100, (l.cadenceRpm / CADENCE_MAX) * 100);

  return (
    <div className={s.grid}>
      <section className={`${s.tile} ${s.hero}`} aria-label="Cadência">
        <span className="label">Cadência</span>
        <div className={s.row}>
          <span className={`num ${s.cad}`}>{Math.round(l.cadenceRpm)}</span>
          <span className={`unit ${s.unitXl}`}>rpm</span>
        </div>
        <div className={s.bar} aria-hidden="true">
          <div className={s.barFill} style={{ width: `${pct}%` }} />
        </div>
      </section>

      <section className={s.tile} aria-label="Batimento">
        <span className="label">Batimento</span>
        <div className={s.row}>
          <span className={s.heartIcon}><IconHeart size={44} /></span>
          <span className={`num ${s.hr}`}>{l.heartRateBpm > 0 ? l.heartRateBpm : "—"}</span>
          <span className={`unit ${s.unitL}`}>bpm</span>
        </div>
        <span className={s.hint}>{l.heartRateBpm > 0 ? "Sensor da mão" : "Segure o sensor da mão"}</span>
      </section>

      <section className={s.tile} aria-label="Velocidade">
        <span className="label">Velocidade</span>
        <div className={s.row}>
          <span className={`num ${s.mid}`}>{fmtSpeed(l.speedKmh)}</span>
          <span className={`unit ${s.unitM}`}>km/h</span>
        </div>
      </section>

      <section className={s.tile} aria-label="Tempo">
        <span className="label">Tempo</span>
        <span className={`num ${s.mid}`}>{fmtTime(l.elapsedS)}</span>
      </section>

      <section className={`${s.tile} ${s.split}`}>
        <div className={s.half} aria-label="Distância">
          <span className="label">Distância</span>
          <div className={s.row}>
            <span className={`num ${s.small}`}>{dist.value}</span>
            <span className={`unit ${s.unitS}`}>{dist.unit}</span>
          </div>
        </div>
        <div className={s.half} aria-label="Calorias">
          <span className="label">Calorias</span>
          <div className={s.row}>
            <span className={`num ${s.small}`}>{l.energyKcal}</span>
            <span className={`unit ${s.unitS}`}>kcal</span>
          </div>
        </div>
      </section>
    </div>
  );
}
