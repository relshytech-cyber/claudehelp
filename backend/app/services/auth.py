# backend/app/services/auth.py
"""
Authentication service for user management.
"""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.user_models import User, UserSession


class AuthService:
    """Handle user authentication and session management."""
    
    SESSION_EXPIRY_DAYS = 30
    
    @staticmethod
    def hash_password(password: str) -> str:
        """Hash a password using SHA-256."""
        return hashlib.sha256(password.encode()).hexdigest()
    
    @staticmethod
    def verify_password(password: str, password_hash: str) -> bool:
        """Verify a password against its hash."""
        return hmac.compare_digest(
            AuthService.hash_password(password),
            password_hash
        )
    
    @staticmethod
    async def create_user(
        session: AsyncSession,
        email: str,
        username: str,
        password: str,
        display_name: Optional[str] = None
    ) -> User:
        """Create a new user account."""
        # Check if email or username already exists
        existing = await session.execute(
            select(User).where(
                (User.email == email.lower()) | (User.username == username.lower())
            )
        )
        if existing.scalar_one_or_none():
            raise ValueError("Email or username already exists")
        
        user = User(
            email=email.lower(),
            username=username.lower(),
            password_hash=AuthService.hash_password(password),
            display_name=display_name or username,
        )
        session.add(user)
        await session.flush()
        return user
    
    @staticmethod
    async def authenticate_user(
        session: AsyncSession,
        email_or_username: str,
        password: str
    ) -> Optional[User]:
        """Authenticate a user by email/username and password."""
        identifier = email_or_username.lower()
        
        result = await session.execute(
            select(User).where(
                (User.email == identifier) | (User.username == identifier)
            )
        )
        user = result.scalar_one_or_none()
        
        if not user or not user.is_active:
            return None
        
        if not AuthService.verify_password(password, user.password_hash):
            return None
        
        # Update last login
        user.last_login = datetime.utcnow()
        return user
    
    @staticmethod
    async def create_session(
        session: AsyncSession,
        user: User,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None
    ) -> UserSession:
        """Create a new session for a user."""
        token = UserSession.generate_token()
        expires_at = datetime.utcnow() + timedelta(days=AuthService.SESSION_EXPIRY_DAYS)
        
        user_session = UserSession(
            user_id=user.id,
            token=token,
            expires_at=expires_at,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        session.add(user_session)
        await session.flush()
        return user_session
    
    @staticmethod
    async def validate_session(
        session: AsyncSession,
        token: str
    ) -> Optional[User]:
        """Validate a session token and return the associated user."""
        result = await session.execute(
            select(UserSession).where(UserSession.token == token)
        )
        user_session = result.scalar_one_or_none()
        
        if not user_session:
            return None
        
        # Check if session is expired
        if user_session.expires_at < datetime.utcnow():
            await session.delete(user_session)
            return None
        
        # Update last used
        user_session.last_used = datetime.utcnow()
        
        # Get user
        result = await session.execute(
            select(User).where(User.id == user_session.user_id)
        )
        user = result.scalar_one_or_none()
        
        if not user or not user.is_active:
            return None
        
        return user
    
    @staticmethod
    async def delete_session(
        session: AsyncSession,
        token: str
    ) -> bool:
        """Delete a session (logout)."""
        result = await session.execute(
            select(UserSession).where(UserSession.token == token)
        )
        user_session = result.scalar_one_or_none()
        
        if user_session:
            await session.delete(user_session)
            return True
        return False
    
    @staticmethod
    async def cleanup_expired_sessions(session: AsyncSession):
        """Remove all expired sessions."""
        result = await session.execute(
            select(UserSession).where(UserSession.expires_at < datetime.utcnow())
        )
        expired_sessions = result.scalars().all()
        
        for user_session in expired_sessions:
            await session.delete(user_session)