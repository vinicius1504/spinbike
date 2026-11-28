/**
 * Simulação da corrida: você (velocidade real da bike) contra bots com ritmo aleatório.
 * Lógica pura, sem 3D: o mundo 3D só lê as distâncias daqui.
 */

export type Difficulty = "facil" | "medio" | "dificil";

export const DIFFICULTY: Record<Difficulty, { label: string; baseKmh: number }> = {
  facil: { label: "Fácil", baseKmh: 18 },
  medio: { label: "Médio", baseKmh: 23 },
  dificil: { label: "Difícil", baseKmh: 28 },
};

export type RacerKind = "ciclista" | "salsicha" | "pitmonster";

export type Racer = {
  id: string;
  kind: RacerKind;
  name: string;
  color: string;
  isPlayer: boolean;
  lane: number;
  distanceM: number;
  speedKmh: number;
  finishTimeS: number | null;
};

type BotBrain = { base: number; target: number; nextChangeAt: number; /** passeio: fica a esta distância (m) de você */ follow?: number };

/** Os cachorros da casa. */
export const DOGS: { id: string; name: string; kind: RacerKind; color: string; lane: number; pace: number; follow: number }[] = [
  { id: "jacan", name: "Jacan", kind: "salsicha", color: "#e0a060", lane: -1.5, pace: 0.97, follow: 2.2 },
  { id: "zarah", name: "Zarah", kind: "pitmonster", color: "#d49a6e", lane: 1.6, pace: 1.05, follow: -0.5 },
];

/** Nomes sorteados a cada corrida. */
export const BOT_NAMES = ["Valentina", "Maykon", "Jonas", "Jade", "Josiane", "Vinicius", "Evelyn", "Isabela", "Remi"];
const BOT_COLORS = ["#7fb2ff", "#ffb347", "#d58cff", "#5fd4c4", "#ff8fb1", "#ffe066", "#ff7a59", "#9be36b", "#b0bec5"];

export const PLAYER_COLOR = "#c8f031";

/** Gerador pseudoaleatório com semente (corridas reproduzíveis nos testes). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export class RaceSim {
  readonly lengthM: number | null; // null = passeio livre, sem chegada
  racers: Racer[];
  elapsedS = 0;
  started = false;
  finished = false;
  private brains = new Map<string, BotBrain>();
  private rand: () => number;

  constructor(opts: { lengthM: number | null; bots: number; difficulty: Difficulty; seed?: number; dogs?: boolean }) {
    this.lengthM = opts.lengthM;
    this.rand = rng(opts.seed ?? Date.now());
    const lanes = [0, -1, 1, -2, 2, 0];
    this.racers = [
      { id: "you", kind: "ciclista", name: "Você", color: PLAYER_COLOR, isPlayer: true, lane: 0, distanceM: 0, speedKmh: 0, finishTimeS: null },
    ];
    const base = DIFFICULTY[opts.difficulty].baseKmh;
    const shuffle = <T,>(list: T[]) => {
      const a = [...list];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const names = shuffle(BOT_NAMES);
    const colors = shuffle(BOT_COLORS);
    for (let i = 0; i < opts.bots; i++) {
      const p = { name: names[i % names.length], color: colors[i % colors.length] };
      const id = `bot${i}`;
      this.racers.push({ id, kind: "ciclista", name: p.name, color: p.color, isPlayer: false, lane: lanes[i + 1] ?? 0, distanceM: 0, speedKmh: 0, finishTimeS: null });
      // cada bot tem um "nível" próprio em torno da dificuldade
      const botBase = base * (0.88 + this.rand() * 0.24);
      this.brains.set(id, { base: botBase, target: botBase, nextChangeAt: 0 });
    }
    if (opts.dogs) {
      for (const d of DOGS) {
        this.racers.push({ id: d.id, kind: d.kind, name: d.name, color: d.color, isPlayer: false, lane: d.lane, distanceM: 0, speedKmh: 0, finishTimeS: null });
        const dogBase = base * d.pace;
        // na corrida disputam de verdade; no passeio acompanham você
        this.brains.set(d.id, { base: dogBase, target: dogBase, nextChangeAt: 0, follow: opts.lengthM === null ? d.follow : undefined });
      }
    }
  }

  get player() {
    return this.racers[0];
  }

  /** Avança dt segundos. A corrida só começa na primeira pedalada. */
  step(dtS: number, playerSpeedKmh: number) {
    if (this.finished) return;
    if (!this.started) {
      if (playerSpeedKmh <= 0) return;
      this.started = true;
    }
    this.elapsedS += dtS;

    for (const r of this.racers) {
      if (r.finishTimeS !== null) {
        r.speedKmh = 0;
        continue;
      }
      if (r.isPlayer) {
        r.speedKmh = playerSpeedKmh;
      } else {
        const b = this.brains.get(r.id)!;
        if (b.follow !== undefined) {
          // companheiro de passeio: corre para ficar perto de você, e para quando você para
          const gap = this.player.distanceM + b.follow - r.distanceM;
          b.target = Math.max(0, Math.min(45, playerSpeedKmh + gap * 2.5));
          if (playerSpeedKmh <= 0 && gap < 1) b.target = 0;
          r.speedKmh += (b.target - r.speedKmh) * (1 - Math.exp(-dtS * 2));
        } else {
        if (this.elapsedS >= b.nextChangeAt) {
          // muda de ritmo a cada 6–18 s: ataques e respiros
          b.target = b.base * (0.82 + this.rand() * 0.36);
          b.nextChangeAt = this.elapsedS + 6 + this.rand() * 12;
        }
        // arrancada nos primeiros segundos, depois acompanha o alvo suavemente
        r.speedKmh += (b.target - r.speedKmh) * (1 - Math.exp(-dtS * 0.6));
        }
      }
      const before = r.distanceM;
      r.distanceM += (r.speedKmh / 3.6) * dtS;
      if (this.lengthM !== null && r.distanceM >= this.lengthM) {
        // tempo exato de cruzamento dentro do passo
        const over = (r.distanceM - this.lengthM) / Math.max(0.001, r.distanceM - before);
        r.finishTimeS = this.elapsedS - over * dtS;
        r.distanceM = this.lengthM;
      }
    }
    if (this.player.finishTimeS !== null) this.finished = true;
  }

  /** Classificação: quem chegou (por tempo) e depois quem está mais à frente. */
  standings(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finishTimeS !== null && b.finishTimeS !== null) return a.finishTimeS - b.finishTimeS;
      if (a.finishTimeS !== null) return -1;
      if (b.finishTimeS !== null) return 1;
      return b.distanceM - a.distanceM;
    });
  }

  playerPosition(): number {
    return this.standings().findIndex((r) => r.isPlayer) + 1;
  }
}
