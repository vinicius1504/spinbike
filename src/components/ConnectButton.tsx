"use client";

import { useBike } from "./BikeProvider";

const LABEL: Record<string, string> = {
  idle: "Conectar bike",
  unsupported: "Use Chrome ou Edge",
  requesting: "Escolha a bike…",
  connecting: "Conectando…",
  reconnecting: "Reconectando…",
  error: "Tentar de novo",
};

export function ConnectButton() {
  const { bike, snap } = useBike();
  const { status, deviceName } = snap;
  const on = status === "connected" || status === "demo";
  const warn = status === "connecting" || status === "reconnecting" || status === "requesting";

  const text = on
    ? status === "demo"
      ? "Demonstração · sair"
      : `${deviceName ?? "Bike"} conectada`
    : LABEL[status] ?? "Conectar bike";

  const onClick = () => {
    if (on || status === "reconnecting") bike.disconnect();
    else if (status === "idle" || status === "error") void bike.connect();
  };

  return (
    <button
      type="button"
      className="pill"
      onClick={onClick}
      disabled={status === "unsupported" || status === "requesting" || status === "connecting"}
      title={on ? "Clique para desconectar" : undefined}
    >
      <span className={`dot ${on ? "on" : warn ? "warn" : ""}`} />
      {text}
    </button>
  );
}

export function ConnectionError() {
  const { snap } = useBike();
  if (snap.status !== "error" || !snap.error) return null;
  return <p style={{ margin: 0, color: "var(--heart)", fontSize: "calc(var(--u) * 1.05)" }}>{snap.error}</p>;
}
