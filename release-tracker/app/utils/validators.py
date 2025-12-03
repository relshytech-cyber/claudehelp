from urllib.parse import urlparse
from typing import Optional
from datetime import date, datetime
import re

from app.config import get_settings


settings = get_settings()


class SourceValidator:
    """Validates that sources are approved for scraping."""
    
    @staticmethod
    def is_approved_source(url: str) -> bool:
        """Check if URL belongs to an approved source."""
        try:
            parsed = urlparse(url)
            domain = parsed.netloc.lower()
            
            if domain.startswith("www."):
                domain = domain[4:]
            
            return domain in settings.approved_sources
        except Exception:
            return False


class DateValidator:
    """Validates and parses release dates."""
    
    DATE_PATTERNS = [
        (r"^\d{4}-\d{2}-\d{2}$", "%Y-%m-%d", "day"),
        (r"^\d{4}-\d{2}$", "%Y-%m", "month"),
        (r"^\d{4}$", "%Y", "year"),
    ]
    
    @classmethod
    def parse_date(cls, date_str: str) -> tuple[Optional[date], str]:
        """Parse date string and return (date, precision) tuple."""
        if not date_str:
            return None, "unknown"
        
        date_str = date_str.strip()
        
        for pattern, fmt, precision in cls.DATE_PATTERNS:
            if re.match(pattern, date_str):
                try:
                    parsed = datetime.strptime(date_str, fmt)
                    return parsed.date(), precision
                except ValueError:
                    continue
        
        return None, "unknown"


# Helper functions for simpler imports
def is_approved_source(url: str) -> bool:
    return SourceValidator.is_approved_source(url)


def parse_date(date_str: str) -> tuple[Optional[date], str]:
    return DateValidator.parse_date(date_str)