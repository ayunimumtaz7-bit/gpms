from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

# Cari file .env di root project
ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    backend_port: int = 8000
    client_origin: str = "http://localhost:5173"

    # Database: "postgres" atau "sqlite" (fallback tanpa Docker)
    db_mode: str = "postgres"
    pghost: str = "localhost"
    pgport: int = 5432
    pguser: str = "gpms"
    pgpassword: str = "gpms_secret"
    pgdatabase: str = "gpms"
    sqlite_path: str = "./gpms_fallback.db"

    # MQTT Broker
    mqtt_host: str = "localhost"
    mqtt_port: int = 1883
    mqtt_username: str = "gpms_mqtt"
    mqtt_password: str = "gpms_mqtt_secret"
    device_id: str = "esp32-01"

    # Simulator & Aturan Keselamatan
    simulator: bool = True
    demo_mode: bool = True
    humidifier_auto_enabled: bool = True
    retention_days: int = 30

    # JWT Auth
    jwt_secret: str = "gpms-super-secret-jwt-key-change-in-production"
    jwt_expire_minutes: int = 10080  # 7 hari

    # Akun admin default
    admin_username: str = "admin"
    admin_password: str = "gpmsadmin"

    # Opsional notifikasi Telegram
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""

    @property
    def database_url(self) -> str:
        if self.db_mode.lower() == "sqlite":
            return f"sqlite:///{self.sqlite_path}"
        return (
            f"postgresql+psycopg2://{self.pguser}:{self.pgpassword}"
            f"@{self.pghost}:{self.pgport}/{self.pgdatabase}"
        )


settings = Settings()
