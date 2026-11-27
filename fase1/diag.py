"""
Fase 1 - Diagnostico BLE da bike Winnek (FTMS). SOMENTE LEITURA.

- Escaneia pelo prefixo do nome ("WINNEK"), conecta.
- Lista todos os servicos/caracteristicas com propriedades.
- Le 0x2ACC (Fitness Machine Feature), 0x2AD6 (faixa de resistencia), 0x180A e 0x180F.
- Assina 0x2AD2 (Indoor Bike Data) e 0x2A37 (Heart Rate Measurement).
- Imprime hex cru + valores decodificados e grava tudo em JSONL.

Nunca escreve em caracteristica nenhuma (as unicas escritas sao as do descritor
CCCD que o proprio start_notify faz para ligar as notificacoes).

Uso: python diag.py [--seconds 900] [--prefix WINNEK]
"""

import argparse
import asyncio
import json
import struct
import sys
from datetime import datetime
from pathlib import Path

from bleak import BleakClient, BleakScanner


def uuid16(short: int) -> str:
    return f"0000{short:04x}-0000-1000-8000-00805f9b34fb"


FTMS_SERVICE = uuid16(0x1826)
FEATURE = uuid16(0x2ACC)
INDOOR_BIKE_DATA = uuid16(0x2AD2)
RESISTANCE_RANGE = uuid16(0x2AD6)
HR_MEASUREMENT = uuid16(0x2A37)
BATTERY_LEVEL = uuid16(0x2A19)

DEVICE_INFO = {
    uuid16(0x2A29): "manufacturer",
    uuid16(0x2A24): "model",
    uuid16(0x2A25): "serial",
    uuid16(0x2A27): "hardware_rev",
    uuid16(0x2A26): "firmware_rev",
    uuid16(0x2A28): "software_rev",
}

FORBIDDEN_SERVICES = {"f000ffc0-0451-4000-b000-000000000000"}  # TI OAD

MACHINE_FEATURES = [
    "Average Speed", "Cadence", "Total Distance", "Inclination",
    "Elevation Gain", "Pace", "Step Count", "Resistance Level",
    "Stride Count", "Expended Energy", "Heart Rate Measurement",
    "Metabolic Equivalent", "Elapsed Time", "Remaining Time",
    "Power Measurement", "Force on Belt and Power Output", "User Data Retention",
]
TARGET_FEATURES = [
    "Speed Target", "Inclination Target", "Resistance Target", "Power Target",
    "Heart Rate Target", "Targeted Expended Energy", "Targeted Step Number",
    "Targeted Stride Number", "Targeted Distance", "Targeted Training Time",
    "Targeted Time in Two HR Zones", "Targeted Time in Three HR Zones",
    "Targeted Time in Five HR Zones", "Indoor Bike Simulation",
    "Wheel Circumference", "Spin Down Control", "Targeted Cadence",
]


def now_iso() -> str:
    return datetime.now().isoformat(timespec="milliseconds")


class Log:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self.f = path.open("a", encoding="utf-8")

    def write(self, event: str, **data):
        rec = {"ts": now_iso(), "event": event, **data}
        self.f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        self.f.flush()

    def close(self):
        self.f.close()


def say(msg: str):
    print(f"[{datetime.now().strftime('%H:%M:%S.%f')[:-3]}] {msg}", flush=True)


# ---------------------------------------------------------------- decoders

def decode_feature(data: bytes) -> dict:
    out = {"machine": [], "target": []}
    if len(data) >= 4:
        m = struct.unpack_from("<I", data, 0)[0]
        out["machine_raw"] = f"0x{m:08x}"
        out["machine"] = [n for i, n in enumerate(MACHINE_FEATURES) if m & (1 << i)]
    if len(data) >= 8:
        t = struct.unpack_from("<I", data, 4)[0]
        out["target_raw"] = f"0x{t:08x}"
        out["target"] = [n for i, n in enumerate(TARGET_FEATURES) if t & (1 << i)]
    return out


def decode_indoor_bike(data: bytes) -> dict:
    """Decodifica 0x2AD2. Campos ausentes nao aparecem no dict."""
    if len(data) < 2:
        return {"error": "payload curto"}
    flags = struct.unpack_from("<H", data, 0)[0]
    o = 2
    v: dict = {"flags": f"0x{flags:04x}"}

    def take(fmt: str):
        nonlocal o
        size = struct.calcsize(fmt)
        if o + size > len(data):
            raise ValueError(f"faltam bytes no offset {o} para {fmt}")
        val = struct.unpack_from(fmt, data, o)[0]
        o += size
        return val

    def take_u24():
        nonlocal o
        if o + 3 > len(data):
            raise ValueError(f"faltam bytes no offset {o} para uint24")
        val = data[o] | (data[o + 1] << 8) | (data[o + 2] << 16)
        o += 3
        return val

    try:
        if not flags & (1 << 0):  # bit0 invertido: 0 = presente
            v["speed_kmh"] = take("<H") / 100
        else:
            v["more_data"] = True
        if flags & (1 << 1):
            v["avg_speed_kmh"] = take("<H") / 100
        if flags & (1 << 2):
            v["cadence_rpm"] = take("<H") / 2
        if flags & (1 << 3):
            v["avg_cadence_rpm"] = take("<H") / 2
        if flags & (1 << 4):
            v["distance_m"] = take_u24()
        if flags & (1 << 5):
            v["resistance"] = take("<h")
        if flags & (1 << 6):
            v["power_w"] = take("<h")
        if flags & (1 << 7):
            v["avg_power_w"] = take("<h")
        if flags & (1 << 8):
            v["energy_kcal"] = take("<H")
            v["energy_per_hour"] = take("<H")
            v["energy_per_min"] = take("<B")
        if flags & (1 << 9):
            v["hr_bpm"] = take("<B")
        if flags & (1 << 10):
            v["met"] = take("<B") / 10
        if flags & (1 << 11):
            v["elapsed_s"] = take("<H")
        if flags & (1 << 12):
            v["remaining_s"] = take("<H")
    except ValueError as e:
        v["error"] = str(e)
    if o < len(data):
        v["extra_bytes"] = data[o:].hex(" ")
    return v


def decode_hr(data: bytes) -> dict:
    if len(data) < 2:
        return {"error": "payload curto"}
    flags = data[0]
    v: dict = {"flags": f"0x{flags:02x}"}
    if flags & 0x01:
        if len(data) < 3:
            return {**v, "error": "payload curto"}
        v["hr_bpm"] = struct.unpack_from("<H", data, 1)[0]
    else:
        v["hr_bpm"] = data[1]
    sc = (flags >> 1) & 0x03
    if sc in (2, 3):
        v["sensor_contact"] = sc == 3
    return v


def fmt_values(v: dict) -> str:
    return "  ".join(f"{k}={val}" for k, val in v.items() if k != "flags")


# ---------------------------------------------------------------- main

CACHE = Path(__file__).parent / "bike.json"
ACTIVE_HOLD_S = 30  # continua gravando 30s depois que parar de pedalar


def load_cache() -> dict:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return {}


def save_cache(device):
    try:
        CACHE.write_text(json.dumps({"name": device.name, "address": device.address,
                                     "saved_at": now_iso()}, indent=2), encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass


async def find_bike(prefix: str, timeout: float):
    cached = load_cache().get("address")
    if cached:
        say(f"Tentando endereco salvo {cached}...")
        dev = await BleakScanner.find_device_by_address(cached, timeout=8)
        if dev:
            return dev
    say(f"Escaneando por '{prefix}*' (ate {timeout:.0f}s)... feche o app FitShow.")
    return await BleakScanner.find_device_by_filter(
        lambda d, adv: bool((d.name or adv.local_name or "").upper().startswith(prefix.upper())),
        timeout=timeout,
    )


async def safe_read(client: BleakClient, char, log: Log):
    try:
        return bytes(await client.read_gatt_char(char))
    except Exception as e:  # noqa: BLE001
        log.write("read_error", uuid=str(char.uuid), error=repr(e))
        say(f"  falha ao ler {char.uuid}: {e!r}")
        return None


async def session(args, log: Log, device, first: bool) -> str:
    """Uma conexao. Retorna 'timeout' ou 'disconnected'."""
    disconnected = asyncio.Event()

    def on_disconnect(_client):
        say("!! Conexao caiu.")
        log.write("disconnected")
        disconnected.set()

    async with BleakClient(device, disconnected_callback=on_disconnect) as client:
        say("CONECTADO.")
        log.write("connected", address=device.address)
        save_cache(device)

        def get_char(uuid: str):
            return client.services.get_characteristic(uuid)

        if first:
            say("Servicos e caracteristicas:")
            services = []
            for svc in client.services:
                chars = []
                note = " (TI OAD - nao tocar)" if svc.uuid.lower() in FORBIDDEN_SERVICES else ""
                say(f"  [S] {svc.uuid}  {svc.description}{note}")
                for ch in svc.characteristics:
                    say(f"      [C] {ch.uuid}  {','.join(ch.properties):<38} {ch.description}")
                    chars.append({"uuid": ch.uuid, "handle": ch.handle,
                                  "properties": ch.properties, "description": ch.description,
                                  "descriptors": [d.uuid for d in ch.descriptors]})
                services.append({"uuid": svc.uuid, "description": svc.description,
                                 "characteristics": chars})
            log.write("services", services=services)

            ch = get_char(FEATURE)
            if ch and "read" in ch.properties:
                data = await safe_read(client, ch, log)
                if data is not None:
                    feat = decode_feature(data)
                    say(f"Fitness Machine Feature: {data.hex(' ')}")
                    say(f"  suporta: {', '.join(feat['machine']) or '(nada)'}")
                    say(f"  alvos:   {', '.join(feat['target']) or '(nada)'}")
                    log.write("feature", hex=data.hex(" "), decoded=feat)

            ch = get_char(RESISTANCE_RANGE)
            if ch and "read" in ch.properties:
                data = await safe_read(client, ch, log)
                if data is not None and len(data) >= 6:
                    mn, mx, inc = struct.unpack_from("<hhH", data, 0)
                    say(f"Faixa de resistencia: min={mn} max={mx} passo={inc}")
                    log.write("resistance_range", hex=data.hex(" "), min=mn, max=mx, inc=inc)

            info = {}
            for uuid, name in DEVICE_INFO.items():
                ch = get_char(uuid)
                if ch and "read" in ch.properties:
                    data = await safe_read(client, ch, log)
                    if data is not None:
                        info[name] = data.decode("utf-8", errors="replace").strip("\x00 ")
            if info:
                say(f"Device Info: {info}")
            log.write("device_info", info=info)

            ch = get_char(BATTERY_LEVEL)
            if ch and "read" in ch.properties:
                data = await safe_read(client, ch, log)
                if data:
                    say(f"Bateria: {data[0]}%")
                    log.write("battery", percent=data[0], hex=data.hex(" "))

        # ---- notificacoes
        counts = {"bike": 0, "hr": 0}
        state = {"last_active": None, "recording": not args.only_active}
        loop = asyncio.get_running_loop()

        def should_record(moving: bool) -> bool:
            if not args.only_active:
                return True
            t = loop.time()
            if moving:
                state["last_active"] = t
            active = state["last_active"] is not None and t - state["last_active"] < ACTIVE_HOLD_S
            if active != state["recording"]:
                state["recording"] = active
                say(">> Pedalada detectada, GRAVANDO." if active else ">> Parado, pausando gravacao.")
                log.write("recording", on=active)
            return active

        def on_bike(_sender, data: bytearray):
            data = bytes(data)
            v = decode_indoor_bike(data)
            moving = (v.get("cadence_rpm") or 0) > 0 or (v.get("speed_kmh") or 0) > 0
            if not should_record(moving):
                return
            counts["bike"] += 1
            say(f"2AD2 {data.hex(' '):<60} {fmt_values(v)}")
            log.write("indoor_bike", hex=data.hex(" "), decoded=v)

        def on_hr(_sender, data: bytearray):
            data = bytes(data)
            v = decode_hr(data)
            if not should_record(False) and not v.get("hr_bpm"):
                return
            counts["hr"] += 1
            say(f"2A37 {data.hex(' '):<60} {fmt_values(v)}")
            log.write("heart_rate", hex=data.hex(" "), decoded=v)

        def make_raw(label: str, event: str):
            def cb(_sender, data: bytearray):
                data = bytes(data)
                say(f"{label} {data.hex(' ')}")
                log.write(event, hex=data.hex(" "))
            return cb

        targets = [(INDOOR_BIKE_DATA, on_bike, "Indoor Bike Data"),
                   (HR_MEASUREMENT, on_hr, "Heart Rate")]
        if args.extra:
            # Somente escuta (notify/indicate); nada e escrito nessas caracteristicas.
            targets += [(uuid16(0x2AD3), make_raw("2AD3", "training_status"), "Training Status"),
                        (uuid16(0x2ADA), make_raw("2ADA", "machine_status"), "Fitness Machine Status"),
                        (uuid16(0x2ACE), make_raw("2ACE", "cross_trainer"), "Cross Trainer Data")]
            ch = get_char(uuid16(0x2AD3))
            if ch and "read" in ch.properties:
                data = await safe_read(client, ch, log)
                if data is not None:
                    say(f"Training Status (leitura): {data.hex(' ')}")
                    log.write("training_status_read", hex=data.hex(" "))

        subscribed = []
        for uuid, cb, label in targets:
            ch = get_char(uuid)
            if ch and ("notify" in ch.properties or "indicate" in ch.properties):
                try:
                    await client.start_notify(ch, cb)
                    subscribed.append(uuid)
                    say(f"Assinado: {label}")
                except Exception as e:  # noqa: BLE001
                    say(f"Falha ao assinar {label}: {e!r}")
                    log.write("subscribe_error", uuid=uuid, error=repr(e))
        log.write("subscribed", uuids=subscribed)

        if args.only_active:
            say("PRONTO. Conectado e esperando; grava sozinho quando voce pedalar.")
        else:
            say(f"PRONTO PARA PEDALAR. Gravando por {args.seconds}s.")

        reason = "timeout"
        try:
            await asyncio.wait_for(disconnected.wait(),
                                   timeout=None if args.seconds <= 0 else args.seconds)
            reason = "disconnected"
        except asyncio.TimeoutError:
            pass

        if client.is_connected:
            for uuid in subscribed:
                try:
                    await client.stop_notify(uuid)
                except Exception:  # noqa: BLE001
                    pass
        say(f"Sessao encerrada ({reason}). Pacotes gravados: "
            f"Indoor Bike={counts['bike']} HR={counts['hr']}")
        log.write("session_end", reason=reason, counts=counts)
        return reason


async def run(args):
    logdir = Path(__file__).parent / "logs"
    log = Log(logdir / f"diag_{datetime.now():%Y%m%d_%H%M%S}.jsonl")
    say(f"Log: {log.path}")
    first = True
    try:
        while True:
            device = await find_bike(args.prefix, args.scan_timeout)
            if device is None:
                say("Bike nao encontrada. Ela esta ligada? O FitShow esta fechado?")
                log.write("not_found", prefix=args.prefix)
                if not args.reconnect:
                    return 2
                await asyncio.sleep(5)
                continue
            say(f"Encontrada: {device.name} [{device.address}]")
            log.write("found", name=device.name, address=device.address)
            try:
                reason = await session(args, log, device, first)
                first = False
            except Exception as e:  # noqa: BLE001
                say(f"Falha na conexao: {e!r}")
                log.write("connect_error", error=repr(e))
                reason = "error"
            if not args.reconnect or reason == "timeout":
                return 0
            say("Reconectando em 3s...")
            await asyncio.sleep(3)
    finally:
        log.close()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--prefix", default="WINNEK")
    p.add_argument("--seconds", type=int, default=900, help="0 = sem limite")
    p.add_argument("--scan-timeout", type=float, default=30)
    p.add_argument("--reconnect", action="store_true", help="reconecta sozinho se cair")
    p.add_argument("--only-active", action="store_true",
                   help="so grava quando estiver pedalando (+30s)")
    p.add_argument("--extra", action="store_true",
                   help="tambem escuta 2AD3, 2ADA e 2ACE (somente leitura)")
    p.add_argument("--keep", action="store_true",
                   help="atalho: --seconds 0 --reconnect --only-active")
    args = p.parse_args()
    if args.keep:
        args.seconds, args.reconnect, args.only_active = 0, True, True
    try:
        sys.exit(asyncio.run(run(args)))
    except KeyboardInterrupt:
        say("Interrompido.")


if __name__ == "__main__":
    main()
