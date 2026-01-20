// frontend/vite-project/src/components/ReleaseTracker.jsx
// Complete merged version with authentication and favorites

import React, { useState, useEffect, useCallback } from 'react';
import { Search, Menu, X, Loader, AlertCircle, RefreshCw, Film, Gamepad2, Tv, BookOpen, Calendar, ChevronLeft, ChevronRight, Heart, User, LogOut, LogIn } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

// ===========================================
// API Configuration
// ===========================================
const API_CONFIG = {
  BASE_URL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
};

// ===========================================
// API Service
// ===========================================
const apiService = {
  getHeaders(token) {
    const headers = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },

  async request(endpoint, options = {}, token = null) {
    const url = `${API_CONFIG.BASE_URL}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...this.getHeaders(token),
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

  async get(endpoint, params = {}, token = null) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([_, v]) => v != null && v !== '')
    );
    const queryString = new URLSearchParams(cleanParams).toString();
    const url = queryString ? `${endpoint}?${queryString}` : endpoint;
    return this.request(url, { method: 'GET' }, token);
  },

  async post(endpoint, body, token = null) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    }, token);
  },

  async delete(endpoint, token = null) {
    return this.request(endpoint, { method: 'DELETE' }, token);
  },

  // Favorites API
  async getFavorites(token) {
    return this.get('/auth/favorites', {}, token);
  },

  async addFavorite(releaseId, token, notes = null) {
    return this.post('/auth/favorites', { releaseId, notes }, token);
  },

  async removeFavorite(releaseId, token) {
    return this.delete(`/auth/favorites/${releaseId}`, token);
  },

  // Existing API methods
  async getReleases(params = {}) {
    return this.get('/releases', params);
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
// Auth Modal Component
// ===========================================
const AuthModal = ({ onClose, initialMode = 'login' }) => {
  const { register, login } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    password: '',
    displayName: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'register') {
        await register(
          formData.email,
          formData.username,
          formData.password,
          formData.displayName || formData.username
        );
      } else {
        await login(formData.email || formData.username, formData.password);
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="auth-modal" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={24} />
        </button>
        
        <div className="auth-modal-header">
          <h2>{mode === 'login' ? 'Welcome Back' : 'Create Account'}</h2>
          <p>{mode === 'login' ? 'Sign in to track your favorite releases' : 'Join to start tracking releases'}</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && (
            <div className="auth-error">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          {mode === 'register' && (
            <>
              <input
                type="email"
                placeholder="Email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
              <input
                type="text"
                placeholder="Username"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                required
                minLength={3}
                maxLength={30}
              />
              <input
                type="text"
                placeholder="Display Name (optional)"
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
              />
            </>
          )}

          {mode === 'login' && (
            <input
              type="text"
              placeholder="Email or Username"
              value={formData.email || formData.username}
              onChange={(e) => setFormData({ ...formData, email: e.target.value, username: e.target.value })}
              required
            />
          )}

          <input
            type="password"
            placeholder="Password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required
            minLength={8}
          />

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? <Loader className="spinner" size={18} /> : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="auth-toggle">
          {mode === 'login' ? (
            <p>
              Don't have an account?{' '}
              <button onClick={() => { setMode('register'); setError(''); }}>Sign up</button>
            </p>
          ) : (
            <p>
              Already have an account?{' '}
              <button onClick={() => { setMode('login'); setError(''); }}>Sign in</button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

// ===========================================
// Main Component
// ===========================================
const ReleaseTracker = () => {
  const { user, token, isAuthenticated, logout } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [activeTab, setActiveTab] = useState('discover');
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedRelease, setSelectedRelease] = useState(null);
  const [favorites, setFavorites] = useState(new Map());
  const [favoritesData, setFavoritesData] = useState([]);
  
  // Pagination states
  const [filmsPage, setFilmsPage] = useState(1);
  const [gamesPage, setGamesPage] = useState(1);
  const [allReleasesPage, setAllReleasesPage] = useState(1);

  const debouncedSearch = useDebounce(searchQuery, 300);

  // Fetch data
  const { 
    data: weeklyData, 
    loading: weeklyLoading, 
    error: weeklyError,
    refetch: refetchWeekly 
  } = useApiData(
    useCallback(() => apiService.getUpcomingThisWeek(), []),
    []
  );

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

  // Fetch favorites if authenticated
  useEffect(() => {
    if (isAuthenticated && token) {
      fetchFavorites();
    } else {
      setFavorites(new Map());
      setFavoritesData([]);
    }
  }, [isAuthenticated, token]);

  const fetchFavorites = async () => {
    try {
      const data = await apiService.getFavorites(token);
      const favMap = new Map();
      data.favorites.forEach(fav => {
        favMap.set(fav.release.id, true);
      });
      setFavorites(favMap);
      setFavoritesData(data.favorites);
    } catch (error) {
      console.error('Failed to fetch favorites:', error);
    }
  };

  const toggleFavorite = async (releaseId) => {
    if (!isAuthenticated) {
      setAuthModalMode('login');
      setShowAuthModal(true);
      return;
    }

    const isFavorite = favorites.has(releaseId);

    try {
      if (isFavorite) {
        await apiService.removeFavorite(releaseId, token);
        setFavorites(prev => {
          const newMap = new Map(prev);
          newMap.delete(releaseId);
          return newMap;
        });
      } else {
        await apiService.addFavorite(releaseId, token);
        setFavorites(prev => new Map(prev).set(releaseId, true));
      }
      if (activeTab === 'favorites') {
        await fetchFavorites();
      }
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
    }
  };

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

  const getStatusBadge = (status) => {
    const badges = {
      delayed: { bg: '#f97316', text: 'DELAYED' },
      upcoming: { bg: '#22c55e', text: 'UPCOMING' },
      released: { bg: '#3b82f6', text: 'RELEASED' },
      cancelled: { bg: '#ef4444', text: 'CANCELLED' },
    };
    return badges[status] || null;
  };

  const getCategoryIcon = (category) => {
    const icons = {
      film: Film,
      series: Tv,
      game: Gamepad2,
      anime: BookOpen,
    };
    return icons[category] || Film;
  };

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

  const LoadingState = () => (
    <div className="loading-state">
      <Loader className="spinner" size={24} />
      <span>Loading...</span>
    </div>
  );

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

  const EmptyState = ({ message }) => (
    <div className="empty-state">
      <Calendar size={48} />
      <span>{message || 'No releases found'}</span>
    </div>
  );

  const ReleaseCard = ({ item, onClick }) => {
    const badge = getStatusBadge(item.status);
    const CategoryIcon = getCategoryIcon(item.category);
    const isFavorite = favorites.has(item.id);
    
    return (
      <div className="release-card">
        <div className="ribbon"></div>
        
        {badge && (
          <div className="badge" style={{ backgroundColor: badge.bg }}>
            {badge.text}
          </div>
        )}

        <button
          className={`favorite-btn ${isFavorite ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(item.id);
          }}
          title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>

        <div className="poster" onClick={() => onClick && onClick(item)}>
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

        <div className="info" onClick={() => onClick && onClick(item)}>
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

  const ReleaseModal = ({ release, onClose }) => {
    if (!release) return null;

    const badge = getStatusBadge(release.status);
    const CategoryIcon = getCategoryIcon(release.category);
    const isFavorite = favorites.has(release.id);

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
                <button
                  className={`modal-favorite-btn ${isFavorite ? 'active' : ''}`}
                  onClick={() => toggleFavorite(release.id)}
                  title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                >
                  <Heart size={20} fill={isFavorite ? 'currentColor' : 'none'} />
                  {isFavorite ? 'In Favorites' : 'Add to Favorites'}
                </button>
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
    if (isAuthenticated) {
      fetchFavorites();
    }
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
          
          {isAuthenticated && (
            <button
              onClick={() => handleNavClick('favorites')}
              className={activeTab === 'favorites' ? 'nav-btn active' : 'nav-btn'}
            >
              <Heart size={20} />
              My Favorites
              {favoritesData.length > 0 && (
                <span className="badge-count">{favoritesData.length}</span>
              )}
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <button className="refresh-btn" onClick={refreshAll}>
            <RefreshCw size={16} />
            Refresh Data
          </button>
          
          {isAuthenticated ? (
            <>
              <div className="user-info">
                <div className="user-avatar">
                  <User size={20} />
                </div>
                <div className="user-details">
                  <div className="user-name">{user?.displayName || user?.username}</div>
                  <div className="user-email">{user?.email}</div>
                </div>
              </div>
              <button className="logout-btn" onClick={logout}>
                <LogOut size={16} />
                Sign Out
              </button>
            </>
          ) : (
            <button className="login-btn" onClick={() => { setAuthModalMode('login'); setShowAuthModal(true); }}>
              <LogIn size={16} />
              Sign In
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="main">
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

            {activeTab === 'favorites' && (
              <div className="favorites-section">
                <h2>My Favorites</h2>
                {!isAuthenticated ? (
                  <div className="empty-state">
                    <Heart size={48} />
                    <p>Sign in to see your favorites</p>
                    <button 
                      className="auth-cta-btn"
                      onClick={() => { setAuthModalMode('login'); setShowAuthModal(true); }}
                    >
                      Sign In
                    </button>
                  </div>
                ) : favoritesData.length === 0 ? (
                  <div className="empty-state">
                    <Heart size={48} />
                    <p>No favorites yet</p>
                    <p className="empty-subtitle">Start adding releases to your favorites!</p>
                  </div>
                ) : (
                  <div className="grid">
                    {favoritesData.map(fav => (
                      <ReleaseCard
                        key={fav.release.id}
                        item={fav.release}
                        onClick={setSelectedRelease}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <ReleaseModal release={selectedRelease} onClose={() => setSelectedRelease(null)} />

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          initialMode={authModalMode}
        />
      )}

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
          position: relative;
        }

        .nav-btn:hover {
          background: rgba(255, 255, 255, 0.08);
          color: white;
        }

        .nav-btn.active {
          background: linear-gradient(135deg, #f97316, #ef4444);
          color: white;
        }

        .badge-count {
          margin-left: auto;
          background: #ef4444;
          color: white;
          font-size: 11px;
          padding: 2px 8px;
          border-radius: 10px;
          font-weight: 600;
        }

        .sidebar-footer {
          margin-top: auto;
          padding-top: 20px;
          border-top: 1px solid rgba(255,255,255,0.1);
        }

        .refresh-btn, .logout-btn, .login-btn {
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
          margin-bottom: 10px;
        }

        .refresh-btn:hover, .logout-btn:hover, .login-btn:hover {
          background: rgba(255,255,255,0.2);
        }

        .user-info {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 10px;
          margin-bottom: 10px;
        }

        .user-avatar {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: linear-gradient(135deg, #f97316, #ef4444);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .user-details {
          flex: 1;
          min-width: 0;
        }

        .user-name {
          font-weight: 600;
          font-size: 14px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .user-email {
          font-size: 12px;
          color: #a0aec0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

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

        .empty-subtitle {
          margin-top: 8px;
          font-size: 14px;
        }

        .auth-cta-btn {
          margin-top: 16px;
          padding: 12px 32px;
          background: linear-gradient(135deg, #f97316, #ef4444);
          border: none;
          color: white;
          border-radius: 10px;
          cursor: pointer;
          font-weight: 600;
          font-size: 15px;
          transition: transform 0.2s;
        }

        .auth-cta-btn:hover {
          transform: scale(1.05);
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

        .favorite-btn {
          position: absolute;
          top: 50px;
          left: 10px;
          z-index: 5;
          background: rgba(0, 0, 0, 0.6);
          border: none;
          border-radius: 50%;
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          cursor: pointer;
          transition: all 0.2s;
        }

        .favorite-btn:hover {
          background: rgba(0, 0, 0, 0.8);
          transform: scale(1.1);
        }

        .favorite-btn.active {
          color: #ef4444;
          background: rgba(239, 68, 68, 0.2);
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

        .modal-content, .auth-modal {
          background: #2d3748;
          border-radius: 16px;
          max-width: 800px;
          width: 100%;
          max-height: 90vh;
          overflow-y: auto;
          position: relative;
        }

        .auth-modal {
          max-width: 400px;
          padding: 32px;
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

        .auth-modal-header {
          text-align: center;
          margin-bottom: 28px;
        }

        .auth-modal-header h2 {
          font-size: 24px;
          font-weight: 700;
          margin-bottom: 8px;
        }

        .auth-modal-header p {
          color: #a0aec0;
          font-size: 14px;
        }

        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .auth-form input {
          padding: 12px 16px;
          background: #1a202c;
          border: 1px solid #4a5568;
          border-radius: 8px;
          color: white;
          font-size: 15px;
        }

        .auth-form input:focus {
          outline: none;
          border-color: #f97316;
        }

        .auth-error {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 14px;
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid #ef4444;
          border-radius: 8px;
          color: #fc8181;
          font-size: 13px;
        }

        .auth-submit {
          padding: 12px;
          background: linear-gradient(135deg, #f97316, #ef4444);
          border: none;
          border-radius: 8px;
          color: white;
          font-weight: 600;
          font-size: 15px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: transform 0.2s;
        }

        .auth-submit:hover:not(:disabled) {
          transform: scale(1.02);
        }

        .auth-submit:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .auth-toggle {
          text-align: center;
          margin-top: 20px;
          color: #a0aec0;
          font-size: 14px;
        }

        .auth-toggle button {
          background: none;
          border: none;
          color: #f97316;
          cursor: pointer;
          font-weight: 600;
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
          flex-wrap: wrap;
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

        .modal-favorite-btn {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid #4a5568;
          color: white;
          border-radius: 20px;
          cursor: pointer;
          font-size: 13px;
          transition: all 0.2s;
          margin-left: auto;
        }

        .modal-favorite-btn:hover {
          background: rgba(255, 255, 255, 0.2);
        }

        .modal-favorite-btn.active {
          background: rgba(239, 68, 68, 0.2);
          border-color: #ef4444;
          color: #ef4444;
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

        .favorites-section h2 {
          font-size: 28px;
          font-weight: 700;
          margin-bottom: 24px;
        }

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

          .modal-favorite-btn {
            margin-left: 0;
            margin-top: 8px;
            width: 100%;
            justify-content: center;
          }

          .modal-header {
            flex-direction: column;
            align-items: flex-start;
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

          .favorite-btn {
            width: 32px;
            height: 32px;
            top: 44px;
          }

          .auth-modal {
            padding: 24px 20px;
            margin: 10px;
          }

          .auth-modal-header h2 {
            font-size: 20px;
          }
        }

        @media (max-width: 360px) {
          .grid {
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }

          .favorite-btn {
            width: 28px;
            height: 28px;
            top: 40px;
          }

          .favorite-btn svg {
            width: 14px;
            height: 14px;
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