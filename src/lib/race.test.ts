import { describe, expect, it } from "vitest";
import { RaceSim } from "./race";

describe("RaceSim", () => {
  it("ninguém anda antes da primeira pedalada", () => {
    const sim = new RaceSim({ lengthM: 1000, bots: 3, difficulty: "medio", seed: 1 });
    for (let i = 0; i < 100; i++) sim.step(0.1, 0);
    expect(sim.started).toBe(false);
    expect(sim.racers.every((r) => r.distanceM === 0)).toBe(true);
  });

  it("o jogador anda na velocidade da bike", () => {
    const sim = new RaceSim({ lengthM: 5000, bots: 0, difficulty: "medio", seed: 1 });
    for (let i = 0; i < 600; i++) sim.step(0.1, 36); // 60 s a 36 km/h = 10 m/s
    expect(sim.player.distanceM).toBeCloseTo(600, 0);
  });

  it("bots ficam perto da dificuldade escolhida", () => {
    const sim = new RaceSim({ lengthM: 100000, bots: 3, difficulty: "medio", seed: 7 });
    for (let i = 0; i < 3000; i++) sim.step(0.1, 20);
    const bots = sim.racers.filter((r) => !r.isPlayer);
    for (const b of bots) {
      const avgKmh = (b.distanceM / sim.elapsedS) * 3.6;
      expect(avgKmh).toBeGreaterThan(15);
      expect(avgKmh).toBeLessThan(31);
    }
  });

  it("termina quando o jogador cruza a chegada e ordena por tempo", () => {
    const sim = new RaceSim({ lengthM: 1000, bots: 3, difficulty: "facil", seed: 3 });
    let guard = 0;
    while (!sim.finished && guard++ < 10000) sim.step(0.1, 40);
    expect(sim.finished).toBe(true);
    expect(sim.player.finishTimeS).toBeCloseTo(90, 0); // 1000 m a 40 km/h
    expect(sim.playerPosition()).toBe(1);
  });

  it("passeio livre nunca termina", () => {
    const sim = new RaceSim({ lengthM: null, bots: 0, difficulty: "medio", seed: 1 });
    for (let i = 0; i < 10000; i++) sim.step(0.1, 30);
    expect(sim.finished).toBe(false);
  });

  it("cachorros entram na corrida com nome e tipo", () => {
    const sim = new RaceSim({ lengthM: 2000, bots: 1, difficulty: "medio", seed: 2, dogs: true });
    expect(sim.racers.map((r) => r.name)).toEqual(expect.arrayContaining(["Jacan", "Zarah"]));
    expect(sim.racers.find((r) => r.name === "Jacan")?.kind).toBe("salsicha");
    expect(sim.racers.find((r) => r.name === "Zarah")?.kind).toBe("pitmonster");
    for (let i = 0; i < 600; i++) sim.step(0.1, 20);
    expect(sim.racers.every((r) => r.distanceM > 100)).toBe(true);
  });

  it("no passeio os cachorros acompanham você e param junto", () => {
    const sim = new RaceSim({ lengthM: null, bots: 0, difficulty: "medio", seed: 2, dogs: true });
    for (let i = 0; i < 1200; i++) sim.step(0.1, 25);
    for (const dog of sim.racers.filter((r) => !r.isPlayer)) expect(Math.abs(dog.distanceM - sim.player.distanceM)).toBeLessThan(8);
    for (let i = 0; i < 200; i++) sim.step(0.1, 0);
    for (const dog of sim.racers.filter((r) => !r.isPlayer)) expect(dog.speedKmh).toBeLessThan(1);
  });
});
