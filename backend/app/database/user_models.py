# backend/app/database/user_models.py
from datetime import datetime, timedelta
from typing import Optional, List
import hashlib
import secrets
import json
from pydantic import BaseModel, EmailStr

from .connection import get_db_connection

# ==========================================
# 1. PYDANTIC MODELS
# ==========================================

class UserBase(BaseModel):
    email: EmailStr
    username: str
    display_name: Optional[str] = None
    avatar_url: Optional[str] = None

class UserCreate(UserBase):
    password: str

class User(UserBase):
    id: Optional[int] = None
    is_active: bool = True
    is_verified: bool = False
    created_at: Optional[str] = None
    last_login: Optional[str] = None
    
    class Config:
        from_attributes = True

class UserSession(BaseModel):
    id: Optional[int] = None
    user_id: int
    token: str
    expires_at: str
    created_at: Optional[str] = None
    last_used: Optional[str] = None
    user_agent: Optional[str] = None
    ip_address: Optional[str] = None

class Favorite(BaseModel):
    id: Optional[int] = None
    user_id: int
    release_id: int
    added_at: Optional[str] = None
    notes: Optional[str] = None

# ==========================================
# 2. DATABASE LOGIC
# ==========================================

def hash_password(password: str) -> str:
    """Hash password using SHA-256"""
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password: str, password_hash: str) -> bool:
    """Verify password against hash"""
    return hash_password(password) == password_hash

def generate_token() -> str:
    """Generate a secure random token"""
    return secrets.token_urlsafe(32)

class UserModel:
    """User database operations"""
    
    @staticmethod
    async def create(email: str, username: str, password: str, display_name: Optional[str] = None) -> dict:
        db = await get_db_connection()
        try:
            password_hash = hash_password(password)
            
            cursor = await db.execute(
                """
                INSERT INTO users (email, username, password_hash, display_name)
                VALUES (?, ?, ?, ?)
                """,
                (email.lower(), username.lower(), password_hash, display_name or username)
            )
            await db.commit()
            user_id = cursor.lastrowid
            
            return {
                "id": user_id,
                "email": email.lower(),
                "username": username.lower(),
                "display_name": display_name or username,
                "is_active": True,
                "is_verified": False
            }
        finally:
            await db.close()
    
    @staticmethod
    async def get_by_email(email: str) -> Optional[dict]:
        db = await get_db_connection()
        try:
            cursor = await db.execute("SELECT * FROM users WHERE email = ?", (email.lower(),))
            row = await cursor.fetchone()
            return dict(row) if row else None
        finally:
            await db.close()
    
    @staticmethod
    async def get_by_username(username: str) -> Optional[dict]:
        db = await get_db_connection()
        try:
            cursor = await db.execute("SELECT * FROM users WHERE username = ?", (username.lower(),))
            row = await cursor.fetchone()
            return dict(row) if row else None
        finally:
            await db.close()
    
    @staticmethod
    async def get_by_email_or_username(identifier: str) -> Optional[dict]:
        db = await get_db_connection()
        try:
            cursor = await db.execute(
                "SELECT * FROM users WHERE email = ? OR username = ?",
                (identifier.lower(), identifier.lower())
            )
            row = await cursor.fetchone()
            return dict(row) if row else None
        finally:
            await db.close()
    
    @staticmethod
    async def get_by_id(user_id: int) -> Optional[dict]:
        db = await get_db_connection()
        try:
            cursor = await db.execute("SELECT * FROM users WHERE id = ?", (user_id,))
            row = await cursor.fetchone()
            return dict(row) if row else None
        finally:
            await db.close()
    
    @staticmethod
    async def update_last_login(user_id: int):
        db = await get_db_connection()
        try:
            await db.execute(
                "UPDATE users SET last_login = ? WHERE id = ?",
                (datetime.utcnow().isoformat(), user_id)
            )
            await db.commit()
        finally:
            await db.close()

class SessionModel:
    @staticmethod
    async def create(user_id: int, user_agent: Optional[str] = None, ip_address: Optional[str] = None) -> str:
        """Create a new session with optional user agent and IP"""
        db = await get_db_connection()
        try:
            token = generate_token()
            expires_at = datetime.utcnow() + timedelta(days=30)
            
            await db.execute(
                """
                INSERT INTO user_sessions (user_id, token, expires_at, user_agent, ip_address)
                VALUES (?, ?, ?, ?, ?)
                """,
                (user_id, token, expires_at.isoformat(), user_agent, ip_address)
            )
            await db.commit()
            return token
        finally:
            await db.close()
    
    @staticmethod
    async def get_by_token(token: str) -> Optional[dict]:
        db = await get_db_connection()
        try:
            cursor = await db.execute(
                """
                SELECT s.*, u.email, u.username, u.display_name, u.avatar_url 
                FROM user_sessions s
                JOIN users u ON s.user_id = u.id
                WHERE s.token = ?
                """,
                (token,)
            )
            row = await cursor.fetchone()
            return dict(row) if row else None
        finally:
            await db.close()

    @staticmethod
    async def delete(token: str):
        db = await get_db_connection()
        try:
            await db.execute("DELETE FROM user_sessions WHERE token = ?", (token,))
            await db.commit()
        finally:
            await db.close()

class FavoriteModel:
    @staticmethod
    async def add(user_id: int, release_id: int, notes: Optional[str] = None) -> dict:
        db = await get_db_connection()
        try:
            cursor = await db.execute(
                "INSERT INTO favorites (user_id, release_id, notes) VALUES (?, ?, ?)",
                (user_id, release_id, notes)
            )
            await db.commit()
            return {"id": cursor.lastrowid, "user_id": user_id, "release_id": release_id}
        finally:
            await db.close()
    
    @staticmethod
    async def remove(user_id: int, release_id: int) -> bool:
        db = await get_db_connection()
        try:
            cursor = await db.execute(
                "DELETE FROM favorites WHERE user_id = ? AND release_id = ?",
                (user_id, release_id)
            )
            await db.commit()
            return cursor.rowcount > 0
        finally:
            await db.close()
    
    @staticmethod
    async def get_user_favorites(user_id: int) -> List[dict]:
        db = await get_db_connection()
        try:
            cursor = await db.execute(
                """
                SELECT f.id as favorite_id, f.added_at, f.notes,
                       r.id, r.title, r.original_title, r.category, r.release_date,
                       r.release_date_precision, r.status, r.summary, r.poster_url,
                       r.backdrop_url, r.rating, r.genres, r.platforms
                FROM favorites f
                JOIN releases r ON f.release_id = r.id
                WHERE f.user_id = ?
                ORDER BY f.added_at DESC
                """,
                (user_id,)
            )
            rows = await cursor.fetchall()
            
            favorites = []
            for row in rows:
                row_dict = dict(row)
                genres = row_dict.get('genres')
                platforms = row_dict.get('platforms')
                
                favorites.append({
                    "favoriteId": row_dict['favorite_id'],
                    "addedAt": row_dict['added_at'],
                    "notes": row_dict['notes'],
                    "release": {
                        "id": row_dict['id'],
                        "title": row_dict['title'],
                        "originalTitle": row_dict['original_title'],
                        "category": row_dict['category'],
                        "releaseDate": row_dict['release_date'],
                        "releaseDatePrecision": row_dict['release_date_precision'],
                        "status": row_dict['status'],
                        "summary": row_dict['summary'],
                        "posterUrl": row_dict['poster_url'],
                        "backdropUrl": row_dict['backdrop_url'],
                        "rating": row_dict['rating'],
                        "genres": json.loads(genres) if genres else [],
                        "platforms": json.loads(platforms) if platforms else []
                    }
                })
            
            return favorites
        finally:
            await db.close()
    
    @staticmethod
    async def check(user_id: int, release_id: int) -> bool:
        db = await get_db_connection()
        try:
            cursor = await db.execute(
                "SELECT 1 FROM favorites WHERE user_id = ? AND release_id = ?",
                (user_id, release_id)
            )
            row = await cursor.fetchone()
            return row is not None
        finally:
            await db.close()