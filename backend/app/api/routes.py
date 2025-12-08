import httpx
from fastapi import APIRouter, Depends, Query, HTTPException, Request, Response
from sqlalchemy import select, func, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
from datetime import date, timedelta

from app.database.connection import get_db
from app.database.models import Release, DataSource, Category
from app.api.schemas import (
    ReleaseCard, ReleaseListResponse, ReleaseSearchRequest,
    CategoryFilter, SortOption, HealthResponse, SourceInfo
)
from app.api.dependencies import rate_limit, verify_api_key, get_rate_limit_headers
from app.scrapers.registry import ScraperRegistry
from app.config import get_settings


settings = get_settings()
router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health_check(db: AsyncSession = Depends(get_db)):
    """Health check endpoint."""
    try:
        # Test database connection
        await db.execute(select(func.count()).select_from(Release))
        db_status = "healthy"
    except Exception:
        db_status = "unhealthy"
    
    sources = ScraperRegistry.list_sources()
    
    return HealthResponse(
        status="healthy" if db_status == "healthy" else "degraded",
        version=settings.app_version,
        database=db_status,
        sources=len(sources),
    )


@router.get(
    "/releases",
    response_model=ReleaseListResponse,
    dependencies=[Depends(rate_limit), Depends(verify_api_key)],
)
async def get_releases(
    request: Request,
    response: Response,
    category: CategoryFilter = Query(CategoryFilter.ALL),
    query: Optional[str] = Query(None, max_length=200),
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    sort: SortOption = Query(SortOption.RELEASE_DATE_ASC),
    page: int = Query(1, ge=1, le=1000),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
    db: AsyncSession = Depends(get_db),
):
    """
    Get list of upcoming releases with filtering and pagination.
    
    Returns releases formatted for card-based frontend layout.
    """
    # Build base query
    stmt = select(Release)
    count_stmt = select(func.count()).select_from(Release)
    
    conditions = []
    
    # Category filter
    if category != CategoryFilter.ALL:
        cat_enum = Category(category.value)
        conditions.append(Release.category == cat_enum)
    
    # Date range filter
    if start_date:
        conditions.append(Release.release_date >= start_date)
    if end_date:
        conditions.append(Release.release_date <= end_date)
    
    # Default to upcoming releases if no date filter
    if not start_date and not end_date:
        conditions.append(Release.release_date >= date.today())
    
    # Search query
    if query:
        from app.utils.sanitizer import sanitize_search_query
        clean_query = sanitize_search_query(query)
        if clean_query:
            search_pattern = f"%{clean_query}%"
            conditions.append(
                or_(
                    Release.title.ilike(search_pattern),
                    Release.original_title.ilike(search_pattern),
                    Release.summary.ilike(search_pattern),
                )
            )
    
    # Apply conditions
    if conditions:
        stmt = stmt.where(and_(*conditions))
        count_stmt = count_stmt.where(and_(*conditions))
    
    # Sorting
    if sort == SortOption.RELEASE_DATE_ASC:
        stmt = stmt.order_by(Release.release_date.asc().nullslast())
    elif sort == SortOption.RELEASE_DATE_DESC:
        stmt = stmt.order_by(Release.release_date.desc().nullsfirst())
    elif sort == SortOption.TITLE:
        stmt = stmt.order_by(Release.title.asc())
    elif sort == SortOption.POPULARITY:
        stmt = stmt.order_by(Release.popularity.desc().nullslast())
    
    # Get total count
    total_result = await db.execute(count_stmt)
    total = total_result.scalar() or 0
    
    # Pagination
    offset = (page - 1) * page_size
    stmt = stmt.offset(offset).limit(page_size)
    
    # Execute query
    result = await db.execute(stmt)
    releases = result.scalars().all()
    
    # Format for frontend
    cards = [ReleaseCard(**r.to_card_dict()) for r in releases]
    
    total_pages = (total + page_size - 1) // page_size
    
    # Add rate limit headers to response
    for key, value in get_rate_limit_headers(request).items():
        response.headers[key] = value
    
    return ReleaseListResponse(
        releases=cards,
        total=total,
        page=page,
        pageSize=page_size,
        totalPages=total_pages,
        hasNextPage=page < total_pages,
        hasPreviousPage=page > 1,
    )


@router.get(
    "/releases/{release_id}",
    response_model=ReleaseCard,
    dependencies=[Depends(rate_limit), Depends(verify_api_key)],
)
async def get_release(
    release_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Get a single release by ID."""
    result = await db.execute(
        select(Release).where(Release.id == release_id)
    )
    release = result.scalar_one_or_none()
    
    if not release:
        raise HTTPException(status_code=404, detail="Release not found")
    
    return ReleaseCard(**release.to_card_dict())


@router.get(
    "/releases/category/{category}",
    response_model=ReleaseListResponse,
    dependencies=[Depends(rate_limit), Depends(verify_api_key)],
)
async def get_releases_by_category(
    request: Request,
    response: Response,
    category: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
    db: AsyncSession = Depends(get_db),
):
    """Get releases for a specific category."""
    try:
        cat_enum = Category(category.lower())
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid category: {category}")
    
    # Reuse main releases endpoint logic
    return await get_releases(
        request=request,
        response=response,
        category=CategoryFilter(category.lower()),
        query=None,
        start_date=None,
        end_date=None,
        sort=SortOption.RELEASE_DATE_ASC,
        page=page,
        page_size=page_size,
        db=db,
    )


@router.get(
    "/releases/upcoming/week",
    response_model=ReleaseListResponse,
    dependencies=[Depends(rate_limit), Depends(verify_api_key)],
)
async def get_releases_this_week(
    request: Request,
    response: Response,
    category: CategoryFilter = Query(CategoryFilter.ALL),
    db: AsyncSession = Depends(get_db),
):
    """Get releases coming out this week."""
    today = date.today()
    week_end = today + timedelta(days=7)
    
    return await get_releases(
        request=request,
        response=response,
        category=category,
        query=None,
        start_date=today,
        end_date=week_end,
        sort=SortOption.RELEASE_DATE_ASC,
        page=1,
        page_size=50,
        db=db,
    )


@router.get("/sources", response_model=list[SourceInfo])
async def get_sources(db: AsyncSession = Depends(get_db)):
    """Get list of configured data sources."""
    result = await db.execute(select(DataSource).where(DataSource.is_active == True))
    sources = result.scalars().all()
    
    return [
        SourceInfo(
            name=s.name,
            sourceType=s.source_type,
            category="mixed",  # Could be enhanced
            lastFetch=s.last_fetch.isoformat() if s.last_fetch else None,
            isActive=s.is_active,
        )
        for s in sources
    ]
    
@router.get("/games")
async def get_external_games(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=40),
    query: Optional[str] = None  # Add support for search
):
    """
    Fetches UPCOMING games from RAWG.
    """
    api_key = settings.rawg_api_key
    if not api_key:
        raise HTTPException(status_code=500, detail="RAWG API Key missing")

    url = "https://api.rawg.io/api/games"
    
    # 1. CALCULATE DATES (Today -> 1 Year from now)
    today = date.today()
    next_year = today + timedelta(days=365)
    date_range = f"{today},{next_year}"

    # 2. BUILD PARAMETERS
    params = {
        "key": api_key,
        "page": page,
        "page_size": page_size,
    }

    if query:
        # If searching, we search everything, but sort by newest first
        params["search"] = query
        params["ordering"] = "-released" 
    else:
        # If NOT searching, show UPCOMING releases
        params["dates"] = date_range      # Filter: Future dates only
        params["ordering"] = "released"   # Sort: Soonest first

    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(url, params=params, timeout=10.0)
            response.raise_for_status()
            data = response.json()
            
            formatted_games = []
            
            for game in data.get("results", []):
                # Handle missing image
                image = game.get("background_image")
                
                formatted_games.append({
                    "id": game.get("id"),
                    "title": game.get("name"),
                    "original_title": game.get("name"),
                    # RAWG list endpoint doesn't give summary, use fallback
                    "summary": "Click for details", 
                    "release_date": game.get("released"),
                    "category": "game",
                    "poster_url": image,
                    "popularity": game.get("rating", 0) * 20,
                    "is_tracked": False
                })
            
            return {
                "releases": formatted_games,
                "total": data.get("count", 0),
                "page": page,
                "pageSize": page_size
            }
            
        except httpx.HTTPStatusError as e:
            print(f"RAWG Error: {e}")
            raise HTTPException(status_code=e.response.status_code, detail="External API Error")
        except Exception as e:
            print(f"Connection Error: {e}")
            raise HTTPException(status_code=500, detail="Could not connect to Game API")