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

export type Racer = {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  lane: number;
  distanceM: number;
  speedKmh: number;
  finishTimeS: number | null;
};

type BotBrain = { base: number; target: number; nextChangeAt: number };

const BOT_PROFILES = [
  { name: "Vento", color: "#7fb2ff" },
  { name: "Faísca", color: "#ffb347" },
  { name: "Trovão", color: "#d58cff" },
  { name: "Cometa", color: "#5fd4c4" },
  { name: "Raio", color: "#ff8fb1" },
];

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

  constructor(opts: { lengthM: number | null; bots: number; difficulty: Difficulty; seed?: number }) {
    this.lengthM = opts.lengthM;
    this.rand = rng(opts.seed ?? Date.now());
    const lanes = [0, -1, 1, -2, 2, 0];
    this.racers = [
      { id: "you", name: "Você", color: PLAYER_COLOR, isPlayer: true, lane: 0, distanceM: 0, speedKmh: 0, finishTimeS: null },
    ];
    const base = DIFFICULTY[opts.difficulty].baseKmh;
    const profiles = [...BOT_PROFILES].sort(() => this.rand() - 0.5);
    for (let i = 0; i < opts.bots; i++) {
      const p = profiles[i % profiles.length];
      const id = `bot${i}`;
      this.racers.push({ id, name: p.name, color: p.color, isPlayer: false, lane: lanes[i + 1] ?? 0, distanceM: 0, speedKmh: 0, finishTimeS: null });
      // cada bot tem um "nível" próprio em torno da dificuldade
      const botBase = base * (0.88 + this.rand() * 0.24);
      this.brains.set(id, { base: botBase, target: botBase, nextChangeAt: 0 });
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
        if (this.elapsedS >= b.nextChangeAt) {
          // muda de ritmo a cada 6–18 s: ataques e respiros
          b.target = b.base * (0.82 + this.rand() * 0.36);
          b.nextChangeAt = this.elapsedS + 6 + this.rand() * 12;
        }
        // arrancada nos primeiros segundos, depois acompanha o alvo suavemente
        r.speedKmh += (b.target - r.speedKmh) * (1 - Math.exp(-dtS * 0.6));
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
