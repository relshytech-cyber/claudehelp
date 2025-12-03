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

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadReleases();
    setupEventListeners();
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
        }
    });

    nextBtn.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            loadReleases();
        }
    });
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

    try {
        // Build URL with parameters
        const params = new URLSearchParams({
            page: currentPage.toString(),
            pageSize: '20'
        });

        if (currentCategory !== 'all') {
            params.append('category', currentCategory);
        }

        if (currentQuery) {
            params.append('query', currentQuery);
        }

        const response = await fetch(`${API_BASE}/releases?${params}`);

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        
        totalPages = data.totalPages;
        
        displayReleases(data.releases);
        updatePagination(data);

    } catch (err) {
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

    const poster = release.posterUrl
        ? `<img src="${release.posterUrl}" alt="${release.title}" loading="lazy">`
        : `<div class="no-poster">${categoryEmoji[release.category] || '🎬'}</div>`;

    const rating = release.rating
        ? `<div class="rating">⭐ ${release.rating.toFixed(1)}</div>`
        : '';

    const date = release.releaseDate
        ? formatDate(release.releaseDate)
        : 'TBA';

    const genres = release.genres.slice(0, 3)
        .map(g => `<span class="genre-tag">${g}</span>`)
        .join('');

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