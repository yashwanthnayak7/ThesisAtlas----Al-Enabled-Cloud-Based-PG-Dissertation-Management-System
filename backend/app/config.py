"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Database — defaults to SQLite for zero-setup dev; set to PostgreSQL for production
    # PostgreSQL example: postgresql+asyncpg://postgres:postgres@localhost:5432/thesisatlas
    DATABASE_URL: str = "sqlite+aiosqlite:///./thesisatlas.db"
    
    # Redis — optional, gracefully degrades if unavailable
    REDIS_URL: str = "redis://localhost:6379/0"
    
    # JWT
    SECRET_KEY: str = "thesisatlas-dev-secret-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    
    # File uploads
    UPLOAD_DIR: str = "./uploads"
    MAX_FILE_SIZE: int = 25 * 1024 * 1024  # 25 MB

    # Storage backend: "local" or "s3"
    STORAGE_BACKEND: str = "local"

    # AWS S3 — only required when STORAGE_BACKEND=s3
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "us-east-1"
    S3_BUCKET_NAME: str = "thesisatlas-uploads"
    S3_PREFIX: str = "dissertations/"  # key prefix inside the bucket

    # CORS
    FRONTEND_URL: str = "http://localhost:5173"

    class Config:
        env_file = ".env"
        extra = "allow"


settings = Settings()
