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
const char* WIFI_SSID     = "NAMA_WIFI_ANDA";
const char* WIFI_PASS     = "PASSWORD_WIFI_ANDA";
const char* MQTT_BROKER   = "192.168.1.100"; // IP komputer yang menjalankan Mosquitto
const int   MQTT_PORT     = 1883;
const char* DEVICE_ID     = "esp32-01";
const char* TOPIC_PREFIX  = "gpms/greenhouse-a";

// ===================== PEMETAAN PIN PCB FINAL ======================
#define PIN_DHT22            32  // Header: DHT22 / IN
#define PIN_SOIL             33  // Header: SOIL / IN (ADC1)
#define PIN_RELAY_PUMP       27  // Header: RELAY1 / IN pertama (CH 1)
#define PIN_RELAY_HUMIDIFIER 13  // Header: RELAY1 / IN kedua   (CH 2)
#define PIN_RELAY_3          25  // Header: RELAY2 / IN1        (CH 3)
#define PIN_RELAY_4          26  // Header: RELAY2 / IN2        (CH 4)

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
bool stateR3   = false;
bool stateR4   = false;

unsigned long pumpOffAt = 0;
unsigned long humOffAt  = 0;
unsigned long lastTelemetryAt = 0;

void writeRelay(int pin, bool on) {
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(pin, on ? LOW : HIGH);
  } else {
    digitalWrite(pin, on ? HIGH : LOW);
  }
}

void initRelaysSafely() {
  int pins[] = {PIN_RELAY_PUMP, PIN_RELAY_HUMIDIFIER, PIN_RELAY_3, PIN_RELAY_4};
  for (int i = 0; i < 4; i++) {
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

void sendAck(const char* cmdId, bool ok) {
  if (!cmdId || strlen(cmdId) == 0) return;
  StaticJsonDocument<128> doc;
  doc["cmdId"] = cmdId;
  doc["ok"] = ok;
  char buf[128];
  serializeJson(doc, buf);
  String topic = String(TOPIC_PREFIX) + "/ack";
  mqtt.publish(topic.c_str(), buf);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) return;

  const char* stateStr = doc["state"] | "OFF";
  bool turnOn = (strcmp(stateStr, "ON") == 0);
  int durationSec = doc["durationSec"] | 0;
  const char* cmdId = doc["cmdId"] | "";

  String t = String(topic);
  if (t.endsWith("/cmd/pump")) {
    statePump = turnOn;
    writeRelay(PIN_RELAY_PUMP, statePump);
    pumpOffAt = (turnOn && durationSec > 0) ? millis() + (unsigned long)durationSec * 1000UL : 0;
  } else if (t.endsWith("/cmd/humidifier")) {
    stateHum = turnOn;
    writeRelay(PIN_RELAY_HUMIDIFIER, stateHum);
    humOffAt = (turnOn && durationSec > 0) ? millis() + (unsigned long)durationSec * 1000UL : 0;
  } else if (t.endsWith("/cmd/relay3")) {
    stateR3 = turnOn;
    writeRelay(PIN_RELAY_3, stateR3);
  } else if (t.endsWith("/cmd/relay4")) {
    stateR4 = turnOn;
    writeRelay(PIN_RELAY_4, stateR4);
  }

  sendAck(cmdId, true);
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
  String statusTopic = String(TOPIC_PREFIX) + "/status";
  String willPayload = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"online\":false}";

  while (!mqtt.connected()) {
    Serial.print("[MQTT] Menghubungkan ke broker...");
    if (mqtt.connect(DEVICE_ID, nullptr, nullptr, statusTopic.c_str(), 1, true, willPayload.c_str())) {
      Serial.println(" OK");
      String onlinePayload = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"online\":true}";
      mqtt.publish(statusTopic.c_str(), onlinePayload.c_str(), true);

      mqtt.subscribe((String(TOPIC_PREFIX) + "/cmd/pump").c_str());
      mqtt.subscribe((String(TOPIC_PREFIX) + "/cmd/humidifier").c_str());
      mqtt.subscribe((String(TOPIC_PREFIX) + "/cmd/relay3").c_str());
      mqtt.subscribe((String(TOPIC_PREFIX) + "/cmd/relay4").c_str());
    } else {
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

  StaticJsonDocument<320> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["soilMoisture"] = round(soilPct * 10.0) / 10.0;
  doc["soilRaw"] = soilRaw;
  doc["temperature"] = round(temp * 10.0) / 10.0;
  doc["humidity"] = round(hum * 10.0) / 10.0;
  doc["pump"] = statePump;
  doc["humidifier"] = stateHum;
  doc["relay3"] = stateR3;
  doc["relay4"] = stateR4;
  doc["rssi"] = WiFi.RSSI();

  char buf[320];
  serializeJson(doc, buf);
  String topic = String(TOPIC_PREFIX) + "/telemetry";
  mqtt.publish(topic.c_str(), buf);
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
  if (pumpOffAt > 0 && now >= pumpOffAt) {
    statePump = false;
    pumpOffAt = 0;
    writeRelay(PIN_RELAY_PUMP, false);
  }
  if (humOffAt > 0 && now >= humOffAt) {
    stateHum = false;
    humOffAt = 0;
    writeRelay(PIN_RELAY_HUMIDIFIER, false);
  }

  if (now - lastTelemetryAt >= 3000) {
    lastTelemetryAt = now;
    publishTelemetry();
  }
}
