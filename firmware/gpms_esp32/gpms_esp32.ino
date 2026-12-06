/*
 * GPMS (Greenhouse Plant Management System) - Firmware ESP32
 * Board: ESP32 DevKit 38-pin (ESP-WROOM-32)
 * PCB  : GREENHOUSE KELOMPOK 1
 *
 * Library yang dibutuhkan (Arduino Library Manager):
 * - PubSubClient by Nick O'Leary
 * - ArduinoJson by Benoit Blanchon (v6/v7)
 * - DHT sensor library by Adafruit
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// ===================== KONFIGURASI WIFI & MQTT =====================
const char* WIFI_SSID     = "eepisGuest";
const char* WIFI_PASS     = "eepisapguest";
const char* MQTT_BROKER   = "10.253.55.46"; // IP LAN komputer yang menjalankan Docker Mosquitto (cek: ipconfig)
const int   MQTT_PORT     = 1883;
const char* MQTT_USER     = "gpms_mqtt";        // = MQTT_USERNAME di .env (broker menolak anonymous)
const char* MQTT_PASS     = "gpms_mqtt_secret"; // = MQTT_PASSWORD di .env
const char* DEVICE_ID     = "esp32-01";         // = DEVICE_ID di .env

// Topik harus sama dengan backend: greenhouse/{device_id}/{telemetry|command|status}
String TOPIC_TELEMETRY = String("greenhouse/") + DEVICE_ID + "/telemetry";
String TOPIC_COMMAND   = String("greenhouse/") + DEVICE_ID + "/command";
String TOPIC_STATUS    = String("greenhouse/") + DEVICE_ID + "/status";

// ===================== PEMETAAN PIN PCB FINAL ======================
#define PIN_DHT22            32  // Header: DHT22 / IN
#define PIN_SOIL             33  // Header: SOIL / IN (ADC1)
#define PIN_RELAY_PUMP       27  // Header: RELAY1 / IN pertama (CH 1)
#define PIN_RELAY_HUMIDIFIER 13  // Header: RELAY1 / IN kedua   (CH 2)
#define PIN_RELAY_FAN        25  // Header: RELAY2 / IN1        (CH 3)

// Modul relay umumnya active-LOW (LOW = ON, HIGH = OFF)
const bool RELAY_ACTIVE_LOW = true;

// Kalibrasi Soil Moisture (ubah sesuai hasil ukur sensor Anda)
const int SOIL_ADC_DRY = 3200; // Nilai ADC saat tanah kering (0%)
const int SOIL_ADC_WET = 1300; // Nilai ADC saat tanah basah penuh (100%)

#define DHTTYPE DHT22
DHT dht(PIN_DHT22, DHTTYPE);

WiFiClient espClient;
PubSubClient mqtt(espClient);

bool statePump = false;
bool stateHum  = false;
bool stateFan  = false;

unsigned long pumpOffAt = 0;
unsigned long humOffAt  = 0;
unsigned long fanOffAt  = 0;
unsigned long lastTelemetryAt = 0;

void writeRelay(int pin, bool on) {
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(pin, on ? LOW : HIGH);
  } else {
    digitalWrite(pin, on ? HIGH : LOW);
  }
}

void initRelaysSafely() {
  int pins[] = {PIN_RELAY_PUMP, PIN_RELAY_HUMIDIFIER, PIN_RELAY_FAN};
  for (int i = 0; i < 3; i++) {
    // Set level OFF terlebih dahulu sebelum pinMode(OUTPUT) agar relay tidak menyala saat boot
    digitalWrite(pins[i], RELAY_ACTIVE_LOW ? HIGH : LOW);
    pinMode(pins[i], OUTPUT);
  }
}

float readSoilMoisturePercent(int* rawOut) {
  int raw = analogRead(PIN_SOIL);
  if (rawOut) *rawOut = raw;
  float pct = map(raw, SOIL_ADC_DRY, SOIL_ADC_WET, 0, 100);
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return pct;
}

// Format command dari backend: {"pump":"on","duration":8} / {"pump":"off"} / {"humidifier":"on","duration":15}
void applyChannel(JsonDocument& doc, const char* key, int pin, bool& state, unsigned long& offAt) {
  const char* val = doc[key] | "";
  if (strcasecmp(val, "on") == 0) {
    int durationSec = doc["duration"] | 0;
    state = true;
    offAt = durationSec > 0 ? millis() + (unsigned long)durationSec * 1000UL : 0;
  } else if (strcasecmp(val, "off") == 0) {
    state = false;
    offAt = 0;
  } else {
    return;
  }
  writeRelay(pin, state);
  Serial.printf("[CMD] %s -> %s\n", key, state ? "ON" : "OFF");
}

void autoOff(int pin, bool& state, unsigned long& offAt, unsigned long now) {
  if (offAt > 0 && (long)(now - offAt) >= 0) {
    state = false;
    offAt = 0;
    writeRelay(pin, false);
  }
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, payload, length)) return;

  applyChannel(doc, "pump", PIN_RELAY_PUMP, statePump, pumpOffAt);
  applyChannel(doc, "humidifier", PIN_RELAY_HUMIDIFIER, stateHum, humOffAt);
  // Key MQTT tetap "relay3" karena backend mengirim channel relay3 untuk kipas
  applyChannel(doc, "relay3", PIN_RELAY_FAN, stateFan, fanOffAt);

  // Backend mengonfirmasi command dari telemetry, jadi kirim telemetry secepatnya
  lastTelemetryAt = 0;
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("[WiFi] Menghubungkan");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println(" Terhubung! IP: " + WiFi.localIP().toString());
}

void connectMqtt() {
  while (!mqtt.connected()) {
    Serial.print("[MQTT] Menghubungkan ke broker...");
    // LWT "offline" (retained) dikirim broker otomatis bila ESP32 putus
    if (mqtt.connect(DEVICE_ID, MQTT_USER, MQTT_PASS, TOPIC_STATUS.c_str(), 1, true, "offline")) {
      Serial.println(" OK");
      mqtt.publish(TOPIC_STATUS.c_str(), "online", true);
      mqtt.subscribe(TOPIC_COMMAND.c_str(), 1);
    } else {
      // rc=5 = username/password salah, rc=-2 = IP broker/port tidak terjangkau
      Serial.print(" gagal rc=");
      Serial.println(mqtt.state());
      delay(3000);
    }
  }
}

void publishTelemetry() {
  int soilRaw = 0;
  float soilPct = readSoilMoisturePercent(&soilRaw);
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();

  if (isnan(temp) || isnan(hum)) {
    Serial.println("[DHT22] Gagal membaca sensor, cek kabel GPIO32.");
    return;
  }

  // Nama field wajib sama dengan backend: temp, hum, soil (wajib), soil_raw, pump, humidifier, rssi
  StaticJsonDocument<320> doc;
  doc["temp"] = round(temp * 10.0) / 10.0;
  doc["hum"] = round(hum * 10.0) / 10.0;
  doc["soil"] = round(soilPct * 10.0) / 10.0;
  doc["soil_raw"] = soilRaw;
  doc["pump"] = statePump;
  doc["humidifier"] = stateHum;
  doc["relay3"] = stateFan;
  doc["rssi"] = WiFi.RSSI();

  char buf[320];
  serializeJson(doc, buf);
  mqtt.publish(TOPIC_TELEMETRY.c_str(), buf);
  Serial.println("[Telemetry] " + String(buf));
}

void setup() {
  Serial.begin(115200);
  initRelaysSafely();
  dht.begin();
  connectWiFi();
  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  unsigned long now = millis();
  autoOff(PIN_RELAY_PUMP, statePump, pumpOffAt, now);
  autoOff(PIN_RELAY_HUMIDIFIER, stateHum, humOffAt, now);
  autoOff(PIN_RELAY_FAN, stateFan, fanOffAt, now);

  if (lastTelemetryAt == 0 || now - lastTelemetryAt >= 3000) {
    lastTelemetryAt = now;
    publishTelemetry();
  }
}
