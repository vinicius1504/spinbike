"use client";

import { useEffect, useState } from "react";

/** Relógio hh:mm, como numa TV. */
export function Clock({ className }: { className?: string }) {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const fmt = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a hora só existe no navegador
    setNow(fmt());
    const t = setInterval(() => setNow(fmt()), 10_000);
    return () => clearInterval(t);
  }, []);
  return (
    <time className={className} suppressHydrationWarning>
      {now ?? ""}
    </time>
  );
}
