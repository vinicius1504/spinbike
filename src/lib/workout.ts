import type { Live } from "./bike";

export type WorkoutMode = "painel" | "cenario" | "corrida";

export type WorkoutSummary = {
  id: string;
  startedAt: number;
  endedAt: number;
  mode: WorkoutMode;
  durationS: number;
  distanceM: number;
  energyKcal: number;
  avgCadenceRpm: number;
  maxCadenceRpm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPowerW: number;
  maxHeartRateBpm: number | null;
  avgHeartRateBpm: number | null;
  /** cadência a cada 5 s, para o gráfico */
  cadenceSeries: number[];
  /** só no modo Corrida 3D */
  race?: { place: number; of: number; lengthM: number; timeS: number; world: string };
};

const SAMPLE_EVERY_MS = 5000;

/**
 * Acumula estatísticas de um treino a partir das leituras ao vivo.
 * Os contadores da própria bike (tempo, distância, calorias) são a fonte de verdade.
 */
export class WorkoutTracker {
  startedAt: number | null = null;
  mode: WorkoutMode = "painel";
  private moving = { n: 0, cad: 0, spd: 0, pw: 0 };
  private hr = { n: 0, sum: 0, max: 0 };
  private maxCad = 0;
  private maxSpd = 0;
  private series: number[] = [];
  private lastSampleAt = 0;
  private last: Live | null = null;
  /** contadores da bike no início: se o painel não zerou, descontamos */
  private base = { elapsedS: 0, distanceM: 0, energyKcal: 0 };
  /** última leitura com pedal girando (para encerrar sozinho quando a pessoa para) */
  lastMovingAt = 0;

  get active() {
    return this.startedAt !== null;
  }

  /** Alimenta uma leitura. Retorna true se o treino acabou de começar. */
  push(live: Live, now = Date.now()): boolean {
    let started = false;
    if (!this.active && live.cadenceRpm > 0) {
      this.startedAt = now;
      this.lastSampleAt = now - SAMPLE_EVERY_MS;
      // um treino recém-começado no painel chega com ~1 s e 0 m: só desconta contadores "velhos"
      this.base =
        live.elapsedS > 5
          ? { elapsedS: live.elapsedS, distanceM: live.distanceM, energyKcal: live.energyKcal }
          : { elapsedS: 0, distanceM: 0, energyKcal: 0 };
      started = true;
    }
    if (!this.active) return false;

    this.last = live;
    if (live.cadenceRpm > 0) {
      this.lastMovingAt = now;
      this.maxCad = Math.max(this.maxCad, live.cadenceRpm);
      this.maxSpd = Math.max(this.maxSpd, live.speedKmh);
    }
    if (live.heartRateBpm > 0) {
      this.hr.max = Math.max(this.hr.max, live.heartRateBpm);
    }
    if (now - this.lastSampleAt >= SAMPLE_EVERY_MS) {
      this.lastSampleAt = now;
      this.series.push(Math.round(live.cadenceRpm));
      if (live.cadenceRpm > 0) {
        this.moving.n++;
        this.moving.cad += live.cadenceRpm;
        this.moving.spd += live.speedKmh;
        this.moving.pw += live.powerW;
      }
      if (live.heartRateBpm > 0) {
        this.hr.n++;
        this.hr.sum += live.heartRateBpm;
      }
    }
    return started;
  }

  /** Fecha o treino. Retorna null se não houve pedalada de verdade. */
  finish(now = Date.now()): WorkoutSummary | null {
    if (!this.active || !this.last || this.startedAt === null) {
      this.reset();
      return null;
    }
    const live = this.last;
    const wallS = Math.round((now - this.startedAt) / 1000);
    const bikeS = live.elapsedS - this.base.elapsedS;
    const durationS = bikeS > 0 ? bikeS : wallS;
    const distanceM = Math.max(0, live.distanceM - this.base.distanceM);
    const energyKcal = Math.max(0, live.energyKcal - this.base.energyKcal);
    const m = this.moving;
    const summary: WorkoutSummary = {
      id: `${this.startedAt}`,
      startedAt: this.startedAt,
      endedAt: now,
      mode: this.mode,
      durationS,
      distanceM,
      energyKcal,
      avgCadenceRpm: m.n ? Math.round(m.cad / m.n) : 0,
      maxCadenceRpm: Math.round(this.maxCad),
      avgSpeedKmh: durationS > 0 ? Math.round((distanceM / durationS) * 3.6 * 10) / 10 : 0,
      maxSpeedKmh: Math.round(this.maxSpd * 10) / 10,
      avgPowerW: m.n ? Math.round(m.pw / m.n) : 0,
      maxHeartRateBpm: this.hr.max || null,
      avgHeartRateBpm: this.hr.n ? Math.round(this.hr.sum / this.hr.n) : null,
      cadenceSeries: this.series.slice(),
    };
    this.reset();
    return durationS >= 10 ? summary : null;
  }

  reset() {
    this.startedAt = null;
    this.moving = { n: 0, cad: 0, spd: 0, pw: 0 };
    this.hr = { n: 0, sum: 0, max: 0 };
    this.maxCad = 0;
    this.maxSpd = 0;
    this.series = [];
    this.last = null;
    this.base = { elapsedS: 0, distanceM: 0, energyKcal: 0 };
    this.lastMovingAt = 0;
  }
}
