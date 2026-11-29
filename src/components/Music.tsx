"use client";

/* eslint-disable @next/next/no-img-element -- capas vêm do CDN do Spotify, em tamanhos pequenos */
import { useEffect, useRef, useState } from "react";
import { searchCatalog, type Playlist, type SearchResults } from "@/lib/spotify";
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

const IconClose = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

/** Bloco "Spotify" na fileira de Assistir: abre o modal de música. Some se o app não tiver Client ID. */
export function SpotifyTile({ className, toneClassName, nameClassName }: { className: string; toneClassName: string; nameClassName: string }) {
  const sp = useSpotify();
  const [open, setOpen] = useState(false);
  if (sp.status === "unconfigured") return null;
  const sub = sp.track ? sp.track.name : sp.selected ? sp.selected.name : sp.status === "ready" ? "Escolher música" : "Conectar";
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <span className={toneClassName} style={{ background: "var(--accent)" }} />
        <span className={s.tileText}>
          <span className={nameClassName}>Spotify</span>
          <span className={s.tileSub}>{sub}</span>
        </span>
      </button>
      {open && <SpotifyModal onClose={() => setOpen(false)} />}
    </>
  );
}

/** Modal de música: busca músicas, playlists e álbuns; mostra suas playlists; toca na hora. */
export function SpotifyModal({ onClose }: { onClose: () => void }) {
  const sp = useSpotify();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // busca com um pequeno atraso, cancelando a anterior enquanto a pessoa digita
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchCatalog(q, ctl.signal)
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

  const isSearch = query.trim().length >= 2;
  const mine = sp.selected && sp.selected.kind !== "track" && !sp.playlists.some((p) => p.id === sp.selected!.id) ? [sp.selected, ...sp.playlists] : sp.playlists;

  const card = (p: Playlist) => {
    const on = sp.selected?.id === p.id;
    return (
      <li key={p.uri}>
        <button type="button" className={`${s.card} ${on ? s.itemOn : ""}`} aria-pressed={on} onClick={() => sp.select(on ? null : p)}>
          {p.image ? <img src={p.image} alt="" className={s.cardCover} loading="lazy" /> : <span className={s.cardCover} />}
          <span className={s.itemName}>{p.name}</span>
          <span className={s.itemSub}>{p.detail ?? (p.tracks !== null ? `${p.tracks} músicas` : "Playlist")}</span>
        </button>
      </li>
    );
  };

  return (
    <dialog ref={ref} className={s.modal} onClose={onClose} aria-labelledby="spotify-titulo">
      <div className={s.modalHead}>
        <h2 id="spotify-titulo" className={s.title}><IconNote /> Spotify</h2>
        {sp.status === "ready" && (
          <label className={s.search}>
            <span className="sr-only">Buscar música, playlist ou álbum</span>
            <IconSearch />
            <input
              type="search"
              value={query}
              placeholder="Buscar música, artista, playlist ou álbum"
              autoFocus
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
        )}
        <button type="button" className={s.close} aria-label="Fechar" onClick={() => ref.current?.close()}>
          <IconClose />
        </button>
      </div>

      <div className={s.modalBody}>
        {sp.status === "disconnected" && (
          <div className={s.center}>
            <p className={s.muted}>Entre na sua conta para escolher a música do treino (precisa de Spotify Premium).</p>
            <button type="button" className="pill pill-accent" onClick={sp.login}>Conectar Spotify</button>
          </div>
        )}
        {sp.status === "connecting" && <div className={s.center}><p className={s.muted}>Conectando ao Spotify…</p></div>}
        {sp.status === "error" && (
          <div className={s.center}>
            <p className={s.error}>{sp.error}</p>
            <button type="button" className="pill" onClick={sp.login}>Tentar de novo</button>
          </div>
        )}

        {sp.status === "ready" && (sp.error || searchError) && <p className={s.error}>{searchError ?? sp.error}</p>}

        {sp.status === "ready" && isSearch && (
          <>
            {searching && !results && <p className={s.muted}>Buscando…</p>}
            {results && results.tracks.length === 0 && results.contexts.length === 0 && <p className={s.muted}>Nada encontrado para “{query.trim()}”.</p>}
            {results && results.tracks.length > 0 && (
              <section className={s.block}>
                <h3 className={s.blockTitle}>Músicas</h3>
                <ul className={s.tracks}>
                  {results.tracks.map((t) => {
                    const on = sp.selected?.id === t.id;
                    return (
                      <li key={t.uri}>
                        <button type="button" className={`${s.track} ${on ? s.itemOn : ""}`} onClick={() => sp.play(t)}>
                          {t.image ? <img src={t.image} alt="" className={s.cover} loading="lazy" /> : <span className={s.cover} />}
                          <span className={s.itemText}>
                            <span className={s.itemName}>{t.name}</span>
                            <span className={s.itemSub}>{t.detail}</span>
                          </span>
                          <span className={s.playMark} aria-hidden="true"><IconPlay /></span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {results && results.contexts.length > 0 && (
              <section className={s.block}>
                <h3 className={s.blockTitle}>Playlists e álbuns</h3>
                <ul className={s.cards}>{results.contexts.map(card)}</ul>
              </section>
            )}
          </>
        )}

        {sp.status === "ready" && !isSearch && (
          <section className={s.block}>
            <h3 className={s.blockTitle}>Suas playlists</h3>
            {mine.length === 0 ? <p className={s.muted}>Nenhuma playlist na sua conta. Use a busca.</p> : <ul className={s.cards}>{mine.map(card)}</ul>}
          </section>
        )}
      </div>

      {sp.status === "ready" && (
        <div className={s.modalFoot}>
          <span className={s.footInfo}>
            {sp.track
              ? `Tocando: ${sp.track.name} · ${sp.track.artist}`
              : sp.selected?.kind === "track"
                ? `Música: ${sp.selected.name}`
                : sp.selected
                  ? `Escolhida: ${sp.selected.name}. Começa na primeira pedalada.`
                : "Escolha uma playlist ou toque numa música."}
          </span>
          <label className={s.shuffle}>
            <input type="checkbox" checked={sp.shuffle} onChange={(e) => sp.setShuffle(e.target.checked)} /> Aleatório
          </label>
          <button type="button" className={s.link} onClick={sp.logout}>Sair do Spotify</button>
          {sp.selected && (
            <button type="button" className="pill pill-accent" onClick={() => (sp.track ? sp.toggle() : sp.start())}>
              {sp.track ? (sp.paused ? <><IconPlay /> Tocar</> : <><IconPause /> Pausar</>) : <><IconPlay /> Tocar agora</>}
            </button>
          )}
        </div>
      )}
    </dialog>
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
