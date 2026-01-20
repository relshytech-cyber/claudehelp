# app/database/models.py
"""
Database models for storing release information.
No personal user data is stored.
"""
from sqlalchemy import (
    Column, Integer, String, Text, Date, DateTime, 
    Boolean, Float, Enum as SQLEnum, Index, ForeignKey,
    UniqueConstraint
)
from sqlalchemy.orm import relationship, declarative_base
from sqlalchemy.sql import func
from datetime import datetime, date
import enum
from app.database.user_models import User, UserSession, Favorite


Base = declarative_base()


class Category(enum.Enum):
    """Release categories."""
    FILM = "film"
    SERIES = "series"
    GAME = "game"
    ANIME = "anime"
    BOOK = "book"


class ReleaseStatus(enum.Enum):
    """Release status tracking."""
    UPCOMING = "upcoming"
    RELEASED = "released"
    DELAYED = "delayed"
    CANCELLED = "cancelled"


class DataSource(Base):
    """
    Approved data sources registry.
    Only sources listed here can be scraped.
    """
    __tablename__ = "data_sources"
    
    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    base_url = Column(String(500), nullable=False)
    source_type = Column(String(50), nullable=False)  # api, rss, scrape
    is_active = Column(Boolean, default=True)
    requires_auth = Column(Boolean, default=False)
    rate_limit_seconds = Column(Float, default=1.0)
    last_fetch = Column(DateTime, nullable=True)
    last_error = Column(Text, nullable=True)
    fetch_count = Column(Integer, default=0)
    error_count = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
    
    # Relationship
    releases = relationship("Release", back_populates="source")
    
    __table_args__ = (
        Index("idx_source_active", "is_active"),
    )


class Release(Base):
    """
    Core release information model.
    Stores film, series, game, and other release data.
    """
    __tablename__ = "releases"
    
    id = Column(Integer, primary_key=True)
    
    # Core information
    external_id = Column(String(100), nullable=False)  # ID from source
    title = Column(String(500), nullable=False)
    original_title = Column(String(500), nullable=True)
    summary = Column(Text, nullable=True)
    
    # Categorization
    category = Column(SQLEnum(Category), nullable=False, index=True)
    genres = Column(String(500), nullable=True)  # Comma-separated
    
    # Release information
    release_date = Column(Date, nullable=True, index=True)
    release_date_precision = Column(String(20), default="day")  # day, month, year, quarter
    status = Column(SQLEnum(ReleaseStatus), default=ReleaseStatus.UPCOMING)
    
    # Media
    poster_url = Column(String(1000), nullable=True)
    backdrop_url = Column(String(1000), nullable=True)
    trailer_url = Column(String(1000), nullable=True)
    
    # Metadata
    rating = Column(Float, nullable=True)
    popularity = Column(Float, nullable=True)
    runtime_minutes = Column(Integer, nullable=True)
    
    # Platform-specific (for games)
    platforms = Column(String(500), nullable=True)  # Comma-separated
    
    # Source tracking
    source_id = Column(Integer, ForeignKey("data_sources.id"), nullable=False)
    source_url = Column(String(1000), nullable=True)
    
    # Timestamps
    first_seen = Column(DateTime, server_default=func.now())
    last_updated = Column(DateTime, server_default=func.now(), onupdate=func.now())
    
    # Relationship
    source = relationship("DataSource", back_populates="releases")
    
    __table_args__ = (
        UniqueConstraint("external_id", "source_id", name="uq_external_source"),
        Index("idx_release_date", "release_date"),
        Index("idx_category_date", "category", "release_date"),
        Index("idx_title_search", "title"),
        Index("idx_status", "status"),
    )
    
    def to_card_dict(self) -> dict:
        """Format release for frontend card display."""
        return {
            "id": self.id,
            "title": self.title,
            "originalTitle": self.original_title,
            "summary": self.summary[:200] + "..." if self.summary and len(self.summary) > 200 else self.summary,
            "category": self.category.value,
            "genres": self.genres.split(",") if self.genres else [],
            "releaseDate": self.release_date.isoformat() if self.release_date else None,
            "releaseDatePrecision": self.release_date_precision,
            "status": self.status.value,
            "posterUrl": self.poster_url,
            "backdropUrl": self.backdrop_url,
            "trailerUrl": self.trailer_url,
            "rating": self.rating,
            "popularity": self.popularity,
            "runtimeMinutes": self.runtime_minutes,
            "platforms": self.platforms.split(",") if self.platforms else [],
        }


class ScrapeLog(Base):
    """
    Logging table for scraping operations.
    Used for monitoring and debugging.
    """
    __tablename__ = "scrape_logs"
    
    id = Column(Integer, primary_key=True)
    source_id = Column(Integer, ForeignKey("data_sources.id"), nullable=False)
    started_at = Column(DateTime, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    status = Column(String(20), nullable=False)  # success, error, partial
    items_found = Column(Integer, default=0)
    items_added = Column(Integer, default=0)
    items_updated = Column(Integer, default=0)
    error_message = Column(Text, nullable=True)
    
    __table_args__ = (
        Index("idx_log_source_date", "source_id", "started_at"),
    )