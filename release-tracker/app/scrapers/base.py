# app/scrapers/base.py
"""
Abstract base class for all data source scrapers.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import date, datetime
from typing import Optional, AsyncGenerator
import aiohttp
import asyncio
import logging

from app.config import get_settings
from app.database.models import Category, ReleaseStatus
from app.services.rate_limiter import scraper_rate_limiter
from app.utils.sanitizer import sanitize_release_data
from app.utils.validators import SourceValidator, DateValidator


settings = get_settings()
logger = logging.getLogger(__name__)


@dataclass
class ScrapedRelease:
    """Standardized release data from any source."""
    external_id: str
    title: str
    category: Category
    release_date: Optional[date] = None
    release_date_precision: str = "day"
    original_title: Optional[str] = None
    summary: Optional[str] = None
    genres: Optional[str] = None
    poster_url: Optional[str] = None
    backdrop_url: Optional[str] = None
    trailer_url: Optional[str] = None
    rating: Optional[float] = None
    popularity: Optional[float] = None
    runtime_minutes: Optional[int] = None
    platforms: Optional[str] = None
    source_url: Optional[str] = None
    status: ReleaseStatus = ReleaseStatus.UPCOMING


class BaseScraper(ABC):
    """
    Abstract base class for scrapers.
    
    All scrapers must:
    1. Only access approved sources
    2. Respect rate limits
    3. Handle errors gracefully
    4. Return sanitized data
    """
    
    # Must be set by subclasses
    SOURCE_NAME: str = ""
    SOURCE_TYPE: str = ""  # api, rss, scrape
    BASE_URL: str = ""
    CATEGORY: Category = Category.FILM
    RATE_LIMIT_SECONDS: float = 1.0
    
    def __init__(self):
        self._session: Optional[aiohttp.ClientSession] = None
        self._validate_source()
    
    def _validate_source(self):
        """Validate that this scraper's source is approved."""
        if not SourceValidator.is_approved_source(self.BASE_URL):
            raise ValueError(
                f"Source {self.BASE_URL} is not in approved sources list. "
                "Add explicit permission before scraping."
            )
    
    async def _get_session(self) -> aiohttp.ClientSession:
        """Get or create HTTP session."""
        if self._session is None or self._session.closed:
            timeout = aiohttp.ClientTimeout(total=settings.request_timeout)
            self._session = aiohttp.ClientSession(
                timeout=timeout,
                headers={
                    "User-Agent": settings.user_agent,
                    "Accept": "application/json",
                }
            )
        return self._session
    
    async def close(self):
        """Close HTTP session."""
        if self._session and not self._session.closed:
            await self._session.close()
    
    async def _make_request(
        self,
        url: str,
        method: str = "GET",
        **kwargs
    ) -> Optional[dict]:
        """
        Make rate-limited HTTP request with error handling.
        """
        # Validate URL is from approved source
        if not SourceValidator.is_approved_source(url):
            logger.error(f"Attempted to access non-approved URL: {url}")
            return None
        
        # Wait for rate limit
        await scraper_rate_limiter.wait_if_needed(
            self.SOURCE_NAME,
            self.RATE_LIMIT_SECONDS
        )
        
        session = await self._get_session()
        
        for attempt in range(settings.max_retries):
            try:
                async with session.request(method, url, **kwargs) as response:
                    if response.status == 200:
                        return await response.json()
                    elif response.status == 429:
                        # Rate limited - wait and retry
                        retry_after = int(response.headers.get("Retry-After", 60))
                        logger.warning(
                            f"Rate limited by {self.SOURCE_NAME}, "
                            f"waiting {retry_after}s"
                        )
                        await asyncio.sleep(retry_after)
                    elif response.status >= 500:
                        # Server error - retry with backoff
                        wait_time = 2 ** attempt
                        logger.warning(
                            f"Server error from {self.SOURCE_NAME}, "
                            f"retrying in {wait_time}s"
                        )
                        await asyncio.sleep(wait_time)
                    else:
                        logger.error(
                            f"Request failed: {response.status} - {url}"
                        )
                        return None
            
            except asyncio.TimeoutError:
                logger.warning(f"Request timeout: {url}")
                if attempt < settings.max_retries - 1:
                    await asyncio.sleep(2 ** attempt)
            
            except aiohttp.ClientError as e:
                logger.error(f"Client error: {e}")
                return None
        
        return None
    
    @abstractmethod
    async def fetch_releases(self) -> AsyncGenerator[ScrapedRelease, None]:
        """
        Fetch releases from the source.
        Must be implemented by subclasses.
        Yields ScrapedRelease objects.
        """
        pass
    
    def _sanitize_release(self, data: dict) -> dict:
        """Sanitize release data before creating ScrapedRelease."""
        return sanitize_release_data(data)
    
    def _parse_date(self, date_str: str) -> tuple[Optional[date], str]:
        """Parse date string using common validator."""
        return DateValidator.parse_date(date_str)