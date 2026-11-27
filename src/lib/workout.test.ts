import { describe, expect, it } from "vitest";
import type { Live } from "./bike";
import { WorkoutTracker } from "./workout";

const live = (p: Partial<Live>): Live => ({
  speedKmh: 0, cadenceRpm: 0, distanceM: 0, powerW: 0, energyKcal: 0,
  heartRateBpm: 0, elapsedS: 0, resistance: 0, trainingStatus: 0x0d, lastPacketAt: 1, ...p,
});

describe("WorkoutTracker", () => {
  it("só começa quando a cadência passa de zero", () => {
    const t = new WorkoutTracker();
    expect(t.push(live({}), 0)).toBe(false);
    expect(t.active).toBe(false);
    expect(t.push(live({ cadenceRpm: 80, speedKmh: 21 }), 1000)).toBe(true);
    expect(t.active).toBe(true);
  });

  it("usa os contadores da bike e ignora pulso zerado", () => {
    const t = new WorkoutTracker();
    let now = 0;
    for (let s = 1; s <= 60; s++) {
      now = s * 1000;
      t.push(live({ cadenceRpm: 80, speedKmh: 21.3, powerW: 144, elapsedS: s, distanceM: s * 6, energyKcal: Math.floor(s / 12), heartRateBpm: s > 30 ? 120 : 0 }), now);
    }
    const w = t.finish(now)!;
    expect(w.durationS).toBe(60);
    expect(w.distanceM).toBe(360);
    expect(w.energyKcal).toBe(5);
    expect(w.avgCadenceRpm).toBe(80);
    expect(w.maxHeartRateBpm).toBe(120);
    expect(w.avgHeartRateBpm).toBe(120);
    expect(w.cadenceSeries.length).toBeGreaterThan(10);
    expect(t.active).toBe(false);
  });

  it("desconta contadores que já vinham de um treino anterior", () => {
    const t = new WorkoutTracker();
    t.push(live({ cadenceRpm: 80, elapsedS: 45, distanceM: 250, energyKcal: 6 }), 0);
    const w = t.finish(0 + 1)!; // força fim logo
    expect(w).toBeNull();
    t.push(live({ cadenceRpm: 80, elapsedS: 45, distanceM: 250, energyKcal: 6 }), 0);
    t.push(live({ cadenceRpm: 80, elapsedS: 75, distanceM: 430, energyKcal: 9 }), 30000);
    const w2 = t.finish(30000)!;
    expect(w2.durationS).toBe(30);
    expect(w2.distanceM).toBe(180);
    expect(w2.energyKcal).toBe(3);
  });

  it("treino curto demais (< 10 s) não é salvo", () => {
    const t = new WorkoutTracker();
    t.push(live({ cadenceRpm: 60, elapsedS: 1 }), 0);
    t.push(live({ cadenceRpm: 60, elapsedS: 4 }), 3000);
    expect(t.finish(3000)).toBeNull();
  });
});
