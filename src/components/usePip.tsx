"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { MiniPanel } from "./MiniPanel";
import { useBike } from "./BikeProvider";
import type { StreamingService } from "@/lib/streaming";

type DocPip = {
  requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
  window: Window | null;
};

export type PipLayout = "box" | "bar";

/** Tamanho do conteúdo de cada formato. A barra é baixa e não muito larga para cobrir pouco do filme
 * (na TV o notebook centraliza ela embaixo da tela). */
export const PIP_SIZES: Record<PipLayout, { width: number; height: number }> = {
  box: { width: 480, height: 270 },
  bar: { width: 1100, height: 110 }, // faixa fina: com zoom 0,9 do quiosque fica ~990x99 px + faixa do Chrome
};

const LAYOUT_KEY = "spinbike.pipLayout";

function getDocPip(): DocPip | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture ?? null;
}

function readLayout(): PipLayout {
  try {
    // padrão: barra horizontal; a caixa só se a pessoa escolher
    return localStorage.getItem(LAYOUT_KEY) === "box" ? "box" : "bar";
  } catch {
    return "bar";
  }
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

type PipCtx = {
  supported: boolean;
  isOpen: boolean;
  layout: PipLayout;
  /** serviço aberto agora numa aba própria (null se nenhum) */
  watching: StreamingService | null;
  /** serviço que o navegador não deixou abrir sozinho: a janelinha mostra um botão para abrir */
  pending: StreamingService | null;
  open: (layout?: PipLayout) => Promise<boolean>;
  close: () => void;
  setLayout: (l: PipLayout) => void;
  /** abre a janelinha e o streaming numa aba nova, por cima do app */
  watch: (svc: StreamingService) => Promise<void>;
  openPending: () => void;
  /** o app está na frente e o streaming continua aberto atrás */
  away: boolean;
  goVideo: () => void;
  /** mostra o Início do app sem fechar o streaming */
  goHome: () => void;
  /** fecha a janelinha e mostra o app na tela atual, sem fechar o streaming */
  expand: () => void;
  /** encerra o treino, fecha o streaming e a janelinha e mostra o resumo */
  finish: () => void;
};

const Ctx = createContext<PipCtx | null>(null);

/**
 * Janela flutuante "sempre por cima" (Document Picture-in-Picture, Chrome/Edge 116+).
 * Fica no layout (e não em cada tela) para continuar aberta ao trocar de tela
 * e enquanto um streaming roda em outra aba.
 */
export function PipProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { finishWorkout } = useBike();
  const [pipWin, setPipWin] = useState<Window | null>(null);
  const [supported, setSupported] = useState(false);
  const [layout, setLayoutState] = useState<PipLayout>("bar");
  const [watching, setWatching] = useState<StreamingService | null>(null);
  const [pending, setPending] = useState<StreamingService | null>(null);
  const [away, setAway] = useState(false);
  const tabRef = useRef<Window | null>(null);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- só dá pra checar no navegador */
    setSupported(!!getDocPip());
    setLayoutState(readLayout());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const open = useCallback(
    async (l?: PipLayout) => {
      const api = getDocPip();
      if (!api) return false;
      if (api.window) {
        api.window.focus();
        return true;
      }
      try {
        const w = await api.requestWindow(PIP_SIZES[l ?? layout]);
        copyStyles(w);
        w.document.title = "SpinBike";
        w.addEventListener("pagehide", () => setPipWin(null));
        setPipWin(w);
        return true;
      } catch {
        return false;
      }
    },
    [layout],
  );

  const close = useCallback(() => {
    getDocPip()?.window?.close();
    setPipWin(null);
  }, []);

  const setLayout = useCallback(
    (l: PipLayout) => {
      setLayoutState(l);
      try {
        localStorage.setItem(LAYOUT_KEY, l);
      } catch {
        /* segue sem guardar */
      }
      if (pipWin) {
        // a janela tem bordas e faixa de título: soma a diferença atual entre fora e dentro
        const dw = pipWin.outerWidth - pipWin.innerWidth;
        const dh = pipWin.outerHeight - pipWin.innerHeight;
        try {
          pipWin.resizeTo(PIP_SIZES[l].width + dw, PIP_SIZES[l].height + dh);
        } catch {
          /* o navegador não deixou: a pessoa pode arrastar a borda */
        }
      }
    },
    [pipWin],
  );

  const launchTab = useCallback((svc: StreamingService) => {
    // sem "noopener" para guardar a referência e poder fechar a aba no botão Início
    const tab = window.open("about:blank", "_blank");
    if (!tab) return false;
    try {
      tab.opener = null; // o site do streaming não consegue mexer no app
    } catch {
      /* ignora */
    }
    tab.location.href = svc.url;
    tabRef.current = tab;
    setWatching(svc);
    setPending(null);
    setAway(false);
    return true;
  }, []);

  // sites como o YouTube cortam o vínculo com a aba: quem troca ou fecha é o ajudante do
  // notebook (spinbike-pip-centro), avisado pelo título da janelinha
  const signal = useCallback((cmd: "app" | "video" | "fechar") => {
    const win = getDocPip()?.window;
    if (!win) return;
    win.document.title = `SpinBike|${cmd}`;
    // tempo para o ajudante achar uma janelinha recém-aberta
    setTimeout(() => {
      if (!win.closed && win.document.title === `SpinBike|${cmd}`) win.document.title = "SpinBike";
    }, 1200);
  }, []);

  const goVideo = useCallback(() => {
    setAway(false);
    tabRef.current?.focus(); // fora do notebook, quando o vínculo continua
    signal("video");
  }, [signal]);

  /** mostra o app sem fechar o streaming */
  const showApp = useCallback(() => {
    setAway(true);
    window.focus();
    signal("app");
  }, [signal]);

  const watch = useCallback(
    async (svc: StreamingService) => {
      const hasPip = await open();
      // já está aberto: volta para ele em vez de abrir outro
      if (watching?.id === svc.id && !svc.external) return goVideo();
      if (watching && !watching.external) {
        signal("fechar");
        await new Promise((r) => setTimeout(r, 500));
      }
      if (svc.external) {
        // programa do computador: o sistema abre (pcsx2://); a janelinha fica por cima dele
        window.location.href = svc.url;
        tabRef.current = null;
        setWatching(svc);
        setPending(null);
        return;
      }
      // a janelinha usa o "clique" da pessoa; no quiosque o Chrome abre a aba mesmo assim
      // (--disable-popup-blocking). Fora dele, a janelinha mostra um botão para abrir.
      if (!launchTab(svc)) {
        if (hasPip) setPending(svc);
        else window.location.href = svc.url;
      }
    },
    [open, launchTab, watching, goVideo, signal],
  );

  const openPending = useCallback(() => {
    if (pending) launchTab(pending);
  }, [pending, launchTab]);

  const goHome = useCallback(() => {
    showApp();
    router.push("/");
  }, [showApp, router]);

  const expand = useCallback(() => {
    showApp();
    setTimeout(close, 400);
  }, [showApp, close]);

  const finish = useCallback(() => {
    const summary = finishWorkout();
    signal("fechar");
    tabRef.current = null;
    setWatching(null);
    setPending(null);
    setAway(false);
    window.focus();
    setTimeout(close, 400);
    router.push(summary ? `/historico#${summary.id}` : "/");
  }, [finishWorkout, signal, close, router]);

  const value = useMemo<PipCtx>(
    () => ({
      supported,
      isOpen: !!pipWin,
      layout,
      watching,
      pending,
      open,
      close,
      setLayout,
      watch,
      openPending,
      away,
      goVideo,
      goHome,
      expand,
      finish,
    }),
    [supported, pipWin, layout, watching, pending, open, close, setLayout, watch, openPending, away, goVideo, goHome, expand, finish],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {pipWin && createPortal(<MiniPanel />, pipWin.document.body)}
    </Ctx.Provider>
  );
}

export function usePip() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePip precisa estar dentro de <PipProvider>");
  return ctx;
}
