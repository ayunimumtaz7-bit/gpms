import json
import logging
import random
import threading
import time
import paho.mqtt.client as mqtt

from app.config import settings
from app.services.telemetry_service import register_simulator_stopper

logger = logging.getLogger("gpms.simulator")

_stop_event = threading.Event()
_paused_devices: set[str] = set()
_sim_thread: threading.Thread | None = None

_state = {
    "soil": 46.5,
    "temp": 26.0,
    "hum": 68.0,
    "pump": False,
    "humidifier": False,
    "relay3": False,
    "relay4": False,
    "pump_off_at": 0.0,
    "hum_off_at": 0.0,
    "r3_off_at": 0.0,
    "r4_off_at": 0.0,
}


def stop_for_device(device_id: str) -> None:
    if device_id not in _paused_devices:
        _paused_devices.add(device_id)
        logger.info("ESP32 asli terdeteksi pada %s, simulator dihentikan untuk perangkat ini.", device_id)


def _on_sim_message(client, userdata, msg):
    """Simulator subscribe topik command persis seperti ESP32 asli."""
    try:
        data = json.loads(msg.payload.decode("utf-8"))
    except Exception:
        return

    now = time.monotonic()
    for ch, off_key in (
        ("pump", "pump_off_at"),
        ("humidifier", "hum_off_at"),
        ("relay3", "r3_off_at"),
        ("relay4", "r4_off_at"),
    ):
        if ch in data:
            val = str(data[ch]).lower()
            if val == "on":
                _state[ch] = True
                dur = int(data.get("duration", 0) or 0)
                _state[off_key] = now + dur if dur > 0 else 0.0
            elif val == "off":
                _state[ch] = False
                _state[off_key] = 0.0


def _simulator_loop() -> None:
    device_id = settings.device_id
    sim_client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=f"gpms-sim-{device_id}",
    )
    if settings.mqtt_username:
        sim_client.username_pw_set(settings.mqtt_username, settings.mqtt_password)

    status_topic = f"greenhouse/{device_id}/status"
    sim_client.will_set(status_topic, payload="offline", qos=1, retain=True)
    sim_client.on_message = _on_sim_message

    while not _stop_event.is_set():
        try:
            sim_client.connect(settings.mqtt_host, settings.mqtt_port, keepalive=30)
            sim_client.loop_start()
            sim_client.publish(status_topic, payload="online", qos=1, retain=True)
            sim_client.subscribe(f"greenhouse/{device_id}/command", qos=1)
            logger.info("Simulator ESP32 terhubung ke MQTT sebagai %s.", device_id)
            break
        except Exception as exc:
            logger.warning("Simulator menunggu broker MQTT (%s)...", exc)
            _stop_event.wait(3.0)

    while not _stop_event.is_set():
        if device_id not in _paused_devices:
            now = time.monotonic()
            # Cek auto-off timer durasi seperti di ESP32
            for ch, off_key in (
                ("pump", "pump_off_at"),
                ("humidifier", "hum_off_at"),
                ("relay3", "r3_off_at"),
                ("relay4", "r4_off_at"),
            ):
                if _state[ch] and _state[off_key] > 0 and now >= _state[off_key]:
                    _state[ch] = False
                    _state[off_key] = 0.0

            # Update nilai sensor realistis
            if _state["pump"]:
                _state["soil"] = min(92.0, _state["soil"] + 2.6 + random.uniform(0.1, 0.7))
            else:
                _state["soil"] = max(20.0, _state["soil"] - 0.3 - random.uniform(0.0, 0.2))

            if _state["humidifier"]:
                _state["hum"] = min(90.0, _state["hum"] + 1.8 + random.uniform(0.1, 0.5))
            else:
                _state["hum"] = max(50.0, min(90.0, _state["hum"] - 0.2 + random.uniform(-0.3, 0.3)))

            cooling = (-0.15 if _state["humidifier"] else 0.0) + (-0.2 if _state["relay3"] else 0.0)
            _state["temp"] = max(
                22.0, min(32.0, _state["temp"] + cooling + random.uniform(-0.25, 0.25))
            )

            soil_val = round(_state["soil"], 1)
            payload = {
                "temp": round(_state["temp"], 1),
                "hum": round(_state["hum"], 1),
                "soil": soil_val,
                "soil_raw": int(2900 - soil_val * 16),
                "pump": _state["pump"],
                "humidifier": _state["humidifier"],
                "rssi": -56 - random.randint(0, 6),
                "sim": True,
            }
            sim_client.publish(f"greenhouse/{device_id}/telemetry", json.dumps(payload), qos=0)

        _stop_event.wait(3.0)

    try:
        sim_client.publish(status_topic, payload="offline", qos=1, retain=True)
        sim_client.loop_stop()
        sim_client.disconnect()
    except Exception:
        pass


def start_simulator() -> None:
    global _sim_thread
    register_simulator_stopper(stop_for_device)
    if not settings.simulator:
        logger.info("Simulator nonaktif (SIMULATOR=false).")
        return
    _stop_event.clear()
    _sim_thread = threading.Thread(target=_simulator_loop, daemon=True, name="gpms-simulator")
    _sim_thread.start()


def stop_simulator() -> None:
    _stop_event.set()
