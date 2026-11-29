/**
 * Conexão com a bike via Web Bluetooth (Chrome/Edge) — SOMENTE LEITURA.
 * Só liga notificações; nunca escreve em característica nenhuma
 * (nem no Fitness Machine Control Point 0x2AD9).
 */
import {
  MACHINE_STATUS,
  parseHeartRate,
  parseIndoorBikeData,
  parseMachineStatus,
  parseTrainingStatus,
} from "./ftms";

const FTMS = 0x1826;
const HEART_RATE = 0x180d;
const DEVICE_INFO = 0x180a;
const BATTERY = 0x180f;
const INDOOR_BIKE_DATA = 0x2ad2;
const TRAINING_STATUS = 0x2ad3;
const MACHINE_STATUS_CHAR = 0x2ada;
const HR_MEASUREMENT = 0x2a37;

export const NAME_PREFIX = "WINNEK";

export type ConnStatus =
  | "idle"
  | "unsupported"
  | "requesting"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "demo"
  | "error";

export type Live = {
  speedKmh: number;
  cadenceRpm: number;
  distanceM: number;
  powerW: number;
  energyKcal: number;
  /** 0 = sem a mão no sensor */
  heartRateBpm: number;
  elapsedS: number;
  resistance: number;
  trainingStatus: number | null;
  lastPacketAt: number;
};

export type BikeSnapshot = {
  status: ConnStatus;
  deviceName: string | null;
  error: string | null;
  live: Live;
  /** contador que sobe quando a bike sinaliza início (0x04) ou volta a "Parada" */
  workoutSignal: { kind: "started" | "idle" | null; at: number };
};

const EMPTY_LIVE: Live = {
  speedKmh: 0,
  cadenceRpm: 0,
  distanceM: 0,
  powerW: 0,
  energyKcal: 0,
  heartRateBpm: 0,
  elapsedS: 0,
  resistance: 0,
  trainingStatus: null,
  lastPacketAt: 0,
};

type Listener = () => void;

export class BikeClient {
  private snap: BikeSnapshot = {
    status: "idle",
    deviceName: null,
    error: null,
    live: EMPTY_LIVE,
    workoutSignal: { kind: null, at: 0 },
  };
  private listeners = new Set<Listener>();
  private device: BluetoothDevice | null = null;
  private manualDisconnect = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private demoTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof navigator !== "undefined" && !("bluetooth" in navigator)) {
      this.snap = { ...this.snap, status: "unsupported" };
    }
  }

  // ---------- store (useSyncExternalStore)
  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
  getSnapshot = () => this.snap;
  private set(patch: Partial<BikeSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((l) => l());
  }
  private setLive(patch: Partial<Live>) {
    this.set({ live: { ...this.snap.live, ...patch, lastPacketAt: Date.now() } });
  }

  get supported() {
    return typeof navigator !== "undefined" && "bluetooth" in navigator;
  }

  // ---------- conexão
  /** Precisa ser chamado a partir de um clique (exigência do navegador). */
  async connect() {
    if (!this.supported) {
      this.set({ status: "unsupported" });
      return;
    }
    this.stopDemo();
    this.set({ status: "requesting", error: null });
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: NAME_PREFIX }],
        optionalServices: [FTMS, HEART_RATE, DEVICE_INFO, BATTERY],
      });
      await this.attach(device);
    } catch (e) {
      const err = e as DOMException;
      if (err?.name === "NotFoundError") {
        // usuário fechou o seletor
        this.set({ status: "idle" });
      } else {
        this.set({ status: "error", error: describeError(err) });
      }
    }
  }

  /**
   * Bike já autorizada neste navegador (Chrome com getDevices; no Linux precisa da flag
   * WebBluetoothNewPermissionsBackend). null = o navegador não sabe responder.
   */
  async findRemembered(): Promise<BluetoothDevice | null | undefined> {
    if (!this.supported) return undefined;
    const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> };
    if (!bt.getDevices) return undefined;
    try {
      const devices = await bt.getDevices();
      return devices.find((d) => (d.name ?? "").toUpperCase().startsWith(NAME_PREFIX)) ?? null;
    } catch {
      return undefined;
    }
  }

  /** Tenta reconectar sem seletor numa bike já autorizada. */
  async restore() {
    if (!this.supported || this.snap.status !== "idle") return;
    const bike = await this.findRemembered();
    if (!bike) return;
    try {
      await this.attach(bike);
    } catch {
      // bike desligada ou longe: volta a "idle" e o próximo ciclo tenta de novo
      this.set({ status: "idle" });
    }
  }

  private autoTimer: ReturnType<typeof setTimeout> | null = null;
  private restoring = false;

  /**
   * Modo TV: enquanto não houver conexão, tenta a bike conhecida a cada `everyMs`.
   * Para quando a pessoa desconecta pelo botão; volta quando ela conecta de novo.
   */
  startAutoRestore(everyMs = 8000) {
    if (this.autoTimer || typeof window === "undefined") return;
    const tick = async () => {
      if (!this.manualDisconnect && this.snap.status === "idle" && !this.restoring) {
        this.restoring = true;
        try {
          await this.restore();
        } finally {
          this.restoring = false;
        }
      }
      this.autoTimer = setTimeout(tick, everyMs);
    };
    this.autoTimer = setTimeout(tick, 0);
  }

  stopAutoRestore() {
    if (this.autoTimer) clearTimeout(this.autoTimer);
    this.autoTimer = null;
  }

  disconnect() {
    this.manualDisconnect = true;
    this.clearRetry();
    this.stopDemo();
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    this.set({ status: "idle", live: EMPTY_LIVE });
  }

  private async attach(device: BluetoothDevice) {
    if (this.device && this.device !== device) {
      this.device.removeEventListener("gattserverdisconnected", this.onDisconnected);
    }
    this.device = device;
    this.manualDisconnect = false;
    device.removeEventListener("gattserverdisconnected", this.onDisconnected);
    device.addEventListener("gattserverdisconnected", this.onDisconnected);
    this.set({ deviceName: device.name ?? "Bike" });
    await this.open();
  }

  private async open() {
    const device = this.device;
    if (!device?.gatt) return;
    this.set({ status: this.retryCount > 0 ? "reconnecting" : "connecting", error: null });
    const server = await device.gatt.connect();

    const ftms = await server.getPrimaryService(FTMS);
    const bikeData = await ftms.getCharacteristic(INDOOR_BIKE_DATA);
    bikeData.addEventListener("characteristicvaluechanged", this.onBikeData);
    await bikeData.startNotifications();

    await this.optionalNotify(ftms, TRAINING_STATUS, this.onTrainingStatus, true);
    await this.optionalNotify(ftms, MACHINE_STATUS_CHAR, this.onMachineStatus);

    try {
      const hr = await server.getPrimaryService(HEART_RATE);
      await this.optionalNotify(hr, HR_MEASUREMENT, this.onHeartRate);
    } catch {
      /* sem serviço de pulso: o pulso também vem no 0x2AD2 */
    }

    this.retryCount = 0;
    this.set({ status: "connected" });
  }

  private async optionalNotify(
    service: BluetoothRemoteGATTService,
    uuid: number,
    handler: (e: Event) => void,
    readFirst = false,
  ) {
    try {
      const ch = await service.getCharacteristic(uuid);
      if (readFirst && ch.properties.read) {
        const v = await ch.readValue();
        handler({ target: { value: v } } as unknown as Event);
      }
      ch.addEventListener("characteristicvaluechanged", handler);
      await ch.startNotifications();
    } catch {
      /* característica opcional */
    }
  }

  private onDisconnected = () => {
    if (this.manualDisconnect) return;
    this.set({ status: "reconnecting" });
    this.scheduleRetry();
  };

  private scheduleRetry() {
    this.clearRetry();
    const delay = Math.min(15000, 1000 * 2 ** Math.min(this.retryCount, 4));
    this.retryCount++;
    this.retryTimer = setTimeout(async () => {
      if (this.manualDisconnect) return;
      try {
        await this.open();
      } catch {
        this.scheduleRetry();
      }
    }, delay);
  }

  private clearRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  // ---------- handlers
  private onBikeData = (e: Event) => {
    const value = (e.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    try {
      const d = parseIndoorBikeData(value);
      const patch: Partial<Live> = {};
      if (d.speedKmh !== undefined) patch.speedKmh = d.speedKmh;
      if (d.cadenceRpm !== undefined) patch.cadenceRpm = d.cadenceRpm;
      if (d.distanceM !== undefined) patch.distanceM = d.distanceM;
      if (d.powerW !== undefined) patch.powerW = d.powerW;
      if (d.energyKcal !== undefined) patch.energyKcal = d.energyKcal;
      if (d.heartRateBpm !== undefined) patch.heartRateBpm = d.heartRateBpm;
      if (d.elapsedS !== undefined) patch.elapsedS = d.elapsedS;
      if (d.resistance !== undefined) patch.resistance = d.resistance;
      this.setLive(patch);
    } catch {
      /* pacote malformado: ignora */
    }
  };

  private onHeartRate = (e: Event) => {
    const value = (e.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    try {
      const bpm = parseHeartRate(value);
      if (bpm !== this.snap.live.heartRateBpm) this.setLive({ heartRateBpm: bpm });
    } catch {
      /* ignora */
    }
  };

  private onTrainingStatus = (e: Event) => {
    const value = (e.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    try {
      const status = parseTrainingStatus(value);
      this.set({ live: { ...this.snap.live, trainingStatus: status } });
      if (status === 0x01) this.set({ workoutSignal: { kind: "idle", at: Date.now() } });
    } catch {
      /* ignora */
    }
  };

  private onMachineStatus = (e: Event) => {
    const value = (e.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    try {
      if (parseMachineStatus(value) === MACHINE_STATUS.STARTED_OR_RESUMED_BY_USER) {
        this.set({ workoutSignal: { kind: "started", at: Date.now() } });
      }
    } catch {
      /* ignora */
    }
  };

  // ---------- modo demonstração (sem bike)
  startDemo() {
    this.disconnectSilently();
    this.set({ status: "demo", deviceName: "Demonstração", error: null, live: { ...EMPTY_LIVE, trainingStatus: 0x0d } });
    let cad = 70;
    let t = 0;
    let dist = 0;
    let kcal = 0;
    this.demoTimer = setInterval(() => {
      t += 0.5;
      const phase = Math.floor(t / 40) % 4; // alterna leve / forte / leve / parado curto
      const target = phase === 1 ? 105 : phase === 3 && t % 40 < 8 ? 0 : 75;
      cad += (target - cad) * 0.15 + (Math.random() - 0.5) * 3;
      cad = Math.max(0, cad);
      const c = Math.round(cad);
      const speed = Math.round(c * 0.266 * 100) / 100;
      dist += (speed / 3.6) * 0.5;
      kcal += c > 0 ? (c * 1.8 * 0.5) / 1000 : 0;
      const holdingPulse = t % 60 > 35;
      this.setLive({
        cadenceRpm: c,
        speedKmh: speed,
        powerW: Math.round(c * 1.8),
        distanceM: Math.floor(dist / 10) * 10,
        energyKcal: Math.floor(kcal),
        elapsedS: c > 0 || this.snap.live.elapsedS > 0 ? Math.floor(t) : 0,
        heartRateBpm: holdingPulse ? 110 + Math.round(c / 4) : 0,
      });
    }, 500);
  }

  private stopDemo() {
    if (this.demoTimer) clearInterval(this.demoTimer);
    this.demoTimer = null;
  }

  private disconnectSilently() {
    this.manualDisconnect = true;
    this.clearRetry();
    this.stopDemo();
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
  }
}

function describeError(e: DOMException | Error | undefined): string {
  const msg = e?.message ?? String(e);
  if (/globally disabled|not available|adapter/i.test(msg)) return "Bluetooth desligado ou indisponível neste computador.";
  if (/GATT|connect/i.test(msg)) return "Não consegui conectar. A bike está ligada e o app FitShow fechado?";
  return msg;
}
