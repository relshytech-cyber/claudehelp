# app/scrapers/sources/tmdb_movies.py
"""
Scraper for The Movie Database (TMDB) API.
Requires API key and explicit permission (free API with registration).
https://www.themoviedb.org/documentation/api/terms-of-use
"""
from typing import AsyncGenerator
from datetime import date, timedelta

from app.scrapers.base import BaseScraper, ScrapedRelease
from app.scrapers.registry import ScraperRegistry
from app.database.models import Category, ReleaseStatus
from app.config import get_settings


settings = get_settings()


@ScraperRegistry.register
class TMDBMovieScraper(BaseScraper):
    """Scraper for upcoming movies from TMDB."""
    
    SOURCE_NAME = "tmdb_movies"
    SOURCE_TYPE = "api"
    BASE_URL = "https://api.themoviedb.org"
    CATEGORY = Category.FILM
    RATE_LIMIT_SECONDS = 0.25  # TMDB allows ~40 requests/10 seconds
    
    IMAGE_BASE_URL = "https://image.tmdb.org/t/p"
    
    def __init__(self):
        super().__init__()
        if not settings.tmdb_api_key:
            raise ValueError("TMDB_API_KEY not configured")
    
    async def fetch_releases(self) -> AsyncGenerator[ScrapedRelease, None]:
        """Fetch upcoming movies from TMDB."""
        today = date.today()
        end_date = today + timedelta(days=365)  # Next year
        
        page = 1
        total_pages = 1
        
        while page <= total_pages and page <= 10:  # Limit to 10 pages
            url = (
                f"{self.BASE_URL}/3/movie/upcoming"
                f"?api_key={settings.tmdb_api_key}"
                f"&language=en-US"
                f"&page={page}"
                f"&region=US"
            )
            
            data = await self._make_request(url)
            
            if not data:
                break
            
            total_pages = min(data.get("total_pages", 1), 10)
            
            for movie in data.get("results", []):
                release = await self._parse_movie(movie)
                if release:
                    yield release
            
            page += 1
    
    async def _parse_movie(self, movie: dict) -> ScrapedRelease | None:
        """Parse movie data into ScrapedRelease."""
        try:
            external_id = str(movie.get("id"))
            title = movie.get("title")
            
            if not external_id or not title:
                return None
            
            # Parse release date
            release_date_str = movie.get("release_date", "")
            release_date, precision = self._parse_date(release_date_str)
            
            # Get additional details if needed
            genres = await self._get_genre_names(movie.get("genre_ids", []))
            
            # Build image URLs
            poster_path = movie.get("poster_path")
            backdrop_path = movie.get("backdrop_path")
            
            return ScrapedRelease(
                external_id=external_id,
                title=self._sanitize_release({"title": title})["title"],
                original_title=movie.get("original_title"),
                category=Category.FILM,
                release_date=release_date,
                release_date_precision=precision,
                summary=movie.get("overview"),
                genres=genres,
                poster_url=f"{self.IMAGE_BASE_URL}/w500{poster_path}" if poster_path else None,
                backdrop_url=f"{self.IMAGE_BASE_URL}/w1280{backdrop_path}" if backdrop_path else None,
                rating=movie.get("vote_average"),
                popularity=movie.get("popularity"),
                source_url=f"https://www.themoviedb.org/movie/{external_id}",
                status=ReleaseStatus.UPCOMING,
            )
        
        except Exception as e:
            return None
    
    async def _get_genre_names(self, genre_ids: list[int]) -> str:
        """Convert genre IDs to names."""
        # Cache genre list
        if not hasattr(self, "_genre_cache"):
            url = f"{self.BASE_URL}/3/genre/movie/list?api_key={settings.tmdb_api_key}"
            data = await self._make_request(url)
            if data:
                self._genre_cache = {g["id"]: g["name"] for g in data.get("genres", [])}
            else:
                self._genre_cache = {}
        
        names = [self._genre_cache.get(gid, "") for gid in genre_ids]
        return ",".join(filter(None, names))


@ScraperRegistry.register  
class TMDBSeriesScraper(BaseScraper):
    """Scraper for upcoming TV series from TMDB."""
    
    SOURCE_NAME = "tmdb_series"
    SOURCE_TYPE = "api"
    BASE_URL = "https://api.themoviedb.org"
    CATEGORY = Category.SERIES
    RATE_LIMIT_SECONDS = 0.25
    
    IMAGE_BASE_URL = "https://image.tmdb.org/t/p"
    
    def __init__(self):
        super().__init__()
        if not settings.tmdb_api_key:
            raise ValueError("TMDB_API_KEY not configured")
    
    async def fetch_releases(self) -> AsyncGenerator[ScrapedRelease, None]:
        """Fetch upcoming TV series from TMDB."""
        today = date.today()
        
        page = 1
        total_pages = 1
        
        while page <= total_pages and page <= 5:
            url = (
                f"{self.BASE_URL}/3/tv/on_the_air"
                f"?api_key={settings.tmdb_api_key}"
                f"&language=en-US"
                f"&page={page}"
            )
            
            data = await self._make_request(url)
            
            if not data:
                break
            
            total_pages = min(data.get("total_pages", 1), 5)
            
            for series in data.get("results", []):
                release = self._parse_series(series)
                if release:
                    yield release
            
            page += 1
    
    def _parse_series(self, series: dict) -> ScrapedRelease | None:
        """Parse series data into ScrapedRelease."""
        try:
            external_id = str(series.get("id"))
            title = series.get("name")
            
            if not external_id or not title:
                return None
            
            release_date_str = series.get("first_air_date", "")
            release_date, precision = self._parse_date(release_date_str)
            
            poster_path = series.get("poster_path")
            backdrop_path = series.get("backdrop_path")
            
            return ScrapedRelease(
                external_id=external_id,
                title=title,
                original_title=series.get("original_name"),
                category=Category.SERIES,
                release_date=release_date,
                release_date_precision=precision,
                summary=series.get("overview"),
                poster_url=f"{self.IMAGE_BASE_URL}/w500{poster_path}" if poster_path else None,
                backdrop_url=f"{self.IMAGE_BASE_URL}/w1280{backdrop_path}" if backdrop_path else None,
                rating=series.get("vote_average"),
                popularity=series.get("popularity"),
                source_url=f"https://www.themoviedb.org/tv/{external_id}",
                status=ReleaseStatus.UPCOMING,
            )
        
        except Exception:
            return None