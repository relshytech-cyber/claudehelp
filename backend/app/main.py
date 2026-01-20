# backend/app/main.py
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging

from app.config import get_settings
from app.database.connection import init_database, close_database
from app.api.routes import router as api_router
from app.api.auth_routes import router as auth_router # Make sure this file exists!
from app.services.scheduler import scheduler

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

settings = get_settings()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_database()
    
    # Import scrapers
    try:
        from app.scrapers.sources import tmdb_movies, igdb_games
    except ImportError:
        logger.warning("Scrapers could not be imported.")
    
    await scheduler.start()
    yield
    # Shutdown
    await scheduler.stop()
    await close_database()

app = FastAPI(title=settings.app_name, lifespan=lifespan)

# CORS - Allow Frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- CRITICAL PART: REGISTER ROUTES ---

# 1. Main API routes (releases, etc.) go to /api/v1
app.include_router(api_router, prefix="/api/v1", tags=["releases"])

# 2. Auth routes (login, register) go to /api/auth
# THIS IS WHAT WAS MISSING OR WRONG
app.include_router(auth_router, prefix="/api/auth", tags=["auth"])

@app.get("/")
async def root():
    return {"message": "API is running"}