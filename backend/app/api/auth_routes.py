# backend/app/api/auth_routes.py
from fastapi import APIRouter, Depends, HTTPException, status, Header, Request
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from typing import Optional
import re

from app.database.user_models import UserModel, SessionModel, FavoriteModel, UserCreate, verify_password
from app.api.dependencies import get_current_user

router = APIRouter()

# --- VALIDATION MODELS ---
class FavoriteRequest(BaseModel):
    releaseId: int
    notes: Optional[str] = None

# --- AUTH ROUTES ---

@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, req: Request):
    """Register a new user with validation"""
    
    # 1. Validate Username Format
    if not re.match(r'^[a-zA-Z0-9_]{3,30}$', user_data.username):
        raise HTTPException(
            status_code=400, 
            detail="Username must be 3-30 characters and contain only letters, numbers, and underscores"
        )
    
    # 2. Validate Password Length
    if len(user_data.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    
    # 3. Check for duplicates
    if await UserModel.get_by_email(user_data.email):
        raise HTTPException(status_code=400, detail="Email already registered")
    
    if await UserModel.get_by_username(user_data.username):
        raise HTTPException(status_code=400, detail="Username already taken")

    # 4. Create User
    try:
        new_user = await UserModel.create(
            email=user_data.email,
            username=user_data.username,
            password=user_data.password,
            display_name=user_data.display_name
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create user: {str(e)}")
    
    return new_user

@router.post("/login")
async def login(req: Request, form_data: OAuth2PasswordRequestForm = Depends()):
    """
    Standard OAuth2 Login.
    Frontend sends 'username' and 'password' as form data.
    """
    # 1. Find user (by username)
    user = await UserModel.get_by_username(form_data.username)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password"
        )
    
    # 2. Verify password
    if not verify_password(form_data.password, user['password_hash']):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password"
        )

    # 3. Check if active
    if not user.get('is_active', True):
        raise HTTPException(status_code=401, detail="Account is disabled")

    # 4. Update stats
    await UserModel.update_last_login(user['id'])

    # 5. Create Session
    user_agent = req.headers.get("user-agent")
    client_ip = req.client.host if req.client else None
    token = await SessionModel.create(user['id'], user_agent, client_ip)
    
    # 6. Return standard Token response
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }

@router.post("/logout")
async def logout(current_user: dict = Depends(get_current_user)):
    """Logout current session"""
    await SessionModel.delete(current_user['token'])
    return {"message": "Successfully logged out"}

@router.get("/me")
async def read_users_me(current_user: dict = Depends(get_current_user)):
    """Get current user info"""
    # Fix keys to match frontend expectation (camelCase)
    return {
        "id": current_user['user_id'],
        "email": current_user['email'],
        "username": current_user['username'],
        "displayName": current_user['display_name'],
        "avatarUrl": current_user.get('avatar_url'),
        "token": current_user['token']
    }

# --- FAVORITES ROUTES ---

@router.get("/favorites")
async def get_favorites(current_user: dict = Depends(get_current_user)):
    """Get user's favorites"""
    favorites = await FavoriteModel.get_user_favorites(current_user['user_id'])
    return {"favorites": favorites, "total": len(favorites)}

@router.post("/favorites")
async def add_favorite(request: FavoriteRequest, current_user: dict = Depends(get_current_user)):
    """Add a release to favorites"""
    user_id = current_user['user_id']
    
    # Check if already favorited
    is_favorited = await FavoriteModel.check(user_id, request.releaseId)
    if is_favorited:
        raise HTTPException(status_code=400, detail="Already in favorites")
    
    try:
        favorite = await FavoriteModel.add(user_id, request.releaseId, request.notes)
        return {"favorite": favorite, "message": "Added to favorites"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to add favorite: {str(e)}")

@router.delete("/favorites/{release_id}")
async def remove_favorite(release_id: int, current_user: dict = Depends(get_current_user)):
    """Remove a release from favorites"""
    removed = await FavoriteModel.remove(current_user['user_id'], release_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Favorite not found")
    
    return {"message": "Removed from favorites"}

@router.get("/favorites/check/{release_id}")
async def check_favorite(release_id: int, current_user: dict = Depends(get_current_user)):
    """Check if a release is in favorites"""
    is_favorited = await FavoriteModel.check(current_user['user_id'], release_id)
    return {"isFavorited": is_favorited}