"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { IconBack, IconExpand } from "./icons";
import { ConnectButton } from "./ConnectButton";
import { MusicPill } from "./Music";

export function TopBar({
  backLabel = "Menu",
  onBack,
  children,
  overlay = false,
}: {
  backLabel?: string;
  /** quando definido, o botão de voltar chama isto em vez de ir para o menu */
  onBack?: () => void;
  children?: ReactNode;
  overlay?: boolean;
}) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "calc(var(--u) * 1)",
        flexWrap: "wrap",
        ...(overlay ? { position: "absolute", inset: "calc(var(--u) * 1.8) calc(var(--u) * 2) auto", zIndex: 5 } : {}),
      }}
    >
      {onBack ? (
        <button type="button" className="pill" onClick={onBack} style={overlay ? { background: "var(--overlay)" } : undefined}>
          <IconBack /> {backLabel}
        </button>
      ) : (
        <Link href="/" className="pill" style={overlay ? { background: "var(--overlay)" } : undefined}>
          <IconBack /> {backLabel}
        </Link>
      )}
      <div style={{ display: "flex", gap: "calc(var(--u) * 0.8)", alignItems: "center", flexWrap: "wrap" }}>
        <MusicPill />
        {children}
        <ConnectButton />
        <FullscreenButton />
      </div>
    </header>
  );
}

export function FullscreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  return (
    <button
      type="button"
      className="pill icon-btn"
      aria-label={full ? "Sair da tela cheia" : "Tela cheia"}
      onClick={() => (full ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
    >
      <IconExpand />
    </button>
  );
}
