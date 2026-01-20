# backend/app/database/connection.py
import aiosqlite
import os
from pathlib import Path

# Database path
DATA_DIR = Path(__file__).parent.parent.parent / "data"
DATA_DIR.mkdir(exist_ok=True)
DATABASE_PATH = DATA_DIR / "releases.db"

async def get_db():
    """Get database connection (Generator for FastAPI Depends)"""
    db = await aiosqlite.connect(DATABASE_PATH)
    db.row_factory = aiosqlite.Row
    try:
        yield db
    finally:
        await db.close()

async def get_db_connection():
    """Get a standalone database connection"""
    db = await aiosqlite.connect(DATABASE_PATH)
    db.row_factory = aiosqlite.Row
    return db

async def get_session():
    """Alias for get_db_connection to fix scheduler import error"""
    return await get_db_connection()

async def init_database():
    """Initialize database with all tables"""
    async with aiosqlite.connect(DATABASE_PATH) as db:
        # Enable foreign keys
        await db.execute("PRAGMA foreign_keys = ON")

        # Create releases table (if not exists)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS releases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                original_title TEXT,
                category TEXT NOT NULL DEFAULT 'film',
                release_date TEXT,
                release_date_precision TEXT DEFAULT 'day',
                status TEXT DEFAULT 'upcoming',
                summary TEXT,
                description TEXT,
                poster_url TEXT,
                backdrop_url TEXT,
                trailer_url TEXT,
                rating REAL,
                runtime_minutes INTEGER,
                genres TEXT,
                platforms TEXT,
                external_id TEXT,
                external_source TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(external_id, external_source)
            )
        """)

        # Create users table
        await db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                display_name TEXT,
                avatar_url TEXT,
                is_active INTEGER DEFAULT 1,
                is_verified INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                last_login TEXT
            )
        """)

        # Create user_sessions table
        await db.execute("""
            CREATE TABLE IF NOT EXISTS user_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                last_used TEXT DEFAULT CURRENT_TIMESTAMP,
                user_agent TEXT,
                ip_address TEXT,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        # Create favorites table
        await db.execute("""
            CREATE TABLE IF NOT EXISTS favorites (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                release_id INTEGER NOT NULL,
                added_at TEXT DEFAULT CURRENT_TIMESTAMP,
                notes TEXT,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (release_id) REFERENCES releases(id) ON DELETE CASCADE,
                UNIQUE(user_id, release_id)
            )
        """)

        # Create indexes
        await db.execute("CREATE INDEX IF NOT EXISTS idx_releases_category ON releases(category)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_releases_date ON releases(release_date)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_releases_status ON releases(status)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_user_email ON users(email)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_user_username ON users(username)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_session_token ON user_sessions(token)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_session_user ON user_sessions(user_id)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_favorite_user ON favorites(user_id)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_favorite_release ON favorites(release_id)")

        await db.commit()
        print(f"✅ Database initialized at {DATABASE_PATH}")

async def check_tables():
    """Check what tables exist in the database"""
    async with aiosqlite.connect(DATABASE_PATH) as db:
        cursor = await db.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        )
        tables = await cursor.fetchall()
        print("📊 Tables in database:")
        for table in tables:
            print(f"  - {table[0]}")
        return [t[0] for t in tables]

async def close_database():
    """Close database connections"""
    pass