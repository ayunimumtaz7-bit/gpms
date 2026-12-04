from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.config import settings

# Buat engine SQLAlchemy 2.0 sinkron
connect_args = {"check_same_thread": False} if settings.db_mode.lower() == "sqlite" else {}

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,  # Reconnect otomatis bila koneksi database putus
    connect_args=connect_args,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """Dependency FastAPI untuk membuka & menutup sesi database per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_db_connection() -> bool:
    """Cek apakah koneksi database sehat."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
