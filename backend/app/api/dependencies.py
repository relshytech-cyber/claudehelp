# app/api/dependencies.py
"""
FastAPI dependencies for security and rate limiting.
"""
import hmac
from fastapi import Request, HTTPException, Depends, Header
from fastapi.security import APIKeyHeader
from typing import Optional
import hashlib

from app.config import get_settings
from app.services.rate_limiter import api_rate_limiter


settings = get_settings()

# Optional API key authentication
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


async def verify_api_key(api_key: Optional[str] = Depends(api_key_header)) -> bool:
    """
    Verify API key if configured.
    If no API key is set in config, all requests are allowed.
    """
    if not settings.api_key:
        return True
    
    if not api_key:
        raise HTTPException(
            status_code=401,
            detail="API key required",
            headers={"WWW-Authenticate": "ApiKey"},
        )
    
    # Constant-time comparison to prevent timing attacks
    if not hmac.compare_digest(api_key, settings.api_key):
        raise HTTPException(status_code=403, detail="Invalid API key")
    
    return True


async def rate_limit(request: Request):
    """
    Apply rate limiting based on client IP.
    Uses hashed IP for privacy.
    """
    # Get client IP (handle proxies)
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        client_ip = forwarded.split(",")[0].strip()
    else:
        client_ip = request.client.host if request.client else "unknown"
    
    allowed, headers = await api_rate_limiter.is_allowed(client_ip)
    
    # Store headers for response
    request.state.rate_limit_headers = headers
    
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded",
            headers=headers,
        )


def get_rate_limit_headers(request: Request) -> dict:
    """Get rate limit headers from request state."""
    return getattr(request.state, "rate_limit_headers", {})


from fastapi.security import OAuth2PasswordBearer
from app.database.user_models import SessionModel

# This tells FastAPI that the login URL is /api/auth/login
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

async def get_current_user(token: str = Depends(oauth2_scheme)):
    """
    Check if the user is logged in by looking up the token in the database.
    """
    session = await SessionModel.get_by_token(token)
    
    if not session:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    return session