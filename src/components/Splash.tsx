"use client";

import { useEffect, useState } from "react";
import { useBike } from "./BikeProvider";
import { IconLogo } from "./icons";
import s from "./Splash.module.css";

const KEY = "spinbike.splashDone";

/**
 * Abertura do modo TV: aparece uma vez por sessão do navegador (ligou o notebook),
 * mostra se a internet e a bike estão ok e some sozinha quando a bike conecta.
 */
export function Splash() {
  const { bike, snap } = useBike();
  const [show, setShow] = useState(false);
  const [online, setOnline] = useState(true);
  // undefined = navegador não sabe; null = nenhuma bike autorizada ainda
  const [remembered, setRemembered] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let done = false;
    try {
      done = sessionStorage.getItem(KEY) === "1";
    } catch {
      /* sem armazenamento: mostra */
    }
    /* eslint-disable react-hooks/set-state-in-effect -- só existe no navegador */
    setShow(!done);
    setOnline(navigator.onLine);
    /* eslint-enable react-hooks/set-state-in-effect */
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    void bike.findRemembered().then((d) => setRemembered(d === undefined ? undefined : (d?.name ?? null)));
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, [bike]);

  const connected = snap.status === "connected" || snap.status === "demo";

  const dismiss = () => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* ignora */
    }
    setShow(false);
  };

  // conectou: mostra o "ok" por um instante e entra
  useEffect(() => {
    if (!show || !connected) return;
    const t = setTimeout(dismiss, 1200);
    return () => clearTimeout(t);
  }, [show, connected]);

  if (!show) return null;

  const searching = snap.status === "connecting" || snap.status === "reconnecting" || (snap.status === "idle" && !!remembered);
  let bikeText: string;
  let bikeState: "ok" | "wait" | "off";
  if (snap.status === "unsupported") {
    bikeText = "Este navegador não tem Bluetooth: use o Google Chrome";
    bikeState = "off";
  } else if (connected) {
    bikeText = snap.status === "demo" ? "Modo demonstração" : `${snap.deviceName ?? "Bike"} conectada`;
    bikeState = "ok";
  } else if (searching) {
    bikeText = `Procurando a bike ${remembered ?? snap.deviceName ?? "WINNEK"}…`;
    bikeState = "wait";
  } else {
    bikeText = "Bike ainda não conectada neste aparelho";
    bikeState = "off";
  }

  return (
    <div className={s.root} role="dialog" aria-modal="true" aria-label="Iniciando o SpinBike">
      <div className={s.ring1} aria-hidden="true" />
      <div className={s.ring2} aria-hidden="true" />

      <div className={s.brand}>
        <IconLogo size={96} />
        <span>SPINBIKE</span>
      </div>

      <ul className={s.steps}>
        <Step state="ok" text="App carregado" />
        <Step state={online ? "ok" : "off"} text={online ? "Internet conectada" : "Sem internet: treinos funcionam, streamings não"} />
        <Step state={bikeState} text={bikeText} />
      </ul>

      <div className={s.actions}>
        {bikeState === "off" && snap.status !== "unsupported" && (
          <button type="button" className="pill pill-accent" onClick={() => void bike.connect()}>
            Conectar bike
          </button>
        )}
        <button type="button" className="pill" onClick={dismiss}>
          {connected ? "Entrar" : "Entrar sem a bike"}
        </button>
      </div>

      <p className={s.hint}>Comece o treino no painel da bike para os números aparecerem</p>
    </div>
  );
}

function Step({ state, text }: { state: "ok" | "wait" | "off"; text: string }) {
  return (
    <li className={s.step}>
      <span className={`${s.mark} ${s[state]}`} aria-hidden="true">
        {state === "ok" ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5 9-10" />
          </svg>
        ) : state === "wait" ? (
          <span className={s.pulse} />
        ) : null}
      </span>
      {text}
    </li>
  );
}
