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
    
    # API Security
    api_key: Optional[str] = None
    
    # Rate Limiting
    rate_limit_requests: int = 100
    rate_limit_window: int = 60
    scraper_rate_limit: float = 1.0
    
    # Scraping
    scrape_interval_hours: int = 6
    request_timeout: int = 30
    max_retries: int = 3
    user_agent: str = "ReleaseTracker/1.0"
    
    # ============ EXTERNAL APIs ============
    # Movies/TV
    tmdb_api_key: Optional[str] = None
    
    # Games
    igdb_client_id: Optional[str] = None
    igdb_client_secret: Optional[str] = None
    rawg_api_key: Optional[str] = None
    
    # ↓↓↓ ADD YOUR NEW APIs HERE ↓↓↓
    # Example: if you want to add Steam
    # steam_api_key: Optional[str] = None
    
    # Example: if you want to add GiantBomb
    # giantbomb_api_key: Optional[str] = None
    
    # CORS
    allowed_origins: list = ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3000", "http://localhost:5173"]
    
    class Config:
        env_file = ".env"
    
    @property
    def approved_sources(self) -> list[str]:
        """List of approved API domains."""
        sources = []
        
        if self.tmdb_api_key:
            sources.append("api.themoviedb.org")
        
        if self.igdb_client_id:
            sources.append("api.igdb.com")
        
        if self.rawg_api_key:
            sources.append("api.rawg.io")
        
        # ↓↓↓ ADD YOUR NEW SOURCES HERE ↓↓↓
        # if self.steam_api_key:
        #     sources.append("api.steampowered.com")
        
        return sources
    
    @property
    def configured_apis(self) -> dict[str, bool]:
        """Quick check of which APIs are configured."""
        return {
            "tmdb": self.tmdb_api_key is not None,
            "igdb": self.igdb_client_id is not None and self.igdb_client_secret is not None,
            "rawg": self.rawg_api_key is not None,
            # Add more here
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()