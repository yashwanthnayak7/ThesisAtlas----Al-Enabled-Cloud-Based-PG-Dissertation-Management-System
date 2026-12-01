"""ThesisAtlas — FastAPI application entry point."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import init_db
from .redis_client import close_redis, init_redis
from .routes.analytics_routes import router as analytics_router
from .routes.auth_routes import router as auth_router
from .routes.chapter_routes import router as chapter_router
from .routes.dissertation_routes import router as dissertation_router
from .routes.notification_routes import router as notification_router
from .routes.comment_routes import router as comment_router
from .routes.audit_routes import router as audit_router
from .routes.compliance_routes import router as compliance_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup/shutdown lifecycle: init DB tables, connect Redis."""
    # Startup
    await init_db()
    await init_redis()
    
    # Ensure upload directory exists
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    
    print("[OK] ThesisAtlas API ready")
    yield
    
    # Shutdown
    await close_redis()


app = FastAPI(
    title="ThesisAtlas API",
    description="Dissertation Workflow Platform – REST API",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth_router, prefix="/api")
app.include_router(dissertation_router, prefix="/api")
app.include_router(chapter_router, prefix="/api")
app.include_router(analytics_router, prefix="/api")
app.include_router(notification_router, prefix="/api")
app.include_router(comment_router, prefix="/api")
app.include_router(audit_router, prefix="/api")
app.include_router(compliance_router, prefix="/api")


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "ThesisAtlas API"}


@app.get("/api/storage/info")
async def storage_info():
    """Return info about the active storage backend (local or S3)."""
    from .storage import get_storage_info
    return get_storage_info()
