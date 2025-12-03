import re
from typing import Optional
from urllib.parse import urlparse
import bleach


def sanitize_string(value: Optional[str], max_length: int = 10000) -> Optional[str]:
    if value is None:
        return None
    
    if not isinstance(value, str):
        value = str(value)
    
    value = value.replace("\x00", "")
    value = bleach.clean(value, tags=[], strip=True)
    value = " ".join(value.split())
    
    if len(value) > max_length:
        value = value[:max_length]
    
    return value.strip() if value else None


def sanitize_url(url: Optional[str]) -> Optional[str]:
    if not url:
        return None
    
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return None
        if not parsed.netloc:
            return None
        return parsed.geturl()
    except Exception:
        return None


def sanitize_search_query(query: str) -> str:
    if not query:
        return ""
    
    query = re.sub(r'[<>"\';\\]', '', query)
    query = query[:200]
    query = " ".join(query.split())
    
    return query


def sanitize_release_data(data: dict) -> dict:
    """Sanitize all fields in release data from scraper."""
    return {
        "external_id": sanitize_string(data.get("external_id"), max_length=100),
        "title": sanitize_string(data.get("title"), max_length=500),
        "original_title": sanitize_string(data.get("original_title"), max_length=500),
        "summary": sanitize_string(data.get("summary"), max_length=5000),
        "genres": sanitize_string(data.get("genres"), max_length=500),
        "poster_url": sanitize_url(data.get("poster_url")),
        "backdrop_url": sanitize_url(data.get("backdrop_url")),
        "trailer_url": sanitize_url(data.get("trailer_url")),
        "source_url": sanitize_url(data.get("source_url")),
        "platforms": sanitize_string(data.get("platforms"), max_length=500),
    }