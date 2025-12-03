# app/scrapers/registry.py
"""
Scraper registration and management system.
Allows modular addition of new sources.
"""
from typing import Type, Dict, Optional
import logging

from app.scrapers.base import BaseScraper
from app.utils.validators import SourceValidator


logger = logging.getLogger(__name__)


class ScraperRegistry:
    """
    Central registry for all scrapers.
    Ensures only approved scrapers can be registered.
    """
    
    _scrapers: Dict[str, Type[BaseScraper]] = {}
    _instances: Dict[str, BaseScraper] = {}
    
    @classmethod
    def register(cls, scraper_class: Type[BaseScraper]) -> Type[BaseScraper]:
        """
        Decorator to register a scraper class.
        
        Usage:
            @ScraperRegistry.register
            class MyNewScraper(BaseScraper):
                ...
        """
        # Validate source is approved
        if not SourceValidator.is_approved_source(scraper_class.BASE_URL):
            logger.error(
                f"Cannot register scraper {scraper_class.SOURCE_NAME}: "
                f"Source {scraper_class.BASE_URL} not approved"
            )
            return scraper_class
        
        cls._scrapers[scraper_class.SOURCE_NAME] = scraper_class
        logger.info(f"Registered scraper: {scraper_class.SOURCE_NAME}")
        return scraper_class
    
    @classmethod
    def get_scraper(cls, name: str) -> Optional[BaseScraper]:
        """Get scraper instance by name."""
        if name not in cls._scrapers:
            return None
        
        if name not in cls._instances:
            cls._instances[name] = cls._scrapers[name]()
        
        return cls._instances[name]
    
    @classmethod
    def get_all_scrapers(cls) -> list[BaseScraper]:
        """Get all registered scraper instances."""
        return [cls.get_scraper(name) for name in cls._scrapers]
    
    @classmethod
    def list_sources(cls) -> list[dict]:
        """List all registered sources with metadata."""
        return [
            {
                "name": name,
                "source_type": scraper.SOURCE_TYPE,
                "base_url": scraper.BASE_URL,
                "category": scraper.CATEGORY.value,
            }
            for name, scraper in cls._scrapers.items()
        ]
    
    @classmethod
    async def close_all(cls):
        """Close all scraper sessions."""
        for scraper in cls._instances.values():
            await scraper.close()
        cls._instances.clear()