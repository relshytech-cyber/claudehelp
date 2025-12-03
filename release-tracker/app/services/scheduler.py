# app/services/scheduler.py
"""
Background task scheduler for periodic scraping.
"""
import asyncio
from datetime import datetime
from typing import Optional
import logging
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.scrapers.registry import ScraperRegistry
from app.database.connection import get_session
from app.database.models import Release, DataSource, ScrapeLog, ReleaseStatus
from app.config import get_settings
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.dialects.postgresql import insert as pg_insert


settings = get_settings()
logger = logging.getLogger(__name__)


class ScrapingScheduler:
    """Manages periodic scraping tasks."""
    
    def __init__(self):
        self.scheduler = AsyncIOScheduler()
        self._is_running = False
    
    async def start(self):
        """Start the scheduler."""
        if self._is_running:
            return
        
        # Add scraping job
        self.scheduler.add_job(
            self.run_all_scrapers,
            trigger=IntervalTrigger(hours=settings.scrape_interval_hours),
            id="scrape_all",
            name="Scrape all sources",
            replace_existing=True,
        )
        
        # Add cleanup job (daily)
        self.scheduler.add_job(
            self.cleanup_old_releases,
            trigger=IntervalTrigger(days=1),
            id="cleanup",
            name="Cleanup old releases",
            replace_existing=True,
        )
        
        self.scheduler.start()
        self._is_running = True
        logger.info("Scheduler started")
        
        # Run initial scrape
        asyncio.create_task(self.run_all_scrapers())
    
    async def stop(self):
        """Stop the scheduler."""
        if self._is_running:
            self.scheduler.shutdown()
            await ScraperRegistry.close_all()
            self._is_running = False
            logger.info("Scheduler stopped")
    
    async def run_all_scrapers(self):
        """Run all registered scrapers."""
        logger.info("Starting scheduled scrape of all sources")
        
        for scraper in ScraperRegistry.get_all_scrapers():
            try:
                await self._run_scraper(scraper)
            except Exception as e:
                logger.error(f"Error running scraper {scraper.SOURCE_NAME}: {e}")
        
        logger.info("Completed scheduled scrape")
    
    async def _run_scraper(self, scraper):
        """Run a single scraper and store results."""
        started_at = datetime.utcnow()
        items_found = 0
        items_added = 0
        items_updated = 0
        error_message = None
        status = "success"
        
        try:
            async with get_session() as session:
                # Get or create source record
                source = await self._get_or_create_source(session, scraper)
                
                async for release_data in scraper.fetch_releases():
                    items_found += 1
                    
                    try:
                        added, updated = await self._upsert_release(
                            session, source.id, release_data
                        )
                        if added:
                            items_added += 1
                        if updated:
                            items_updated += 1
                    
                    except Exception as e:
                        logger.warning(f"Error storing release: {e}")
                
                # Update source stats
                source.last_fetch = datetime.utcnow()
                source.fetch_count += 1
                
        except Exception as e:
            status = "error"
            error_message = str(e)
            logger.error(f"Scraper {scraper.SOURCE_NAME} failed: {e}")
        
        finally:
            # Log the scrape
            async with get_session() as session:
                source_result = await session.execute(
                    select(DataSource).where(DataSource.name == scraper.SOURCE_NAME)
                )
                source = source_result.scalar_one_or_none()
                
                if source:
                    log = ScrapeLog(
                        source_id=source.id,
                        started_at=started_at,
                        completed_at=datetime.utcnow(),
                        status=status,
                        items_found=items_found,
                        items_added=items_added,
                        items_updated=items_updated,
                        error_message=error_message,
                    )
                    session.add(log)
        
        logger.info(
            f"Scraper {scraper.SOURCE_NAME}: found={items_found}, "
            f"added={items_added}, updated={items_updated}"
        )
    
    async def _get_or_create_source(self, session, scraper) -> DataSource:
        """Get or create data source record."""
        result = await session.execute(
            select(DataSource).where(DataSource.name == scraper.SOURCE_NAME)
        )
        source = result.scalar_one_or_none()
        
        if not source:
            source = DataSource(
                name=scraper.SOURCE_NAME,
                base_url=scraper.BASE_URL,
                source_type=scraper.SOURCE_TYPE,
                rate_limit_seconds=scraper.RATE_LIMIT_SECONDS,
            )
            session.add(source)
            await session.flush()
        
        return source
    
    async def _upsert_release(self, session, source_id: int, release) -> tuple[bool, bool]:
        """Insert or update a release. Returns (added, updated) flags."""
        # Check if exists
        result = await session.execute(
            select(Release).where(
                Release.external_id == release.external_id,
                Release.source_id == source_id
            )
        )
        existing = result.scalar_one_or_none()
        
        if existing:
            # Update if data changed
            updated = False
            if existing.title != release.title:
                existing.title = release.title
                updated = True
            if existing.release_date != release.release_date:
                existing.release_date = release.release_date
                updated = True
            if existing.summary != release.summary:
                existing.summary = release.summary
                updated = True
            # Add more fields as needed
            return False, updated
        
        else:
            # Insert new release
            new_release = Release(
                external_id=release.external_id,
                title=release.title,
                original_title=release.original_title,
                summary=release.summary,
                category=release.category,
                genres=release.genres,
                release_date=release.release_date,
                release_date_precision=release.release_date_precision,
                status=release.status,
                poster_url=release.poster_url,
                backdrop_url=release.backdrop_url,
                trailer_url=release.trailer_url,
                rating=release.rating,
                popularity=release.popularity,
                runtime_minutes=release.runtime_minutes,
                platforms=release.platforms,
                source_id=source_id,
                source_url=release.source_url,
            )
            session.add(new_release)
            return True, False
    
    async def cleanup_old_releases(self):
        """Update status of past releases and cleanup very old data."""
        from datetime import date, timedelta
        
        async with get_session() as session:
            # Mark past releases as released
            today = date.today()
            await session.execute(
                Release.__table__.update()
                .where(Release.release_date < today)
                .where(Release.status == ReleaseStatus.UPCOMING)
                .values(status=ReleaseStatus.RELEASED)
            )
            
            logger.info("Completed release status cleanup")


# Global scheduler instance
scheduler = ScrapingScheduler()