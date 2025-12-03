# app/services/rate_limiter.py
"""
Rate limiting for both API requests and scraping operations.
"""
import asyncio
import time
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Optional
from datetime import datetime, timedelta
import hashlib

from app.config import get_settings


settings = get_settings()


@dataclass
class RateLimitState:
    """State for a single rate limit bucket."""
    requests: list = field(default_factory=list)
    last_request: float = 0


class APIRateLimiter:
    """
    Rate limiter for incoming API requests.
    Uses sliding window algorithm.
    """
    
    def __init__(
        self,
        max_requests: int = settings.rate_limit_requests,
        window_seconds: int = settings.rate_limit_window
    ):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, RateLimitState] = defaultdict(RateLimitState)
        self._lock = asyncio.Lock()
    
    def _get_key(self, identifier: str) -> str:
        """Hash identifier for privacy."""
        return hashlib.sha256(identifier.encode()).hexdigest()[:16]
    
    async def is_allowed(self, identifier: str) -> tuple[bool, dict]:
        """
        Check if request is allowed.
        Returns (allowed, headers) tuple.
        """
        async with self._lock:
            key = self._get_key(identifier)
            state = self._buckets[key]
            now = time.time()
            window_start = now - self.window_seconds
            
            # Remove old requests outside window
            state.requests = [t for t in state.requests if t > window_start]
            
            # Calculate remaining
            remaining = self.max_requests - len(state.requests)
            reset_time = int(window_start + self.window_seconds)
            
            headers = {
                "X-RateLimit-Limit": str(self.max_requests),
                "X-RateLimit-Remaining": str(max(0, remaining)),
                "X-RateLimit-Reset": str(reset_time),
            }
            
            if remaining <= 0:
                headers["Retry-After"] = str(int(state.requests[0] + self.window_seconds - now))
                return False, headers
            
            # Record this request
            state.requests.append(now)
            state.last_request = now
            
            return True, headers
    
    async def cleanup(self):
        """Remove stale buckets."""
        async with self._lock:
            now = time.time()
            stale_threshold = now - (self.window_seconds * 2)
            
            stale_keys = [
                key for key, state in self._buckets.items()
                if state.last_request < stale_threshold
            ]
            
            for key in stale_keys:
                del self._buckets[key]


class ScraperRateLimiter:
    """
    Rate limiter for outgoing scrape requests.
    Respects per-source rate limits.
    """
    
    def __init__(self):
        self._last_request: dict[str, float] = {}
        self._lock = asyncio.Lock()
    
    async def wait_if_needed(self, source_name: str, rate_limit_seconds: float):
        """
        Wait if necessary to respect rate limit.
        Call before making each request.
        """
        async with self._lock:
            now = time.time()
            last = self._last_request.get(source_name, 0)
            
            elapsed = now - last
            if elapsed < rate_limit_seconds:
                wait_time = rate_limit_seconds - elapsed
                await asyncio.sleep(wait_time)
            
            self._last_request[source_name] = time.time()
    
    def record_request(self, source_name: str):
        """Record that a request was made (non-async version)."""
        self._last_request[source_name] = time.time()


# Global instances
api_rate_limiter = APIRateLimiter()
scraper_rate_limiter = ScraperRateLimiter()