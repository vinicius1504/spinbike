"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePip } from "./usePip";
import { useBike } from "./BikeProvider";
import { IconPlus } from "./icons";
import { SpotifyTile } from "./Music";
import {
  DEFAULT_SERVICES,
  DESKTOP_SERVICES,
  isLinuxDesktop,
  loadCustomServices,
  makeCustomService,
  normalizeUrl,
  saveCustomServices,
  type StreamingService,
} from "@/lib/streaming";
import s from "./StreamingRow.module.css";

/** "Assistir enquanto pedala": abre o serviço numa aba e deixa o painel numa janelinha por cima. */
export function StreamingRow() {
  const pip = usePip();
  const { setMode } = useBike();
  const [custom, setCustom] = useState<StreamingService[]>([]);
  const [editing, setEditing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [desktop, setDesktop] = useState<StreamingService[]>([]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage e navigator só existem no navegador */
    setCustom(loadCustomServices());
    if (isLinuxDesktop()) setDesktop(DESKTOP_SERVICES);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const services = [...DEFAULT_SERVICES, ...desktop, ...custom];

  const watch = (svc: StreamingService) => {
    if (editing) return;
    setMode("painel");
    void pip.watch(svc);
  };

  const remove = (id: string) => {
    const next = custom.filter((c) => c.id !== id);
    setCustom(next);
    saveCustomServices(next);
    if (!next.length) setEditing(false);
  };

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const url = normalizeUrl(String(f.get("url") ?? ""));
    if (!name) return setError("Dê um nome para o serviço.");
    if (!url) return setError("Endereço inválido. Exemplo: www.crunchyroll.com");
    const next = [...custom, makeCustomService(name, url, custom.length)];
    setCustom(next);
    saveCustomServices(next);
    setError(null);
    e.currentTarget.reset();
    dialog.current?.close();
  };

  return (
    <section className={s.section} aria-labelledby="assistir-titulo">
      <div className={s.head}>
        <h2 id="assistir-titulo" className={s.title}>Assistir enquanto pedala</h2>
        <span className={s.hint}>
          {pip.supported ? "O painel vira uma janelinha por cima do vídeo" : "Abra no Chrome para o painel ficar por cima do vídeo"}
        </span>
        {custom.length > 0 && (
          <button type="button" className={s.editBtn} onClick={() => setEditing((v) => !v)}>
            {editing ? "Pronto" : "Editar"}
          </button>
        )}
      </div>
      <ul className={s.grid}>
        {services.map((svc) => (
          <li key={svc.id} className={s.item}>
            <button type="button" className={s.tile} onClick={() => watch(svc)} disabled={editing && !svc.custom}>
              <span className={s.tone} style={{ background: svc.tone }} />
              <span className={s.name}>{svc.name}</span>
            </button>
            {editing && svc.custom && (
              <button type="button" className={s.remove} aria-label={`Remover ${svc.name}`} onClick={() => remove(svc.id)}>
                ×
              </button>
            )}
          </li>
        ))}
        <li className={s.item}>
          <SpotifyTile className={s.tile} toneClassName={s.tone} nameClassName={s.name} />
        </li>
        <li className={s.item}>
          <button type="button" className={`${s.tile} ${s.add}`} onClick={() => dialog.current?.showModal()}>
            <IconPlus size={24} />
            <span>Adicionar</span>
          </button>
        </li>
      </ul>

      <dialog ref={dialog} className={s.dialog} onClose={() => setError(null)}>
        <form onSubmit={add} className={s.form}>
          <h3 className={s.dialogTitle}>Adicionar serviço</h3>
          <label className={s.field}>
            Nome
            <input name="name" maxLength={30} placeholder="Crunchyroll" autoComplete="off" />
          </label>
          <label className={s.field}>
            Endereço
            <input name="url" inputMode="url" placeholder="www.crunchyroll.com" autoComplete="off" />
          </label>
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={s.dialogActions}>
            <button type="button" className="pill" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="pill pill-accent">Adicionar</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
