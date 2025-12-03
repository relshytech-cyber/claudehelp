from typing import AsyncGenerator
from datetime import datetime
import time
import logging

from app.scrapers.base import BaseScraper, ScrapedRelease
from app.scrapers.registry import ScraperRegistry
from app.database.models import Category, ReleaseStatus
from app.config import get_settings


settings = get_settings()
logger = logging.getLogger(__name__)


# Only register if credentials exist
if settings.igdb_client_id and settings.igdb_client_secret:
    
    @ScraperRegistry.register
    class IGDBGameScraper(BaseScraper):
        """Scraper for upcoming games from IGDB."""
        
        SOURCE_NAME = "igdb_games"
        SOURCE_TYPE = "api"
        BASE_URL = "https://api.igdb.com"
        CATEGORY = Category.GAME
        RATE_LIMIT_SECONDS = 0.25
        
        def __init__(self):
            super().__init__()
            self._access_token = None
            self._token_expires = 0
        
        async def _ensure_auth(self):
            """Get or refresh OAuth token."""
            if self._access_token and time.time() < self._token_expires:
                return
            
            auth_url = "https://id.twitch.tv/oauth2/token"
            params = {
                "client_id": settings.igdb_client_id,
                "client_secret": settings.igdb_client_secret,
                "grant_type": "client_credentials",
            }
            
            session = await self._get_session()
            async with session.post(auth_url, params=params) as response:
                if response.status == 200:
                    data = await response.json()
                    self._access_token = data["access_token"]
                    self._token_expires = time.time() + data["expires_in"] - 60
        
        async def fetch_releases(self) -> AsyncGenerator[ScrapedRelease, None]:
            """Fetch upcoming games from IGDB."""
            await self._ensure_auth()
            
            if not self._access_token:
                logger.warning("Could not authenticate with IGDB")
                return
            
            now = int(time.time())
            one_year_later = now + (365 * 24 * 60 * 60)
            
            query = f"""
                fields name, summary, first_release_date, 
                       cover.url, platforms.name, genres.name,
                       total_rating, hypes, slug;
                where first_release_date > {now} 
                      & first_release_date < {one_year_later};
                sort first_release_date asc;
                limit 100;
            """
            
            session = await self._get_session()
            headers = {
                "Client-ID": settings.igdb_client_id,
                "Authorization": f"Bearer {self._access_token}",
            }
            
            try:
                async with session.post(
                    f"{self.BASE_URL}/v4/games",
                    headers=headers,
                    data=query
                ) as response:
                    if response.status != 200:
                        return
                    
                    games = await response.json()
                    
                    for game in games:
                        release = self._parse_game(game)
                        if release:
                            yield release
            except Exception as e:
                logger.error(f"IGDB fetch error: {e}")
        
        def _parse_game(self, game: dict) -> ScrapedRelease | None:
            """Parse game data into ScrapedRelease."""
            try:
                external_id = str(game.get("id"))
                title = game.get("name")
                
                if not external_id or not title:
                    return None
                
                release_timestamp = game.get("first_release_date")
                release_date = None
                if release_timestamp:
                    release_date = datetime.fromtimestamp(release_timestamp).date()
                
                cover_url = None
                if game.get("cover") and game["cover"].get("url"):
                    cover_url = "https:" + game["cover"]["url"].replace("t_thumb", "t_cover_big")
                
                platforms = None
                if game.get("platforms"):
                    platforms = ",".join([p["name"] for p in game["platforms"]])
                
                genres = None
                if game.get("genres"):
                    genres = ",".join([g["name"] for g in game["genres"]])
                
                return ScrapedRelease(
                    external_id=external_id,
                    title=title,
                    category=Category.GAME,
                    release_date=release_date,
                    release_date_precision="day",
                    summary=game.get("summary"),
                    genres=genres,
                    poster_url=cover_url,
                    rating=game.get("total_rating"),
                    popularity=float(game.get("hypes", 0)),
                    platforms=platforms,
                    source_url=f"https://www.igdb.com/games/{game.get('slug', external_id)}",
                    status=ReleaseStatus.UPCOMING,
                )
            except Exception:
                return None

else:
    logger.info("IGDB scraper disabled - no credentials configured")