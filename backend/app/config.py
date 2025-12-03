from pydantic_settings import BaseSettings
from typing import Optional
from functools import lru_cache


class Settings(BaseSettings):
    # App
    app_name: str = "Release Tracker API"
    app_version: str = "1.0.0"
    debug: bool = False
    environment: str = "development"
    
    # Database
    database_url: str = "sqlite+aiosqlite:///./releases.db"
    
    # Rate Limiting
    rate_limit_requests: int = 100
    rate_limit_window: int = 60
    scraper_rate_limit: float = 1.0
    
    # Scraping
    scrape_interval_hours: int = 6
    request_timeout: int = 30
    max_retries: int = 3
    user_agent: str = "ReleaseTracker/1.0"
    
    # External APIs
    tmdb_api_key: Optional[str] = None
    igdb_client_id: Optional[str] = None
    igdb_client_secret: Optional[str] = None
    
    # CORS
    allowed_origins: str = "http://localhost:3000"
    
    class Config:
        env_file = ".env"
    
    @property
    def approved_sources(self) -> list[str]:
        return [
            "api.themoviedb.org",
            "api.igdb.com",
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()