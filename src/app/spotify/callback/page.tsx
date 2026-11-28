"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { finishLogin } from "@/lib/spotify";

/** Retorno do login do Spotify: troca o código pelos tokens e volta para o app. */
export default function SpotifyCallback() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const denied = params.get("error");
    if (denied || !code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a resposta vem na URL
      setError(denied === "access_denied" ? "Você cancelou a autorização no Spotify." : "O Spotify não devolveu a autorização.");
      return;
    }
    finishLogin(code)
      // recarrega para o player iniciar já com a sessão
      .then((back) => location.replace(back))
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
      {error ? (
        <>
          <p style={{ margin: 0, fontSize: "calc(var(--u) * 1.4)" }}>{error}</p>
          <Link href="/" className="pill pill-accent">Voltar ao menu</Link>
        </>
      ) : (
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "calc(var(--u) * 1.3)" }}>Conectando ao Spotify…</p>
      )}
    </main>
  );
}
