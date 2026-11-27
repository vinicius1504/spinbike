"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type DocPip = {
  requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
  window: Window | null;
};

function getDocPip(): DocPip | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture ?? null;
}

/** Copia o CSS da página (fontes, tokens, módulos) para a janela flutuante. */
function copyStyles(target: Window) {
  target.document.documentElement.className = document.documentElement.className;
  target.document.documentElement.lang = document.documentElement.lang;
  // a janela nasce em about:blank: sem <base>, as URLs /_next/... das fontes não carregam
  const base = target.document.createElement("base");
  base.href = location.origin + "/";
  target.document.head.appendChild(base);
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
      const style = target.document.createElement("style");
      style.textContent = css;
      target.document.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = target.document.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        target.document.head.appendChild(link);
      }
    }
  }
  target.document.body.style.margin = "0";
  target.document.body.style.background = "var(--bg)";
}

/**
 * Janela flutuante "sempre por cima" (Document Picture-in-Picture, Chrome/Edge 116+).
 * Serve para deixar o painel numa telinha enquanto você assiste outra coisa.
 */
export function usePip() {
  const [pipWin, setPipWin] = useState<Window | null>(null);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só dá pra checar no navegador
    setSupported(!!getDocPip());
  }, []);

  const open = useCallback(async () => {
    const api = getDocPip();
    if (!api) return;
    if (api.window) {
      api.window.focus();
      return;
    }
    const w = await api.requestWindow({ width: 480, height: 270 });
    copyStyles(w);
    w.document.title = "SpinBike";
    w.addEventListener("pagehide", () => setPipWin(null));
    setPipWin(w);
  }, []);

  const close = useCallback(() => {
    pipWin?.close();
    setPipWin(null);
  }, [pipWin]);

  const Portal = useCallback(
    ({ children }: { children: ReactNode }) => (pipWin ? createPortal(children, pipWin.document.body) : null),
    [pipWin],
  );

  return { supported, isOpen: !!pipWin, open, close, Portal };
}
