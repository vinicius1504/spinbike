"use client";

import { useBike } from "./BikeProvider";
import { usePip } from "./usePip";
import { IconBar, IconBox, IconExpand, IconHome } from "./icons";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import s from "./MiniPanel.module.css";

/**
 * Conteúdo da janela flutuante. Dois formatos, escolhidos pelo formato da própria janela:
 * caixa (480×270) ou barra comprida (960×120). Tamanhos em vw/vh da janela.
 */
export function MiniPanel() {
  const { snap } = useBike();
  const pip = usePip();
  const l = snap.live;
  const dist = fmtDistance(l.distanceM);
  const on = snap.status === "connected" || snap.status === "demo";
  const other = pip.layout === "bar" ? "box" : "bar";

  return (
    <div className={s.root}>
      <div className={s.top}>
        <span className={s.status}>
          <span className={`dot ${on ? "on" : "warn"}`} />
          {on ? fmtTime(l.elapsedS) : "Reconectando…"}
        </span>
        <div className={s.actions}>
          <button type="button" className={s.home} onClick={pip.goHome}>
            <IconHome size={18} /> Início
          </button>
          <button
            type="button"
            className={s.round}
            aria-label={other === "bar" ? "Mudar para barra comprida" : "Mudar para janela quadrada"}
            title={other === "bar" ? "Barra comprida" : "Janela quadrada"}
            onClick={() => pip.setLayout(other)}
          >
            {other === "bar" ? <IconBar size={18} /> : <IconBox size={18} />}
          </button>
          <button type="button" className={s.round} aria-label="Voltar o painel para tela cheia" title="Tela cheia" onClick={pip.expand}>
            <IconExpand size={18} />
          </button>
        </div>
      </div>

      {pip.pending ? (
        <div className={s.pending}>
          <button type="button" className={s.openSvc} onClick={pip.openPending}>
            Abrir {pip.pending.name}
          </button>
        </div>
      ) : null}

      <div className={s.cadBox}>
        <span className={s.label}>Cadência</span>
        <div className={s.row}>
          <span className={`num ${s.cad}`}>{Math.round(l.cadenceRpm)}</span>
          <span className={`unit ${s.unitBig}`}>rpm</span>
        </div>
      </div>
      <div className={s.hrBox}>
        <span className={s.label}>Batimento</span>
        <div className={s.row}>
          <span className={`num ${s.hr}`}>{l.heartRateBpm > 0 ? l.heartRateBpm : "—"}</span>
          <span className={`unit ${s.unitSmall}`}>bpm</span>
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
