import { describe, expect, it } from "vitest";
import fixtures from "./__fixtures__/winnek-bt712.json";
import {
  FtmsParseError,
  hexToBytes,
  parseHeartRate,
  parseIndoorBikeData,
  parseMachineStatus,
  parseTrainingStatus,
} from "./ftms";

type Fixture = { char: string; hex: string; decoded: Record<string, unknown> | null };
const fx = fixtures as Record<string, Fixture>;
const bike = (name: string) => parseIndoorBikeData(hexToBytes(fx[name].hex));

describe("parseIndoorBikeData (payloads reais da Winnek BT-712)", () => {
  it("pacote curto: só resistência, sem velocidade", () => {
    expect(bike("bike_resistance_only")).toEqual({ moreData: true, resistance: 0 });
  });

  it("bike parada antes do treino: tudo zero", () => {
    const d = bike("bike_idle_zero");
    expect(d).toMatchObject({ moreData: false, speedKmh: 0, cadenceRpm: 0, distanceM: 0, powerW: 0, energyKcal: 0, heartRateBpm: 0, elapsedS: 0 });
  });

  it("pedalada leve", () => {
    expect(bike("bike_pedaling_easy")).toMatchObject({ speedKmh: 18.6, cadenceRpm: 70, distanceM: 190, powerW: 126, energyKcal: 2, elapsedS: 30 });
  });

  it("pedalada forte", () => {
    const d = bike("bike_pedaling_hard");
    expect(d.cadenceRpm).toBeGreaterThanOrEqual(125);
    expect(d.speedKmh).toBeCloseTo(34.6, 1);
  });

  it("batimento vindo do sensor de mão", () => {
    expect(bike("bike_with_hr").heartRateBpm).toBe(72);
  });

  it("depois de parar: distância e calorias congeladas", () => {
    expect(bike("bike_stopped_after_ride")).toMatchObject({ speedKmh: 0, cadenceRpm: 0, distanceM: 700, energyKcal: 10 });
  });

  it("bate com o decodificador Python da Fase 1 em todos os pacotes de bike", () => {
    const keyMap: Record<string, string> = {
      speed_kmh: "speedKmh", cadence_rpm: "cadenceRpm", distance_m: "distanceM", resistance: "resistance",
      power_w: "powerW", energy_kcal: "energyKcal", energy_per_hour: "energyPerHour",
      energy_per_min: "energyPerMinute", hr_bpm: "heartRateBpm", elapsed_s: "elapsedS",
    };
    for (const f of Object.values(fx).filter((f) => f.char === "indoor_bike")) {
      const d = parseIndoorBikeData(hexToBytes(f.hex)) as Record<string, unknown>;
      for (const [py, ts] of Object.entries(keyMap)) {
        if (f.decoded && py in f.decoded) expect(d[ts]).toBe(f.decoded[py]);
      }
    }
  });

  it("payload truncado gera erro em vez de lixo", () => {
    expect(() => parseIndoorBikeData(hexToBytes("54 0b 44 07"))).toThrow(FtmsParseError);
  });
});

describe("parseHeartRate", () => {
  it("uint8", () => {
    expect(parseHeartRate(hexToBytes(fx.hr_72.hex))).toBe(72);
    expect(parseHeartRate(hexToBytes(fx.hr_zero.hex))).toBe(0);
  });
  it("uint16 quando bit0 = 1", () => {
    expect(parseHeartRate(hexToBytes("01 2c 01"))).toBe(300);
  });
});

describe("status do treino", () => {
  it("Training Status: modo manual e parada", () => {
    expect(parseTrainingStatus(hexToBytes("01 0d"))).toBe(0x0d);
    expect(parseTrainingStatus(hexToBytes("01 01"))).toBe(0x01);
  });
  it("Machine Status: iniciado pelo usuário", () => {
    expect(parseMachineStatus(hexToBytes("04"))).toBe(0x04);
  });
});
