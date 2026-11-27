/**
 * Decodificadores das características Bluetooth da bike (FTMS + Heart Rate).
 * Somente leitura: nada aqui escreve na bike.
 *
 * Formatos validados com payloads reais da Winnek BT-712 (fase1/fixtures_reais.json).
 */

export type IndoorBikeData = {
  /** true quando o pacote NÃO traz velocidade (bit0 = 1, "More Data"). */
  moreData: boolean;
  speedKmh?: number;
  avgSpeedKmh?: number;
  cadenceRpm?: number;
  avgCadenceRpm?: number;
  distanceM?: number;
  resistance?: number;
  powerW?: number;
  avgPowerW?: number;
  energyKcal?: number;
  energyPerHour?: number;
  energyPerMinute?: number;
  heartRateBpm?: number;
  met?: number;
  elapsedS?: number;
  remainingS?: number;
};

export class FtmsParseError extends Error {}

class Reader {
  private offset: number;
  constructor(private view: DataView, start = 0) {
    this.offset = start;
  }
  private need(n: number) {
    if (this.offset + n > this.view.byteLength) {
      throw new FtmsParseError(`faltam bytes no offset ${this.offset}`);
    }
  }
  u8() { this.need(1); return this.view.getUint8(this.offset++); }
  u16() { this.need(2); const v = this.view.getUint16(this.offset, true); this.offset += 2; return v; }
  s16() { this.need(2); const v = this.view.getInt16(this.offset, true); this.offset += 2; return v; }
  u24() {
    this.need(3);
    const v = this.view.getUint8(this.offset) | (this.view.getUint8(this.offset + 1) << 8) | (this.view.getUint8(this.offset + 2) << 16);
    this.offset += 3;
    return v;
  }
}

function toView(data: DataView | ArrayBuffer | Uint8Array): DataView {
  if (data instanceof DataView) return data;
  if (data instanceof Uint8Array) return new DataView(data.buffer, data.byteOffset, data.byteLength);
  return new DataView(data);
}

/** 0x2AD2 Indoor Bike Data */
export function parseIndoorBikeData(data: DataView | ArrayBuffer | Uint8Array): IndoorBikeData {
  const view = toView(data);
  const r = new Reader(view);
  const flags = r.u16();
  const has = (bit: number) => (flags & (1 << bit)) !== 0;
  const out: IndoorBikeData = { moreData: has(0) };

  if (!has(0)) out.speedKmh = r.u16() / 100; // bit0 invertido: 0 = presente
  if (has(1)) out.avgSpeedKmh = r.u16() / 100;
  if (has(2)) out.cadenceRpm = r.u16() / 2;
  if (has(3)) out.avgCadenceRpm = r.u16() / 2;
  if (has(4)) out.distanceM = r.u24();
  if (has(5)) out.resistance = r.s16();
  if (has(6)) out.powerW = r.s16();
  if (has(7)) out.avgPowerW = r.s16();
  if (has(8)) {
    out.energyKcal = r.u16();
    out.energyPerHour = r.u16();
    out.energyPerMinute = r.u8();
  }
  if (has(9)) out.heartRateBpm = r.u8();
  if (has(10)) out.met = r.u8() / 10;
  if (has(11)) out.elapsedS = r.u16();
  if (has(12)) out.remainingS = r.u16();
  return out;
}

/** 0x2A37 Heart Rate Measurement. 0 = sem a mão no sensor. */
export function parseHeartRate(data: DataView | ArrayBuffer | Uint8Array): number {
  const r = new Reader(toView(data));
  const flags = r.u8();
  return flags & 0x01 ? r.u16() : r.u8();
}

export const TRAINING_STATUS: Record<number, string> = {
  0x00: "Outro",
  0x01: "Parada",
  0x02: "Aquecimento",
  0x03: "Intervalo leve",
  0x04: "Intervalo forte",
  0x05: "Recuperação",
  0x06: "Isométrico",
  0x07: "Controle de FC",
  0x08: "Teste",
  0x09: "Abaixo da zona",
  0x0a: "Acima da zona",
  0x0b: "Desaquecimento",
  0x0c: "Controle de potência",
  0x0d: "Modo manual",
  0x0e: "Pré-treino",
  0x0f: "Pós-treino",
};

/** 0x2AD3 Training Status: byte 0 = flags, byte 1 = status. */
export function parseTrainingStatus(data: DataView | ArrayBuffer | Uint8Array): number {
  const r = new Reader(toView(data));
  r.u8();
  return r.u8();
}

/** 0x2ADA Fitness Machine Status: byte 0 = op code. */
export function parseMachineStatus(data: DataView | ArrayBuffer | Uint8Array): number {
  return new Reader(toView(data)).u8();
}

export const MACHINE_STATUS = {
  RESET: 0x01,
  STOPPED_OR_PAUSED_BY_USER: 0x02,
  STOPPED_BY_SAFETY_KEY: 0x03,
  STARTED_OR_RESUMED_BY_USER: 0x04,
} as const;

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}
