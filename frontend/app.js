// API Configuration
const API_BASE = 'http://localhost:8000/api/v1';

// State
let currentCategory = 'all';
let currentPage = 1;
let currentQuery = '';
let totalPages = 1;

// DOM Elements
const releaseGrid = document.getElementById('releaseGrid');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const errorMessage = document.getElementById('errorMessage');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const pageInfo = document.getElementById('pageInfo');
const filterBtns = document.querySelectorAll('.filter-btn');
const pagination = document.getElementById('pagination');
const menuToggle = document.getElementById('menuToggle');
const sidebar = document.querySelector('.sidebar');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadReleases();
    setupEventListeners();
    setupSidebar();
});

// Event Listeners
function setupEventListeners() {
    // Search
    searchBtn.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });

    // Filters
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentCategory = btn.dataset.category;
            currentPage = 1;
            loadReleases();
        });
    });

    // Pagination
    prevBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            loadReleases();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });

    nextBtn.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            loadReleases();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });
}

// Sidebar functionality
function setupSidebar() {
    // Mobile menu toggle
    if (menuToggle) {
        menuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('open');
            toggleOverlay();
        });
    }

    // Sidebar navigation
    document.querySelectorAll('.sidebar-nav li').forEach(item => {
        item.addEventListener('click', function(e) {
            // Remove active class from all items
            document.querySelectorAll('.sidebar-nav li').forEach(i => i.classList.remove('active'));
            // Add active to clicked item
            this.classList.add('active');
            
            // Close sidebar on mobile after selection
            if (window.innerWidth <= 768) {
                sidebar.classList.remove('open');
                removeOverlay();
            }
        });
    });

    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768) {
            if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
                sidebar.classList.remove('open');
                removeOverlay();
            }
        }
    });
}

// Overlay functions for mobile sidebar
function toggleOverlay() {
    let overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        document.body.appendChild(overlay);
        overlay.addEventListener('click', () => {
            sidebar.classList.remove('open');
            removeOverlay();
        });
    }
    overlay.classList.toggle('active');
}

function removeOverlay() {
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) {
        overlay.classList.remove('active');
    }
}

// Search Handler
function handleSearch() {
    currentQuery = searchInput.value.trim();
    currentPage = 1;
    loadReleases();
}

// Load Releases from API
async function loadReleases() {
    showLoading();
    console.log("Loading releases...");

    try {
        // 1. SET PAGE SIZE TO 12 (Fixes the 6-then-4 layout issue)
        const size = 12; 
        
        const params = new URLSearchParams({
            page: currentPage.toString(),
            pageSize: size.toString()
        });

        if (currentQuery) {
            params.append('query', currentQuery);
        }

        let combinedReleases = [];
        let maxPages = 1;

        // 2. LOGIC FOR "ALL" (FETCING BOTH)
        if (currentCategory === 'all') {
            // Fetch Local DB (Movies/Series) AND External API (Games) simultaneously
            const [localRes, gameRes] = await Promise.all([
                fetch(`${API_BASE}/releases?${params}`),
                fetch(`${API_BASE}/games?${params}`)
            ]);

            const localData = await localRes.json();
            const gameData = await gameRes.json();

            // Combine the arrays
            const movies = localData.releases || [];
            const games = gameData.releases || [];
            combinedReleases = [...movies, ...games];

            // Calculate max pages (take the higher number of the two sources)
            const localPages = localData.totalPages || 1;
            const gamePages = Math.ceil((gameData.total || 0) / size);
            maxPages = Math.max(localPages, gamePages);

        } 
        // 3. LOGIC FOR SPECIFIC CATEGORIES
        else {
            let endpoint = '/releases'; // Default to local DB
            
            if (currentCategory === 'game') {
                endpoint = '/games';    // Switch to RAWG
            } else {
                params.append('category', currentCategory);
            }

            const response = await fetch(`${API_BASE}${endpoint}?${params}`);
            const data = await response.json();
            
            combinedReleases = data.releases || [];
            
            if (data.total && data.pageSize) {
                maxPages = Math.ceil(data.total / data.pageSize);
            } else {
                maxPages = data.totalPages || 1;
            }
        }

        // 4. SORT MIXED RESULTS BY DATE (Soonest first)
        combinedReleases.sort((a, b) => {
            const dateA = new Date(a.release_date || a.releaseDate || '9999-12-31');
            const dateB = new Date(b.release_date || b.releaseDate || '9999-12-31');
            return dateA - dateB;
        });

        totalPages = maxPages;
        displayReleases(combinedReleases);
        updatePagination({ page: currentPage, totalPages: maxPages });

    } catch (err) {
        console.error(err);
        showError(err.message);
    }
}
// Display Releases
function displayReleases(releases) {
    hideLoading();
    hideError();

    if (releases.length === 0) {
        releaseGrid.innerHTML = `
            <div class="no-results" style="grid-column: 1 / -1;">
                <h3>No releases found</h3>
                <p>Try a different search or category</p>
            </div>
        `;
        pagination.style.display = 'none';
        return;
    }

    pagination.style.display = 'flex';

    releaseGrid.innerHTML = releases.map(release => createCard(release)).join('');
}

// Create Card HTML
function createCard(release) {
    const categoryEmoji = {
        film: '🎬',
        series: '📺',
        game: '🎮'
    };

    // === FIX 2: HANDLE SNAKE_CASE VS CAMELCASE ===
    // The backend sends "poster_url", JS code was looking for "posterUrl"
    const imageUrl = release.poster_url || release.posterUrl;
    const releaseDate = release.release_date || release.releaseDate;

    const poster = imageUrl
        ? `<img src="${imageUrl}" alt="${escapeHtml(release.title)}" loading="lazy">`
        : `<div class="no-poster">${categoryEmoji[release.category] || '🎬'}</div>`;

    const rating = release.popularity
        ? `<div class="rating">⭐ ${(release.popularity / 20).toFixed(1)}</div>` // Convert 100-scale to 5-star
        : '';

    const date = releaseDate
        ? formatDate(releaseDate)
        : 'TBA';

    const genres = release.genres && release.genres.length > 0
        ? release.genres.slice(0, 3).map(g => `<span class="genre-tag">${escapeHtml(g)}</span>`).join('')
        : '';

    return `
        <div class="release-card" onclick="openDetails(${release.id})">
            <div class="poster">
                ${poster}
                <span class="category-badge ${release.category}">${release.category}</span>
                ${rating}
            </div>
            <div class="info">
                <div class="title">${escapeHtml(release.title)}</div>
                <div class="date">📅 ${date}</div>
                ${release.summary ? `<div class="summary">${escapeHtml(release.summary)}</div>` : ''}
                ${genres ? `<div class="genres">${genres}</div>` : ''}
            </div>
        </div>
    `;
}

// Update Pagination
function updatePagination(data) {
    pageInfo.textContent = `Page ${data.page} of ${data.totalPages}`;
    prevBtn.disabled = data.page <= 1;
    nextBtn.disabled = data.page >= data.totalPages;
}

// Open Details (optional - for future modal/page)
function openDetails(id) {
    console.log('Opening release:', id);
    // You could open a modal or navigate to detail page
    // window.location.href = `/release.html?id=${id}`;
}

// Utility Functions
function showLoading() {
    loading.style.display = 'block';
    releaseGrid.innerHTML = '';
    hideError();
}

function hideLoading() {
    loading.style.display = 'none';
}

function showError(message) {
    hideLoading();
    error.style.display = 'block';
    errorMessage.textContent = message;
    releaseGrid.innerHTML = '';
}

function hideError() {
    error.style.display = 'none';
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}