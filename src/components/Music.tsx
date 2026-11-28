"use client";

/* eslint-disable @next/next/no-img-element -- capas vêm do CDN do Spotify, em tamanhos pequenos */
import { useEffect, useState } from "react";
import { searchContexts, type Playlist } from "@/lib/spotify";
import { useSpotify } from "./SpotifyProvider";
import s from "./Music.module.css";

const IconPlay = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
);
const IconPause = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z" /></svg>
);
const IconNext = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 5v14l10-7zM16.5 5h2.5v14h-2.5z" /></svg>
);
const IconPrev = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 5v14L9 12zM5 5h2.5v14H5z" /></svg>
);
const IconSearch = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
  </svg>
);
const IconNote = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" />
  </svg>
);

/** Bloco do menu: conectar o Spotify e escolher (ou buscar) a playlist do treino. */
export function MusicPicker() {
  const sp = useSpotify();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Playlist[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // busca com um pequeno atraso, cancelando a anterior enquanto a pessoa digita
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchContexts(q, ctl.signal)
        .then((r) => {
          setResults(r);
          setSearchError(null);
        })
        .catch((e: Error) => {
          if (e.name !== "AbortError") setSearchError(e.message);
        })
        .finally(() => {
          if (!ctl.signal.aborted) setSearching(false);
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [query]);

  if (sp.status === "unconfigured") return null;

  const isSearch = query.trim().length >= 2;
  const mine = sp.selected && !sp.playlists.some((p) => p.id === sp.selected!.id) ? [sp.selected, ...sp.playlists] : sp.playlists;
  const list = isSearch ? (results ?? []) : mine;

  return (
    <section className={s.picker} aria-label="Música do treino">
      <div className={s.head}>
        <span className={s.title}><IconNote /> Música</span>
        {sp.status === "disconnected" && (
          <button type="button" className="pill" onClick={sp.login}>Conectar Spotify</button>
        )}
        {sp.status === "connecting" && <span className={s.muted}>Conectando ao Spotify…</span>}
        {sp.status === "error" && (
          <>
            <span className={s.error}>{sp.error}</span>
            <button type="button" className="pill" onClick={sp.login}>Tentar de novo</button>
          </>
        )}
        {sp.status === "ready" && (
          <>
            <label className={s.search}>
              <span className="sr-only">Buscar playlist ou álbum no Spotify</span>
              <IconSearch />
              <input
                type="search"
                value={query}
                placeholder="Buscar playlist ou álbum"
                onChange={(e) => {
                  const v = e.target.value;
                  setQuery(v);
                  if (v.trim().length < 2) {
                    setResults(null);
                    setSearching(false);
                    setSearchError(null);
                  }
                }}
              />
            </label>
            <label className={s.shuffle}>
              <input type="checkbox" checked={sp.shuffle} onChange={(e) => sp.setShuffle(e.target.checked)} /> Aleatório
            </label>
            <button type="button" className={s.link} onClick={sp.logout}>Sair do Spotify</button>
          </>
        )}
      </div>
      {sp.status === "ready" && (
        <p className={s.hint}>
          {isSearch
            ? searching && !results
              ? "Buscando…"
              : `Resultados para “${query.trim()}”`
            : sp.selected
              ? `Escolhida: ${sp.selected.name}. Começa a tocar na primeira pedalada.`
              : "Suas playlists. Escolha a do treino ou busque outra."}
        </p>
      )}
      {sp.status === "ready" && (sp.error || searchError) && <p className={s.error}>{searchError ?? sp.error}</p>}
      {sp.status === "ready" && (
        <div className={s.list}>
          {list.length === 0 && !searching && (
            <span className={s.muted}>{isSearch ? "Nada encontrado." : "Nenhuma playlist na sua conta. Use a busca."}</span>
          )}
          {list.map((p) => {
            const on = sp.selected?.id === p.id;
            return (
              <button key={p.uri} type="button" className={`${s.item} ${on ? s.itemOn : ""}`} aria-pressed={on} onClick={() => sp.select(on ? null : p)}>
                {p.image ? <img src={p.image} alt="" className={s.cover} loading="lazy" /> : <span className={s.cover} />}
                <span className={s.itemText}>
                  <span className={s.itemName}>{p.name}</span>
                  <span className={s.itemSub}>{p.detail ?? (p.tracks !== null ? `${p.tracks} músicas` : "Playlist")}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Controle compacto que aparece na barra de cima das telas de treino. */
export function MusicPill() {
  const sp = useSpotify();
  if (sp.status !== "ready" || !sp.selected) return null;
  const title = sp.track ? sp.track.name : sp.selected.name;
  const sub = sp.track ? sp.track.artist : "Toca quando você pedalar";
  const image = sp.track?.image ?? sp.selected.image;
  return (
    <div className={s.pill}>
      {image ? <img src={image} alt="" className={s.pillCover} /> : <span className={s.pillCover} />}
      <span className={s.pillText}>
        <span className={s.pillTitle}>{title}</span>
        <span className={s.pillSub}>{sub}</span>
      </span>
      <button type="button" className={s.ctl} aria-label="Música anterior" onClick={sp.previous}><IconPrev /></button>
      <button type="button" className={`${s.ctl} ${s.ctlMain}`} aria-label={sp.paused ? "Tocar" : "Pausar"} onClick={sp.toggle}>
        {sp.paused ? <IconPlay /> : <IconPause />}
      </button>
      <button type="button" className={s.ctl} aria-label="Próxima música" onClick={sp.next}><IconNext /></button>
    </div>
  );
}
