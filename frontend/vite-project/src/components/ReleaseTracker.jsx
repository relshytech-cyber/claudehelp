import React, { useState, useEffect, useCallback } from 'react';
import { Search, Menu, X, Loader, AlertCircle, RefreshCw, Film, Gamepad2, Tv, BookOpen, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

// ===========================================
// API Configuration for VITE
// ===========================================
const API_CONFIG = {
  BASE_URL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
};

// ===========================================
// API Service
// ===========================================
const apiService = {
  getHeaders() {
    return {
      'Content-Type': 'application/json',
    };
  },

  async request(endpoint, options = {}) {
    const url = `${API_CONFIG.BASE_URL}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...this.getHeaders(),
          ...options.headers,
        },
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || error.error || `HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`API Error (${endpoint}):`, error);
      throw error;
    }
  },

  async get(endpoint, params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([_, v]) => v != null && v !== '')
    );
    const queryString = new URLSearchParams(cleanParams).toString();
    const url = queryString ? `${endpoint}?${queryString}` : endpoint;
    return this.request(url, { method: 'GET' });
  },

  // API Methods
  async healthCheck() {
    return this.get('/health');
  },

  async getReleases(params = {}) {
    return this.get('/releases', params);
  },

  async getReleaseById(id) {
    return this.get(`/releases/${id}`);
  },

  async getUpcomingThisWeek(category = 'all') {
    return this.get('/releases/upcoming/week', { category });
  },

  async getGames(params = {}) {
    return this.get('/games', params);
  },

  async searchReleases(query, params = {}) {
    return this.get('/releases', { ...params, query });
  },
};

// ===========================================
// Custom Hooks
// ===========================================
const useApiData = (fetchFunction, dependencies = []) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await fetchFunction();
      setData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [fetchFunction]);

  useEffect(() => {
    fetchData();
  }, dependencies);

  return { data, loading, error, refetch: fetchData };
};

const useDebounce = (value, delay) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
};

// ===========================================
// Main Component
// ===========================================
const ReleaseTracker = () => {
  const [activeTab, setActiveTab] = useState('discover');
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedRelease, setSelectedRelease] = useState(null);
  
  // Pagination states
  const [filmsPage, setFilmsPage] = useState(1);
  const [gamesPage, setGamesPage] = useState(1);
  const [allReleasesPage, setAllReleasesPage] = useState(1);

  const debouncedSearch = useDebounce(searchQuery, 300);

  // Fetch upcoming this week
  const { 
    data: weeklyData, 
    loading: weeklyLoading, 
    error: weeklyError,
    refetch: refetchWeekly 
  } = useApiData(
    useCallback(() => apiService.getUpcomingThisWeek(), []),
    []
  );

  // Fetch films & series
  const { 
    data: filmsData, 
    loading: filmsLoading, 
    error: filmsError,
    refetch: refetchFilms 
  } = useApiData(
    useCallback(() => apiService.getReleases({ 
      category: 'film',
      page: filmsPage,
      pageSize: 12,
      sort: 'release_date_asc'
    }), [filmsPage]),
    [filmsPage]
  );

  // Fetch games from RAWG endpoint
  const { 
    data: gamesData, 
    loading: gamesLoading, 
    error: gamesError,
    refetch: refetchGames 
  } = useApiData(
    useCallback(() => apiService.getGames({ 
      page: gamesPage,
      page_size: 12
    }), [gamesPage]),
    [gamesPage]
  );

  // Fetch all releases for browse tab
  const { 
    data: allReleasesData, 
    loading: allReleasesLoading, 
    error: allReleasesError,
    refetch: refetchAllReleases 
  } = useApiData(
    useCallback(() => apiService.getReleases({ 
      category: activeCategory,
      page: allReleasesPage,
      pageSize: 24,
      sort: 'release_date_asc'
    }), [activeCategory, allReleasesPage]),
    [activeCategory, allReleasesPage]
  );

  // Handle search
  useEffect(() => {
    const performSearch = async () => {
      if (debouncedSearch.length < 2) {
        setSearchResults(null);
        return;
      }

      setSearchLoading(true);
      try {
        const results = await apiService.searchReleases(debouncedSearch, {
          pageSize: 20
        });
        setSearchResults(results);
      } catch (error) {
        console.error('Search error:', error);
        setSearchResults({ releases: [], total: 0 });
      } finally {
        setSearchLoading(false);
      }
    };

    performSearch();
  }, [debouncedSearch]);

  // Status badge mapping
  const getStatusBadge = (status) => {
    const badges = {
      delayed: { bg: '#f97316', text: 'DELAYED' },
      upcoming: { bg: '#22c55e', text: 'UPCOMING' },
      released: { bg: '#3b82f6', text: 'RELEASED' },
      cancelled: { bg: '#ef4444', text: 'CANCELLED' },
    };
    return badges[status] || null;
  };

  // Category icon mapping
  const getCategoryIcon = (category) => {
    const icons = {
      film: Film,
      series: Tv,
      game: Gamepad2,
      anime: BookOpen,
    };
    return icons[category] || Film;
  };

  // Format date
  const formatDate = (dateString, precision = 'day') => {
    if (!dateString) return 'TBA';
    
    try {
      const date = new Date(dateString);
      
      if (precision === 'year') {
        return date.getFullYear().toString();
      } else if (precision === 'month') {
        return date.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
      } else if (precision === 'quarter') {
        const quarter = Math.ceil((date.getMonth() + 1) / 3);
        return `Q${quarter} ${date.getFullYear()}`;
      }
      
      return date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  // Loading Component
  const LoadingState = () => (
    <div className="loading-state">
      <Loader className="spinner" size={24} />
      <span>Loading...</span>
    </div>
  );

  // Error Component
  const ErrorState = ({ message, onRetry }) => (
    <div className="error-state">
      <AlertCircle size={24} />
      <span>{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="retry-btn">
          <RefreshCw size={16} />
          Retry
        </button>
      )}
    </div>
  );

  // Empty State Component
  const EmptyState = ({ message }) => (
    <div className="empty-state">
      <Calendar size={48} />
      <span>{message || 'No releases found'}</span>
    </div>
  );

  // Release Card Component
  const ReleaseCard = ({ item, onClick }) => {
    const badge = getStatusBadge(item.status);
    const CategoryIcon = getCategoryIcon(item.category);
    
    return (
      <div className="release-card" onClick={() => onClick && onClick(item)}>
        <div className="ribbon"></div>
        
        {badge && (
          <div className="badge" style={{ backgroundColor: badge.bg }}>
            {badge.text}
          </div>
        )}

        <div className="poster">
          {item.posterUrl || item.poster_url ? (
            <img 
              src={item.posterUrl || item.poster_url} 
              alt={item.title}
              loading="lazy"
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.nextSibling.style.display = 'flex';
              }}
            />
          ) : null}
          <div className="poster-placeholder" style={{ display: (item.posterUrl || item.poster_url) ? 'none' : 'flex' }}>
            <CategoryIcon size={32} />
            <span>{item.title?.charAt(0) || '?'}</span>
          </div>
        </div>

        <div className="info">
          <div className="category-tag">
            <CategoryIcon size={12} />
            {item.category}
          </div>
          <div className="title">{item.title}</div>
          <div className="date">
            {formatDate(item.releaseDate || item.release_date, item.releaseDatePrecision)}
          </div>
          {item.platforms && item.platforms.length > 0 && (
            <div className="platforms">
              {item.platforms.slice(0, 3).join(', ')}
              {item.platforms.length > 3 && '...'}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Pagination Component
  const Pagination = ({ currentPage, totalPages, onPageChange, hasNext, hasPrev }) => {
    if (totalPages <= 1) return null;
    
    return (
      <div className="pagination">
        <button 
          onClick={() => onPageChange(currentPage - 1)} 
          disabled={!hasPrev}
          className="page-btn"
        >
          <ChevronLeft size={18} />
        </button>
        <span className="page-info">
          Page {currentPage} of {totalPages}
        </span>
        <button 
          onClick={() => onPageChange(currentPage + 1)} 
          disabled={!hasNext}
          className="page-btn"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    );
  };

  // Section Component
  const Section = ({ title, data, loading, error, onRetry, page, setPage, showPagination = true }) => (
    <div className="section">
      <div className="section-header">
        <h2 className="section-title">{title}</h2>
        {data && data.total > 0 && (
          <span className="section-count">{data.total} items</span>
        )}
      </div>
      
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : !data || data.releases?.length === 0 ? (
        <EmptyState message={`No ${title.toLowerCase()} found`} />
      ) : (
        <>
          <div className="grid">
            {data.releases.map((item) => (
              <ReleaseCard 
                key={item.id} 
                item={item} 
                onClick={setSelectedRelease}
              />
            ))}
          </div>
          {showPagination && (
            <Pagination 
              currentPage={data.page || page}
              totalPages={data.totalPages || Math.ceil(data.total / (data.pageSize || 12))}
              onPageChange={setPage}
              hasNext={data.hasNextPage ?? (page < (data.totalPages || 1))}
              hasPrev={data.hasPreviousPage ?? (page > 1)}
            />
          )}
        </>
      )}
    </div>
  );

  // Release Detail Modal
  const ReleaseModal = ({ release, onClose }) => {
    if (!release) return null;

    const badge = getStatusBadge(release.status);
    const CategoryIcon = getCategoryIcon(release.category);

    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-content" onClick={e => e.stopPropagation()}>
          <button className="modal-close" onClick={onClose}>
            <X size={24} />
          </button>
          
          <div className="modal-body">
            {(release.posterUrl || release.poster_url || release.backdropUrl) && (
              <div className="modal-poster">
                <img 
                  src={release.backdropUrl || release.posterUrl || release.poster_url} 
                  alt={release.title} 
                />
              </div>
            )}
            
            <div className="modal-info">
              <div className="modal-header">
                {badge && (
                  <span className="modal-badge" style={{ backgroundColor: badge.bg }}>
                    {badge.text}
                  </span>
                )}
                <div className="modal-category">
                  <CategoryIcon size={16} />
                  {release.category}
                </div>
              </div>
              
              <h2 className="modal-title">{release.title}</h2>
              {release.originalTitle && release.originalTitle !== release.title && (
                <p className="modal-original-title">{release.originalTitle}</p>
              )}
              
              <div className="modal-meta">
                <div className="meta-item">
                  <Calendar size={16} />
                  {formatDate(release.releaseDate || release.release_date, release.releaseDatePrecision)}
                </div>
                {release.runtimeMinutes && (
                  <div className="meta-item">
                    {Math.floor(release.runtimeMinutes / 60)}h {release.runtimeMinutes % 60}m
                  </div>
                )}
                {release.rating && (
                  <div className="meta-item">
                    ⭐ {release.rating.toFixed(1)}
                  </div>
                )}
              </div>
              
              {release.genres && release.genres.length > 0 && (
                <div className="modal-genres">
                  {release.genres.map((genre, i) => (
                    <span key={i} className="genre-tag">{genre}</span>
                  ))}
                </div>
              )}
              
              {release.platforms && release.platforms.length > 0 && (
                <div className="modal-platforms">
                  <strong>Platforms:</strong> {release.platforms.join(', ')}
                </div>
              )}
              
              {(release.summary || release.description) && (
                <p className="modal-summary">{release.summary || release.description}</p>
              )}
              
              {release.trailerUrl && (
                <a 
                  href={release.trailerUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="trailer-btn"
                >
                  Watch Trailer
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Category filter buttons
  const CategoryFilters = () => {
    const categories = [
      { value: 'all', label: 'All', icon: null },
      { value: 'film', label: 'Films', icon: Film },
      { value: 'series', label: 'Series', icon: Tv },
      { value: 'game', label: 'Games', icon: Gamepad2 },
      { value: 'anime', label: 'Anime', icon: BookOpen },
    ];

    return (
      <div className="category-filters">
        {categories.map(cat => {
          const Icon = cat.icon;
          return (
            <button
              key={cat.value}
              onClick={() => {
                setActiveCategory(cat.value);
                setAllReleasesPage(1);
              }}
              className={`category-btn ${activeCategory === cat.value ? 'active' : ''}`}
            >
              {Icon && <Icon size={16} />}
              {cat.label}
            </button>
          );
        })}
      </div>
    );
  };

  const handleNavClick = (tab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  const refreshAll = () => {
    refetchWeekly();
    refetchFilms();
    refetchGames();
    refetchAllReleases();
  };

  return (
    <div className="app">
      {sidebarOpen && (
        <div className="overlay" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="logo">
            <h1>Release Tracker</h1>
          </div>
          <button className="close-btn" onClick={() => setSidebarOpen(false)}>
            <X size={24} />
          </button>
        </div>

        <nav className="nav">
          <button
            onClick={() => handleNavClick('discover')}
            className={activeTab === 'discover' ? 'nav-btn active' : 'nav-btn'}
          >
            <Calendar size={20} />
            Discover
          </button>
          <button
            onClick={() => handleNavClick('browse')}
            className={activeTab === 'browse' ? 'nav-btn active' : 'nav-btn'}
          >
            <Search size={20} />
            Browse All
          </button>
          <button
            onClick={() => handleNavClick('films')}
            className={activeTab === 'films' ? 'nav-btn active' : 'nav-btn'}
          >
            <Film size={20} />
            Films & Series
          </button>
          <button
            onClick={() => handleNavClick('games')}
            className={activeTab === 'games' ? 'nav-btn active' : 'nav-btn'}
          >
            <Gamepad2 size={20} />
            Games
          </button>
        </nav>

        <div className="sidebar-footer">
          <button className="refresh-btn" onClick={refreshAll}>
            <RefreshCw size={16} />
            Refresh Data
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main">
        {/* Search Bar */}
        <div className="search-bar">
          <button className="menu-btn" onClick={() => setSidebarOpen(true)}>
            <Menu size={24} />
          </button>
          <Search className="search-icon" size={20} />
          <input
            type="text"
            placeholder="Search releases..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          {searchLoading && <Loader className="spinner" size={20} />}
        </div>

        {/* Search Results */}
        {searchQuery.length >= 2 && (
          <div className="search-results">
            <div className="search-results-header">
              <h3>Search Results for "{searchQuery}"</h3>
              <button onClick={() => setSearchQuery('')}>Clear</button>
            </div>
            {searchLoading ? (
              <LoadingState />
            ) : !searchResults || searchResults.releases?.length === 0 ? (
              <EmptyState message="No results found" />
            ) : (
              <div className="grid">
                {searchResults.releases.map((item) => (
                  <ReleaseCard 
                    key={item.id} 
                    item={item} 
                    onClick={setSelectedRelease}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Content */}
        <div className="content">
          <div className="content-wrapper">
            {activeTab === 'discover' && (
              <>
                <Section 
                  title="Coming This Week" 
                  data={weeklyData}
                  loading={weeklyLoading}
                  error={weeklyError}
                  onRetry={refetchWeekly}
                  showPagination={false}
                />
                <Section 
                  title="Upcoming Films & Series" 
                  data={filmsData}
                  loading={filmsLoading}
                  error={filmsError}
                  onRetry={refetchFilms}
                  page={filmsPage}
                  setPage={setFilmsPage}
                />
                <Section 
                  title="Upcoming Games" 
                  data={gamesData}
                  loading={gamesLoading}
                  error={gamesError}
                  onRetry={refetchGames}
                  page={gamesPage}
                  setPage={setGamesPage}
                />
              </>
            )}

            {activeTab === 'browse' && (
              <>
                <CategoryFilters />
                <Section 
                  title={activeCategory === 'all' ? 'All Upcoming Releases' : `${activeCategory.charAt(0).toUpperCase() + activeCategory.slice(1)}s`}
                  data={allReleasesData}
                  loading={allReleasesLoading}
                  error={allReleasesError}
                  onRetry={refetchAllReleases}
                  page={allReleasesPage}
                  setPage={setAllReleasesPage}
                />
              </>
            )}
            
            {activeTab === 'films' && (
              <Section 
                title="Films & Series" 
                data={filmsData}
                loading={filmsLoading}
                error={filmsError}
                onRetry={refetchFilms}
                page={filmsPage}
                setPage={setFilmsPage}
              />
            )}
            
            {activeTab === 'games' && (
              <Section 
                title="Games" 
                data={gamesData}
                loading={gamesLoading}
                error={gamesError}
                onRetry={refetchGames}
                page={gamesPage}
                setPage={setGamesPage}
              />
            )}
          </div>
        </div>
      </main>

      {/* Release Detail Modal */}
      <ReleaseModal release={selectedRelease} onClose={() => setSelectedRelease(null)} />

      <style>{`
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }

        html, body, #root {
          height: 100%;
          width: 100%;
        }

        .app {
          display: flex;
          min-height: 100vh;
          width: 100%;
          background: #1a1a1a;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          color: white;
          overflow-x: hidden;
        }

        .overlay {
          display: none;
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.5);
          z-index: 40;
        }

        /* Sidebar */
        .sidebar {
          width: 240px;
          min-width: 240px;
          background: #2d3748;
          padding: 20px;
          flex-shrink: 0;
          height: 100vh;
          position: sticky;
          top: 0;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
        }

        .sidebar-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
        }

        .close-btn {
          display: none;
          background: transparent;
          border: none;
          color: white;
          cursor: pointer;
          padding: 4px;
        }

        .logo {
          padding: 20px 0;
          border-bottom: 2px solid #4a5568;
          margin-bottom: 30px;
          flex: 1;
        }

        .logo h1 {
          font-size: 20px;
          font-weight: 700;
          color: white;
          background: linear-gradient(135deg, #f97316, #ef4444);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .nav {
          display: flex;
          flex-direction: column;
          gap: 8px;
          flex: 1;
        }

        .nav-btn {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 14px 18px;
          border: none;
          background: transparent;
          color: #a0aec0;
          font-size: 15px;
          font-weight: 500;
          text-align: left;
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .nav-btn:hover {
          background: rgba(255, 255, 255, 0.08);
          color: white;
        }

        .nav-btn.active {
          background: linear-gradient(135deg, #f97316, #ef4444);
          color: white;
        }

        .sidebar-footer {
          margin-top: auto;
          padding-top: 20px;
          border-top: 1px solid rgba(255,255,255,0.1);
        }

        .refresh-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 16px;
          background: rgba(255,255,255,0.1);
          border: none;
          color: white;
          border-radius: 10px;
          cursor: pointer;
          width: 100%;
          font-size: 14px;
          transition: background 0.2s;
        }

        .refresh-btn:hover {
          background: rgba(255,255,255,0.2);
        }

        /* Main */
        .main {
          flex: 1;
          background: #1a1a1a;
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        .search-bar {
          background: #2d3748;
          padding: 16px 24px;
          display: flex;
          align-items: center;
          gap: 12px;
          border-bottom: 1px solid #4a5568;
          position: sticky;
          top: 0;
          z-index: 10;
        }

        .menu-btn {
          display: none;
          background: transparent;
          border: none;
          color: white;
          cursor: pointer;
          padding: 4px;
        }

        .search-icon {
          color: #718096;
          flex-shrink: 0;
        }

        .search-input {
          flex: 1;
          background: transparent;
          border: none;
          color: white;
          font-size: 16px;
          outline: none;
          min-width: 0;
        }

        .search-input::placeholder {
          color: #718096;
        }

        .spinner {
          animation: spin 1s linear infinite;
          color: #718096;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .search-results {
          background: #252525;
          padding: 20px 24px;
          border-bottom: 1px solid #4a5568;
        }

        .search-results-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
        }

        .search-results-header h3 {
          font-size: 16px;
          color: #a0aec0;
        }

        .search-results-header button {
          background: transparent;
          border: 1px solid #718096;
          color: #a0aec0;
          padding: 6px 14px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
          transition: all 0.2s;
        }

        .search-results-header button:hover {
          background: white;
          color: #1a1a1a;
        }

        /* Content */
        .content {
          flex: 1;
          padding: 30px;
          overflow-y: auto;
        }

        .content-wrapper {
          max-width: 1800px;
          margin: 0 auto;
          width: 100%;
        }

        .category-filters {
          display: flex;
          gap: 10px;
          margin-bottom: 24px;
          flex-wrap: wrap;
        }

        .category-btn {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 18px;
          background: #2d3748;
          border: 1px solid #4a5568;
          color: #a0aec0;
          border-radius: 20px;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
        }

        .category-btn:hover {
          background: #4a5568;
          color: white;
        }

        .category-btn.active {
          background: linear-gradient(135deg, #f97316, #ef4444);
          border-color: transparent;
          color: white;
        }

        .section {
          margin-bottom: 50px;
        }

        .section-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
          flex-wrap: wrap;
          gap: 10px;
        }

        .section-title {
          font-size: 24px;
          font-weight: 700;
          color: white;
        }

        .section-count {
          color: #718096;
          font-size: 14px;
        }

        .loading-state,
        .error-state,
        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 16px;
          padding: 60px 40px;
          background: rgba(255,255,255,0.03);
          border-radius: 12px;
          color: #718096;
        }

        .error-state {
          color: #fc8181;
        }

        .retry-btn {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 20px;
          background: #ef4444;
          border: none;
          color: white;
          border-radius: 8px;
          cursor: pointer;
          font-size: 14px;
          transition: background 0.2s;
        }

        .retry-btn:hover {
          background: #dc2626;
        }

        .grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 20px;
        }

        /* Release Card */
        .release-card {
          background: linear-gradient(145deg, #2d3748, #1a202c);
          border-radius: 12px;
          overflow: hidden;
          position: relative;
          cursor: pointer;
          transition: all 0.3s;
          border: 1px solid #4a5568;
        }

        .release-card:hover {
          transform: translateY(-6px);
          box-shadow: 0 20px 40px rgba(0,0,0,0.4);
          border-color: #f97316;
        }

        .ribbon {
          position: absolute;
          top: 0;
          right: 20px;
          width: 30px;
          height: 40px;
          background: linear-gradient(135deg, #f97316, #ef4444);
          clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
          z-index: 2;
        }

        .badge {
          position: absolute;
          top: 10px;
          left: 10px;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 700;
          color: white;
          z-index: 3;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }

        .poster {
          aspect-ratio: 2/3;
          background: linear-gradient(145deg, #4a5568, #2d3748);
          overflow: hidden;
          position: relative;
        }

        .poster img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.3s;
        }

        .release-card:hover .poster img {
          transform: scale(1.05);
        }

        .poster-placeholder {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          color: #718096;
        }

        .poster-placeholder span {
          font-size: 36px;
          font-weight: 700;
        }

        .info {
          padding: 14px;
          background: #1a202c;
        }

        .category-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          color: #a0aec0;
          text-transform: uppercase;
          margin-bottom: 6px;
        }

        .title {
          font-size: 14px;
          font-weight: 600;
          color: white;
          margin-bottom: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          line-height: 1.3;
        }

        .date {
          font-size: 12px;
          color: #718096;
        }

        .platforms {
          font-size: 10px;
          color: #a0aec0;
          margin-top: 6px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Pagination */
        .pagination {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 16px;
          margin-top: 30px;
        }

        .page-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          background: #2d3748;
          border: 1px solid #4a5568;
          color: white;
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .page-btn:hover:not(:disabled) {
          background: #4a5568;
        }

        .page-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .page-info {
          color: #a0aec0;
          font-size: 14px;
        }

        /* Modal */
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.85);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 100;
          padding: 20px;
        }

        .modal-content {
          background: #2d3748;
          border-radius: 16px;
          max-width: 800px;
          width: 100%;
          max-height: 90vh;
          overflow-y: auto;
          position: relative;
        }

        .modal-close {
          position: absolute;
          top: 16px;
          right: 16px;
          background: rgba(0,0,0,0.5);
          border: none;
          color: white;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10;
          transition: background 0.2s;
        }

        .modal-close:hover {
          background: rgba(0,0,0,0.7);
        }

        .modal-body {
          display: flex;
          flex-direction: column;
        }

        .modal-poster {
          width: 100%;
          max-height: 300px;
          overflow: hidden;
        }

        .modal-poster img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .modal-info {
          padding: 24px;
        }

        .modal-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;
        }

        .modal-badge {
          padding: 4px 12px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          color: white;
          text-transform: uppercase;
        }

        .modal-category {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #a0aec0;
          font-size: 13px;
          text-transform: capitalize;
        }

        .modal-title {
          font-size: 28px;
          font-weight: 700;
          color: white;
          margin-bottom: 4px;
        }

        .modal-original-title {
          color: #718096;
          font-size: 14px;
          font-style: italic;
          margin-bottom: 16px;
        }

        .modal-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 16px;
        }

        .meta-item {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #a0aec0;
          font-size: 14px;
        }

        .modal-genres {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 16px;
        }

        .genre-tag {
          padding: 4px 12px;
          background: rgba(255,255,255,0.1);
          border-radius: 20px;
          font-size: 12px;
          color: #a0aec0;
        }

        .modal-platforms {
          color: #a0aec0;
          font-size: 14px;
          margin-bottom: 16px;
        }

        .modal-platforms strong {
          color: white;
        }

        .modal-summary {
          color: #cbd5e0;
          font-size: 15px;
          line-height: 1.7;
          margin-bottom: 20px;
        }

        .trailer-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 12px 24px;
          background: linear-gradient(135deg, #f97316, #ef4444);
          color: white;
          text-decoration: none;
          border-radius: 10px;
          font-weight: 600;
          font-size: 14px;
          transition: transform 0.2s;
        }

        .trailer-btn:hover {
          transform: scale(1.05);
        }

        /* Responsive */
        @media (min-width: 1800px) {
          .grid {
            grid-template-columns: repeat(6, 1fr);
          }
        }

        @media (min-width: 1400px) and (max-width: 1799px) {
          .grid {
            grid-template-columns: repeat(5, 1fr);
          }
        }

        @media (min-width: 1100px) and (max-width: 1399px) {
          .grid {
            grid-template-columns: repeat(4, 1fr);
          }
        }

        @media (max-width: 1099px) {
          .grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }

        @media (max-width: 768px) {
          .sidebar {
            position: fixed;
            left: -300px;
            top: 0;
            bottom: 0;
            z-index: 50;
            transition: left 0.3s ease;
            width: 280px;
            min-width: 280px;
          }

          .sidebar.open {
            left: 0;
          }

          .overlay {
            display: block;
          }

          .close-btn {
            display: block;
          }

          .sidebar-header {
            align-items: center;
          }

          .logo {
            margin-bottom: 20px;
          }

          .menu-btn {
            display: block;
          }

          .content {
            padding: 20px;
          }

          .search-bar {
            padding: 14px 18px;
          }

          .search-results {
            padding: 16px 18px;
          }

          .grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 14px;
          }

          .section-title {
            font-size: 20px;
          }

          .section {
            margin-bottom: 36px;
          }

          .modal-title {
            font-size: 22px;
          }

          .modal-info {
            padding: 18px;
          }
        }

        @media (max-width: 480px) {
          .grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }

          .content {
            padding: 16px;
          }

          .search-bar {
            padding: 12px 14px;
          }

          .badge {
            font-size: 8px;
            padding: 3px 8px;
          }

          .info {
            padding: 10px;
          }

          .title {
            font-size: 12px;
          }

          .date {
            font-size: 10px;
          }

          .ribbon {
            width: 24px;
            height: 32px;
            right: 14px;
          }

          .category-filters {
            gap: 8px;
          }

          .category-btn {
            padding: 8px 14px;
            font-size: 12px;
          }
        }

        @media (max-width: 360px) {
          .grid {
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }
        }

        @media (min-width: 2200px) {
          .content-wrapper {
            max-width: 2200px;
          }

          .grid {
            grid-template-columns: repeat(8, 1fr);
          }
        }
      `}</style>
    </div>
  );
};

export default ReleaseTracker;