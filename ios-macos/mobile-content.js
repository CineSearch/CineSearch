// mobile-content.js - Gestione contenuti (film, serie, categorie, preferiti)

// ============ VARIABILI CONTENUTI ============
let mobileMoviePage = 1;
let mobileTVPage = 1;
let mobileCategoryPage = 1;
let mobileCategoryId = null;
let mobileCategoryName = '';
let currentMovieMinYear = null;
let currentMovieMaxYear = null;
let currentMovieGenre = null;
let currentMovieRating = null;
let currentTVMinYear = null;
let currentTVMaxYear = null;
let currentTVGenre = null;
let currentTVRating = null;
let mobileSearchRequestId = 0;
let mobileFavoritesRequestId = 0;
let mobileMovieRequestId = 0;
let mobileTVRequestId = 0;

// ============ UTILITY UI CONTENUTI ============
function setMobileEmptyState(grid, iconClass, message) {
    if (!grid) return;
    grid.innerHTML = '';
    const state = document.createElement('div');
    state.className = 'empty-state';
    const icon = document.createElement('i');
    icon.className = iconClass;
    const text = document.createElement('p');
    text.textContent = message;
    state.appendChild(icon);
    state.appendChild(text);
    grid.appendChild(state);
}

function setMobileGridError(grid, message) {
    setMobileEmptyState(grid, 'fas fa-triangle-exclamation', message);
}

function renderPreferitiEmpty(container, title, hint) {
    if (!container) return;
    container.replaceChildren();
    const state = document.createElement('div');
    state.className = 'empty-state';
    const icon = document.createElement('i');
    icon.className = 'fas fa-star';
    icon.setAttribute('aria-hidden', 'true');
    const heading = document.createElement('p');
    heading.className = 'empty-title';
    heading.textContent = title;
    const text = document.createElement('p');
    text.textContent = hint;
    state.append(icon, heading, text);
    container.appendChild(state);
}

function appendDiscoveryParams(params, filters) {
    if (filters.minYear !== null && filters.minYear !== undefined) params[filters.minDateParam + '.gte'] = `${filters.minYear}-01-01`;
    if (filters.maxYear !== null && filters.maxYear !== undefined) params[filters.minDateParam + '.lte'] = `${filters.maxYear}-12-31`;
    if (filters.genre) params.with_genres = filters.genre;
    if (filters.rating !== null && filters.rating !== undefined) {
        // Valutazione esatta: 5 significa da 5.0 a 5.99, non 5 o più.
        const min = Number(filters.rating);
        params['vote_average.gte'] = min;
        params['vote_average.lte'] = (min + 0.99).toFixed(2);
    }
}

function buildDiscoveryParams(page, filters) {
    const params = { sort_by: 'popularity.desc', page: String(page) };
    appendDiscoveryParams(params, filters);
    return params;
}

// ============ FILM ============
async function loadMoviesMobile(page = 1) {
    const grid = document.getElementById('mobile-allMovies-grid');
    if (!grid) return;
    const requestId = ++mobileMovieRequestId;
    const requestedPage = Math.min(500, Math.max(1, Number(page) || 1));
    const filters = {
        minYear: currentMovieMinYear,
        maxYear: currentMovieMaxYear,
        genre: currentMovieGenre,
        rating: currentMovieRating,
        minDateParam: 'primary_release_date'
    };
    mobileMoviePage = requestedPage;
    try {
        const data = await fetchTMDB('discover/movie', buildDiscoveryParams(requestedPage, filters));
        if (requestId !== mobileMovieRequestId) return;
        const totalPages = Math.min(500, Math.max(1, Number(data && data.total_pages) || 1));
        if (requestedPage > totalPages) return loadMoviesMobile(totalPages);
        const allMovies = Array.isArray(data && data.results) ? data.results : [];
        const availableMovies = await filterAvailableMobile(allMovies, 'movie');
        if (requestId !== mobileMovieRequestId) return;
        const movies = availableMovies.slice(0, ITEMS_PER_PAGE);
        grid.innerHTML = '';
        movies.forEach(movie => {
            movie.media_type = 'movie';
            grid.appendChild(createMobileCard(movie));
        });
        if (movies.length === 0) setMobileEmptyState(grid, 'fas fa-film', 'Nessun film trovato');
        updateMoviePaginationMobile(totalPages, Number(data && data.total_results) || 0);
    } catch (error) {
        if (requestId !== mobileMovieRequestId) return;
        console.error('Errore caricamento film mobile:', error);
        setMobileGridError(grid, 'Impossibile caricare i film. Riprova.');
        mobileMoviePage = requestedPage;
        updateMoviePaginationMobile(1, 0);
    }
}

function updateMoviePaginationMobile(totalPages, totalResults) {
    const prevBtn = document.getElementById('mobile-movie-prev');
    const nextBtn = document.getElementById('mobile-movie-next');
    const pageInfo = document.getElementById('mobile-movie-page');
    const pages = Math.max(1, Number(totalPages) || 1);
    if (prevBtn) prevBtn.disabled = mobileMoviePage <= 1;
    if (nextBtn) nextBtn.disabled = mobileMoviePage >= pages;
    if (pageInfo) pageInfo.textContent = `${mobileMoviePage} di ${pages}`;
}

function prevMoviePageMobile() {
    if (mobileMoviePage > 1) loadMoviesMobile(mobileMoviePage - 1);
}

function nextMoviePageMobile() {
    const nextBtn = document.getElementById('mobile-movie-next');
    if (!nextBtn || !nextBtn.disabled) loadMoviesMobile(mobileMoviePage + 1);
}

// ============ SERIE TV ============
async function loadTVMobile(page = 1) {
    const grid = document.getElementById('mobile-allTV-grid');
    if (!grid) return;
    const requestId = ++mobileTVRequestId;
    const requestedPage = Math.min(500, Math.max(1, Number(page) || 1));
    const filters = {
        minYear: currentTVMinYear,
        maxYear: currentTVMaxYear,
        genre: currentTVGenre,
        rating: currentTVRating,
        minDateParam: 'first_air_date'
    };
    mobileTVPage = requestedPage;
    try {
        const data = await fetchTMDB('discover/tv', buildDiscoveryParams(requestedPage, filters));
        if (requestId !== mobileTVRequestId) return;
        const totalPages = Math.min(500, Math.max(1, Number(data && data.total_pages) || 1));
        if (requestedPage > totalPages) return loadTVMobile(totalPages);
        const allSeries = Array.isArray(data && data.results) ? data.results : [];
        const availableSeries = await filterAvailableMobile(allSeries, 'tv');
        if (requestId !== mobileTVRequestId) return;
        const tvSeries = availableSeries.slice(0, ITEMS_PER_PAGE);
        grid.innerHTML = '';
        tvSeries.forEach(tv => {
            tv.media_type = 'tv';
            grid.appendChild(createMobileCard(tv));
        });
        if (tvSeries.length === 0) setMobileEmptyState(grid, 'fas fa-tv', 'Nessuna serie TV trovata');
        updateTVPaginationMobile(totalPages, Number(data && data.total_results) || 0);
    } catch (error) {
        if (requestId !== mobileTVRequestId) return;
        console.error('Errore caricamento serie TV mobile:', error);
        setMobileGridError(grid, 'Impossibile caricare le serie TV. Riprova.');
        mobileTVPage = requestedPage;
        updateTVPaginationMobile(1, 0);
    }
}

function updateTVPaginationMobile(totalPages, totalResults) {
    const prevBtn = document.getElementById('mobile-tv-prev');
    const nextBtn = document.getElementById('mobile-tv-next');
    const pageInfo = document.getElementById('mobile-tv-page');
    const pages = Math.max(1, Number(totalPages) || 1);
    if (prevBtn) prevBtn.disabled = mobileTVPage <= 1;
    if (nextBtn) nextBtn.disabled = mobileTVPage >= pages;
    if (pageInfo) pageInfo.textContent = `${mobileTVPage} di ${pages}`;
}

function prevTVPageMobile() {
    if (mobileTVPage > 1) loadTVMobile(mobileTVPage - 1);
}

function nextTVPageMobile() {
    const nextBtn = document.getElementById('mobile-tv-next');
    if (!nextBtn || !nextBtn.disabled) loadTVMobile(mobileTVPage + 1);
}

// ============ CATEGORIE ============
function loadCategoriesMobile() {
    const grid = document.getElementById('mobile-categories-grid');
    if (!grid) return;
    grid.innerHTML = '';
    (Array.isArray(categories) ? categories : []).forEach(category => {
        grid.appendChild(createCategoryCard(category));
    });
}

// ============ PREFERITI ============
async function loadPreferitiMobile() {
    const container = document.getElementById('mobile-preferiti-list');
    const emptyState = document.getElementById('mobile-empty-preferiti');
    if (!container) return;

    const requestId = ++mobileFavoritesRequestId;
    let favorites;
    try {
        favorites = getPreferiti();
    } catch (error) {
        console.error('Errore lettura preferiti mobile:', error);
        favorites = [];
    }
    favorites = Array.isArray(favorites) ? favorites : [];
    container.innerHTML = '';
    if (favorites.length === 0) {
        renderPreferitiEmpty(container, 'Nessun preferito ancora', 'Tocca la stella su una card per salvarla qui.');
        return;
    }
    setMobileEmptyState(container, 'fas fa-spinner fa-spin', 'Caricamento preferiti...');

    // Il pulsante stella della card rimuove/riaggiunge il preferito; non aggiungere un cestino.
    const loaded = await Promise.all(favorites.map(async itemId => {
        const [mediaType, tmdbId] = String(itemId).split('-');
        if (!['movie', 'tv'].includes(mediaType) || !tmdbId) return null;
        try {
            const item = await fetchTMDB(`${mediaType}/${encodeURIComponent(tmdbId)}`);
            if (!item || !item.id) return null;
            item.media_type = mediaType;
            return item;
        } catch (error) {
            console.error(`Errore caricamento preferito ${itemId}:`, error);
            return null;
        }
    }));
    if (requestId !== mobileFavoritesRequestId) return;
    const items = loaded.filter(Boolean);
    container.replaceChildren();
    items.forEach(item => container.appendChild(createMobileCard(item, { removable: true })));
    if (items.length === 0) {
        setMobileEmptyState(container, 'fas fa-star', 'Impossibile caricare i preferiti. Riprova.');
    }
}

// ============ RICERCA ============
function handleMobileSearch(e) {
    const query = String(e && e.target && e.target.value || '').trim();
    if (query.length < 2) {
        mobileSearchRequestId++;
        if (typeof currentMobileSection !== 'undefined' && currentMobileSection === 'results') showHomeMobile();
        return;
    }
    performMobileSearch(query);
}

async function performMobileSearch(query) {
    const normalizedQuery = String(query || '').trim();
    if (normalizedQuery.length < 2) {
        mobileSearchRequestId++;
        if (typeof currentMobileSection !== 'undefined' && currentMobileSection === 'results') showHomeMobile();
        return;
    }
    const requestId = ++mobileSearchRequestId;
    try {
        showMobileSection('mobile-results');
        const data = await fetchTMDB('search/multi', {
            query: normalizedQuery,
            include_adult: false
        });
        if (requestId !== mobileSearchRequestId) return;
        const grid = document.getElementById('mobile-results-grid');
        if (!grid) return;
        const results = Array.isArray(data && data.results) ? data.results : [];
        const filteredResults = results.filter(item => item && item.media_type !== 'person' && item.poster_path);
        const availableResults = await filterAvailableMobile(filteredResults);
        if (requestId !== mobileSearchRequestId) return;
        grid.innerHTML = '';
        if (availableResults.length === 0) {
            // Se i risultati esistono ma non sono nel catalogo, il messaggio lo dice.
            const message = filteredResults.length > 0
                ? `Nessun titolo disponibile per "${normalizedQuery}"`
                : `Nessun risultato trovato per "${normalizedQuery}"`;
            setMobileEmptyState(grid, 'fas fa-search', message);
            return;
        }
        availableResults.slice(0, 20).forEach(item => {
            item.media_type = item.media_type || (item.title ? 'movie' : 'tv');
            grid.appendChild(createMobileCard(item));
        });
    } catch (error) {
        if (requestId !== mobileSearchRequestId) return;
        console.error('Errore ricerca mobile:', error);
        const grid = document.getElementById('mobile-results-grid');
        if (grid) setMobileGridError(grid, 'Errore durante la ricerca. Riprova.');
        if (typeof showMobileLoading === 'function') showMobileLoading(false);
        if (typeof showMobileError === 'function') showMobileError('Errore durante la ricerca');
    }
}

// ============ FILTRI MOBILI ============
function toggleMobileFilters(toggleId, panelId) {
    const toggle = document.getElementById(toggleId);
    const panel = document.getElementById(panelId);
    if (!toggle || !panel) return;
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!isOpen));
    panel.hidden = isOpen;
}

function validateMobileFilters(prefix) {
    const minInput = document.getElementById(`mobile-${prefix}-min-year`);
    const maxInput = document.getElementById(`mobile-${prefix}-max-year`);
    const minRaw = minInput ? String(minInput.value).trim() : '';
    const maxRaw = maxInput ? String(maxInput.value).trim() : '';
    const minYear = minRaw ? Number(minRaw) : null;
    const maxYear = maxRaw ? Number(maxRaw) : null;
    const maxAllowedYear = new Date().getFullYear() + 5;
    const validYear = year => year === null || (Number.isInteger(year) && year >= 1888 && year <= maxAllowedYear);

    if (!validYear(minYear) || !validYear(maxYear)) {
        showMobileError(`Inserisci un anno valido (1888 - ${maxAllowedYear})`);
        return null;
    }
    if (minYear !== null && maxYear !== null && minYear > maxYear) {
        showMobileError("L'anno 'Da' non può essere maggiore dell'anno 'A'");
        return null;
    }
    const genreInput = document.getElementById(`mobile-${prefix}-genre`);
    const ratingInput = document.getElementById(`mobile-${prefix}-rating`);
    const genreRaw = genreInput ? String(genreInput.value).trim() : '';
    const ratingRaw = ratingInput ? String(ratingInput.value).trim() : '';
    const genre = genreRaw && /^\d+$/.test(genreRaw) && Number(genreRaw) > 0 ? genreRaw : null;
    const ratingValue = ratingRaw ? Number(ratingRaw) : null;
    if (ratingValue !== null && (!Number.isFinite(ratingValue) || ratingValue < 0 || ratingValue > 10)) {
        showMobileError('Inserisci una valutazione tra 0 e 10');
        return null;
    }
    return { minYear, maxYear, genre, rating: ratingValue === null ? null : String(ratingValue) };
}

function applyMovieFilterMobile() {
    const filters = validateMobileFilters('movie');
    if (!filters) return;
    currentMovieMinYear = filters.minYear;
    currentMovieMaxYear = filters.maxYear;
    currentMovieGenre = filters.genre;
    currentMovieRating = filters.rating;
    loadMoviesMobile(1);
}

function resetMovieFilterMobile() {
    ['min-year', 'max-year', 'genre', 'rating'].forEach(name => {
        const input = document.getElementById(`mobile-movie-${name}`);
        if (input) input.value = '';
    });
    currentMovieMinYear = currentMovieMaxYear = currentMovieGenre = currentMovieRating = null;
    loadMoviesMobile(1);
}

function applyTVFilterMobile() {
    const filters = validateMobileFilters('tv');
    if (!filters) return;
    currentTVMinYear = filters.minYear;
    currentTVMaxYear = filters.maxYear;
    currentTVGenre = filters.genre;
    currentTVRating = filters.rating;
    loadTVMobile(1);
}

function resetTVFilterMobile() {
    ['min-year', 'max-year', 'genre', 'rating'].forEach(name => {
        const input = document.getElementById(`mobile-tv-${name}`);
        if (input) input.value = '';
    });
    currentTVMinYear = currentTVMaxYear = currentTVGenre = currentTVRating = null;
    loadTVMobile(1);
}
