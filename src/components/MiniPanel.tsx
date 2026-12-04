"use client";

import { useRef, type PointerEvent } from "react";
import { useBike } from "./BikeProvider";
import { usePip } from "./usePip";
import { IconBar, IconBox, IconExpand, IconHome } from "./icons";
import { fmtDistance, fmtSpeed, fmtTime } from "@/lib/format";
import s from "./MiniPanel.module.css";

/**
 * Conteúdo da janela flutuante. Dois formatos, escolhidos pelo formato da própria janela:
 * caixa (480×270) ou barra comprida (1100×110). Tamanhos em vw/vh da janela.
 */

const TITULO = "SpinBike";

/**
 * Alça para arrastar a janelinha com o dedo. O Chrome não deixa a página mover a janela,
 * então ela avisa o deslocamento pelo título ("SpinBike|mv|dx|dy", em pixels da tela) e o
 * ajudante do notebook (spinbike-pip-centro) move a janela. Sem o ajudante, não faz nada.
 */
function useDrag() {
  const st = useRef<{ x: number; y: number; t: number } | null>(null);
  const send = (e: PointerEvent<HTMLElement>, end = false) => {
    const doc = e.currentTarget.ownerDocument;
    const d = st.current;
    if (!d) return;
    const r = doc.defaultView?.devicePixelRatio ?? 1;
    const dx = Math.round((e.screenX - d.x) * r);
    const dy = Math.round((e.screenY - d.y) * r);
    doc.title = `${TITULO}|mv|${dx}|${dy}`;
    if (end) {
      st.current = null;
      // dá tempo do ajudante ler a última posição antes de voltar ao título normal
      setTimeout(() => {
        if (!st.current) doc.title = TITULO;
      }, 150);
    }
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      st.current = { x: e.screenX, y: e.screenY, t: 0 };
      send(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = st.current;
      if (!d || e.timeStamp - d.t < 40) return; // no máximo ~25 avisos por segundo
      d.t = e.timeStamp;
      send(e);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => send(e, true),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => send(e, true),
  };
}
export function MiniPanel() {
  const { snap, workoutStartedAt } = useBike();
  const pip = usePip();
  const l = snap.live;
  const dist = fmtDistance(l.distanceM);
  const on = snap.status === "connected" || snap.status === "demo";
  const other = pip.layout === "bar" ? "box" : "bar";
  const drag = useDrag();

  return (
    <div className={s.root}>
      <div className={s.top}>
        <span className={s.grip} aria-label="Arrastar a janelinha" title="Arraste para mover" {...drag}>
          ⠿
        </span>
        <span className={s.status}>
          <span className={`dot ${on ? "on" : "warn"}`} />
          {on ? fmtTime(l.elapsedS) : "Reconectando…"}
        </span>
        <div className={s.actions}>
          {pip.away && pip.watching && !pip.watching.external ? (
            <button type="button" className={s.home} onClick={pip.goVideo}>
              Voltar ao vídeo
            </button>
          ) : (
            <button type="button" className={s.home} onClick={pip.goHome}>
              <IconHome size={18} /> Início
            </button>
          )}
          {workoutStartedAt ? (
            <button type="button" className={s.finish} onClick={pip.finish}>
              Encerrar
            </button>
          ) : null}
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
