# app/api/schemas.py
"""
Pydantic schemas for API request/response validation.
"""
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import date
from enum import Enum

from app.utils.sanitizer import sanitize_search_query


class CategoryFilter(str, Enum):
    """Available category filters."""
    ALL = "all"
    FILM = "film"
    SERIES = "series"
    GAME = "game"
    ANIME = "anime"


class SortOption(str, Enum):
    """Available sort options."""
    RELEASE_DATE_ASC = "release_date_asc"
    RELEASE_DATE_DESC = "release_date_desc"
    TITLE = "title"
    POPULARITY = "popularity"


class ReleaseCard(BaseModel):
    """Release data formatted for frontend card display."""
    id: int
    title: str
    originalTitle: Optional[str] = None
    summary: Optional[str] = None
    category: str
    genres: List[str] = []
    releaseDate: Optional[str] = None
    releaseDatePrecision: str = "day"
    status: str
    posterUrl: Optional[str] = None
    backdropUrl: Optional[str] = None
    trailerUrl: Optional[str] = None
    rating: Optional[float] = None
    popularity: Optional[float] = None
    runtimeMinutes: Optional[int] = None
    platforms: List[str] = []

    class Config:
        from_attributes = True


class ReleaseListResponse(BaseModel):
    """Response for release list endpoint."""
    releases: List[ReleaseCard]
    total: int
    page: int
    pageSize: int
    totalPages: int
    hasNextPage: bool
    hasPreviousPage: bool


class ReleaseSearchRequest(BaseModel):
    """Request parameters for searching releases."""
    query: Optional[str] = Field(None, max_length=200)
    category: CategoryFilter = CategoryFilter.ALL
    startDate: Optional[date] = None
    endDate: Optional[date] = None
    sort: SortOption = SortOption.RELEASE_DATE_ASC
    page: int = Field(1, ge=1, le=1000)
    pageSize: int = Field(20, ge=1, le=100)
    
    @field_validator("query")
    @classmethod
    def sanitize_query(cls, v: Optional[str]) -> Optional[str]:
        if v:
            return sanitize_search_query(v)
        return v


class HealthResponse(BaseModel):
    """Health check response."""
    status: str
    version: str
    database: str
    sources: int


class SourceInfo(BaseModel):
    """Information about a data source."""
    name: str
    sourceType: str
    category: str
    lastFetch: Optional[str] = None
    isActive: bool