
import asyncio
from app.database.connection import init_database, check_tables

async def main():
    print("🔧 Initializing database...")
    await init_database()
    print("\n📊 Checking tables...")
    await check_tables()
    print("\n✅ Database setup complete!")

if __name__ == "__main__":
    asyncio.run(main())