import json
import logging
import paho.mqtt.client as mqtt

from app.config import settings
from app.database import SessionLocal
from app.services.control_service import register_mqtt_publisher
from app.services.telemetry_service import handle_device_status_message, process_telemetry_payload

logger = logging.getLogger("gpms.mqtt")

_client: mqtt.Client | None = None
_connected = False


def is_mqtt_connected() -> bool:
    return _connected


def publish_command(device_id: str, payload: dict) -> bool:
    if not _client or not _connected:
        return False
    topic = f"greenhouse/{device_id}/command"
    _client.publish(topic, json.dumps(payload), qos=1)
    return True


def _on_connect(client, userdata, flags, reason_code, properties=None):
    global _connected
    if reason_code == 0:
        _connected = True
        logger.info("Terhubung ke broker MQTT %s:%d", settings.mqtt_host, settings.mqtt_port)
        client.subscribe("greenhouse/+/telemetry", qos=0)
        client.subscribe("greenhouse/+/status", qos=1)
    else:
        _connected = False
        logger.warning("Gagal koneksi MQTT rc=%s", reason_code)


def _on_disconnect(client, userdata, disconnect_flags, reason_code, properties=None):
    global _connected
    _connected = False
    logger.warning("Koneksi MQTT terputus (rc=%s), akan reconnect otomatis.", reason_code)


def _on_message(client, userdata, msg):
    topic_parts = msg.topic.split("/")
    if len(topic_parts) != 3 or topic_parts[0] != "greenhouse":
        return

    device_id = topic_parts[1]
    kind = topic_parts[2]
    raw_text = msg.payload.decode("utf-8", errors="ignore").strip()

    db = SessionLocal()
    try:
        if kind == "status":
            low = raw_text.lower()
            if low in ("online", "offline"):
                handle_device_status_message(db, device_id, low == "online")
            else:
                try:
                    data = json.loads(raw_text)
                    handle_device_status_message(db, device_id, bool(data.get("online", False)))
                except Exception:
                    logger.warning("Payload status tidak valid di %s: %s", msg.topic, raw_text)
            return

        if kind == "telemetry":
            try:
                data = json.loads(raw_text)
                if not isinstance(data, dict):
                    raise ValueError("Payload bukan JSON object")
                for req_key in ("temp", "hum", "soil"):
                    if req_key not in data:
                        raise ValueError(f"Field '{req_key}' tidak ditemukan")
            except Exception as exc:
                # Payload rusak diabaikan dan dicatat tanpa crash
                logger.warning("Payload telemetry rusak di %s (%s): %s", msg.topic, exc, raw_text)
                return

            process_telemetry_payload(db, device_id, data)
    except Exception as exc:
        logger.error("Error memproses pesan MQTT %s: %s", msg.topic, exc)
    finally:
        db.close()


def start_mqtt_client() -> None:
    global _client
    register_mqtt_publisher(publish_command)

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id="gpms-fastapi-backend",
    )
    if settings.mqtt_username:
        client.username_pw_set(settings.mqtt_username, settings.mqtt_password)

    client.reconnect_delay_set(min_delay=1, max_delay=30)
    client.on_connect = _on_connect
    client.on_disconnect = _on_disconnect
    client.on_message = _on_message

    try:
        client.connect_async(settings.mqtt_host, settings.mqtt_port, keepalive=30)
        client.loop_start()
        _client = client
    except Exception as exc:
        logger.warning("Tidak dapat memulai koneksi MQTT: %s", exc)


def stop_mqtt_client() -> None:
    if _client:
        _client.loop_stop()
        _client.disconnect()
