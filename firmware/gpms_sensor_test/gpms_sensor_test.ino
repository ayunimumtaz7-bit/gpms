/*
 * GPMS - Uji & Kalibrasi Sensor DHT22 + Soil Moisture (tanpa WiFi/MQTT)
 * Board: ESP32 Dev Module (ESP-WROOM-32, 38 pin)
 * PCB  : Kelompok1 GreenHouse
 *
 * Header PCB:
 *   DHT22 : 5V | OUT -> GPIO32 | GND
 *   SOIL  : 5V | GND | OUT -> GPIO33 (ADC1, aman dipakai bersama WiFi)
 *
 * Library: "DHT sensor library" + "Adafruit Unified Sensor" (Adafruit)
 *
 * Cara pakai:
 *   1. Upload, buka Serial Monitor 115200 baud.
 *   2. Kalibrasi soil: tancapkan sensor di tanah/udara KERING lalu ketik  k  + Enter,
 *      lalu celupkan ke air / tanah basah penuh lalu ketik  b  + Enter.
 *   3. Salin nilai SOIL_ADC_DRY & SOIL_ADC_WET yang dicetak ke firmware gpms_esp32.ino.
 */

#include <DHT.h>

#define PIN_DHT22 32
#define PIN_SOIL  33
#define DHTTYPE   DHT22

// Nilai awal kalibrasi (sama dengan gpms_esp32.ino), diperbarui lewat perintah k / b
int soilAdcDry = 3200; // ADC saat kering  (0%)
int soilAdcWet = 1300; // ADC saat basah   (100%)

const int SOIL_SAMPLES = 16;               // dirata-rata agar bacaan ADC ESP32 tidak loncat-loncat
const unsigned long READ_INTERVAL_MS = 2500; // DHT22 maksimal 1 bacaan tiap 2 detik

DHT dht(PIN_DHT22, DHTTYPE);
unsigned long lastReadAt = 0;
int dhtFailCount = 0;

int readSoilRaw() {
  long total = 0;
  for (int i = 0; i < SOIL_SAMPLES; i++) {
    total += analogRead(PIN_SOIL);
    delay(3);
  }
  return total / SOIL_SAMPLES;
}

float soilPercent(int raw) {
  if (soilAdcDry == soilAdcWet) return 0;
  // Sensor soil: makin basah, nilai ADC makin KECIL
  float pct = (float)(soilAdcDry - raw) * 100.0f / (float)(soilAdcDry - soilAdcWet);
  return constrain(pct, 0.0f, 100.0f);
}

void printCalibration() {
  Serial.println("------------------------------------------------");
  Serial.printf("Salin ke gpms_esp32.ino:\n  const int SOIL_ADC_DRY = %d;\n  const int SOIL_ADC_WET = %d;\n",
                soilAdcDry, soilAdcWet);
  Serial.println("------------------------------------------------");
}

void handleSerialCommand() {
  if (!Serial.available()) return;
  char c = tolower(Serial.read());
  if (c == 'k') {
    soilAdcDry = readSoilRaw();
    Serial.printf("[Kalibrasi] KERING disimpan: raw = %d\n", soilAdcDry);
    printCalibration();
  } else if (c == 'b') {
    soilAdcWet = readSoilRaw();
    Serial.printf("[Kalibrasi] BASAH disimpan: raw = %d\n", soilAdcWet);
    printCalibration();
  }
}

void readSensors() {
  // ---------- Soil moisture ----------
  int soilRaw = readSoilRaw();
  float soilPct = soilPercent(soilRaw);
  Serial.printf("[SOIL ] raw = %4d | kelembaban tanah = %5.1f %%", soilRaw, soilPct);
  if (soilRaw <= 50)        Serial.print("  <- terlalu rendah, cek kabel OUT/GND sensor");
  else if (soilRaw >= 4050) Serial.print("  <- mentok 4095, sensor lepas / OUT > 3.3V?");
  Serial.println();

  // ---------- DHT22 ----------
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();
  if (isnan(temp) || isnan(hum)) {
    dhtFailCount++;
    Serial.printf("[DHT22] GAGAL baca (%dx). Cek kabel OUT ke GPIO32, 5V, GND, dan resistor pull-up 10k.\n",
                  dhtFailCount);
    return;
  }
  dhtFailCount = 0;
  float heatIndex = dht.computeHeatIndex(temp, hum, false);
  Serial.printf("[DHT22] suhu = %5.1f C | kelembaban udara = %5.1f %% | terasa = %5.1f C\n",
                temp, hum, heatIndex);
}

void setup() {
  Serial.begin(115200);
  delay(500);

  analogReadResolution(12);                  // 0 - 4095
  analogSetPinAttenuation(PIN_SOIL, ADC_11db); // rentang ukur sampai ~3.1 V

  dht.begin();
  Serial.println("\n=== GPMS Uji Sensor DHT22 + Soil Moisture ===");
  Serial.println("Ketik  k  = simpan nilai KERING,  b  = simpan nilai BASAH");
  printCalibration();
  delay(2000); // DHT22 butuh waktu stabil setelah dinyalakan
}

void loop() {
  handleSerialCommand();

  if (millis() - lastReadAt >= READ_INTERVAL_MS) {
    lastReadAt = millis();
    readSensors();
  }
}
