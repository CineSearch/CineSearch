// mobile-ui.js - Gestione interfaccia mobile
let currentMobileSection = 'home';

function initMobileUI() {
    initMobileHamburgerMenu();
    initMobileSearch();
    initMobileBottomNav();
    if (typeof initMobilePlayerControls === 'function') initMobilePlayerControls();
    updateMobileFavCount();
}
function initMobileHamburgerMenu() {
    const menuBtn = document.getElementById('mobile-menu-btn');
    const sidebar = document.getElementById('mobile-sidebar');
    const closeBtn = document.getElementById('close-sidebar');
    const setMenuOpen = isOpen => {
        if (sidebar) sidebar.classList.toggle('active', isOpen);
        const backdrop = document.getElementById('sidebar-backdrop');
        if (backdrop) backdrop.classList.toggle('active', isOpen);
        if (menuBtn) {
            menuBtn.setAttribute('aria-expanded', String(isOpen));
            menuBtn.setAttribute('aria-label', isOpen ? 'Chiudi menu' : 'Apri menu');
        }
    };
    if (menuBtn && sidebar) menuBtn.addEventListener('click', () => setMenuOpen(!sidebar.classList.contains('active')));
    if (closeBtn && sidebar) closeBtn.addEventListener('click', () => setMenuOpen(false));
    document.addEventListener('click', e => {
        if (sidebar && menuBtn && !sidebar.contains(e.target) && !menuBtn.contains(e.target)) setMenuOpen(false);
    });
}
function initMobileSearch() {
    const input = document.getElementById('mobile-search');
    if (!input) return;
    input.addEventListener('input', debounce(handleMobileSearch, 500));
    input.addEventListener('keypress', e => { if (e.key === 'Enter') performMobileSearch(e.target.value); });
}
function initMobileBottomNav() {
    document.querySelectorAll('.bottom-nav-item').forEach(item => item.addEventListener('click', e => {
        if (e && e.preventDefault) e.preventDefault();
        document.querySelectorAll('.bottom-nav-item').forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');
    }));
    document.querySelectorAll('.mobile-nav .nav-item').forEach(item => item.addEventListener('click', e => {
        if (e && e.preventDefault) e.preventDefault();
    }));
}
function resetMobileViewState() {
    // Chiude i filtri e riporta a inizio pagina tutto ciò che scorre.
    ['mobile-movie-filter-toggle', 'mobile-tv-filter-toggle'].forEach(toggleId => {
        const toggle = document.getElementById(toggleId);
        const panel = document.getElementById(toggleId.replace('-filter-toggle', '-filters'));
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
        if (panel) panel.hidden = true;
    });
    window.scrollTo(0, 0);
    document.querySelectorAll('.mobile-carousel-container, .season-pills').forEach(el => { el.scrollLeft = 0; });
}
function showMobileSection(sectionId) {
    resetMobileViewState();
    document.querySelectorAll('.mobile-section').forEach(section => section.classList.remove('active'));
    const section = document.getElementById(sectionId);
    if (section) {
        section.classList.add('active');
        currentMobileSection = sectionId.replace('mobile-', '');
    }
    const sidebar = document.getElementById('mobile-sidebar');
    if (sidebar) sidebar.classList.remove('active');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.classList.remove('active');
    updateBottomNav(sectionId.replace('mobile-', ''));
}
function updateBottomNav(section) {
    document.querySelectorAll('.bottom-nav-item').forEach(item => item.classList.remove('active'));
    const map = {home:'showHomeMobile', allMovies:'showAllMoviesMobile', allTV:'showAllTVMobile', preferiti:'showPreferitiMobile', categories:'showCategoriesMobile'};
    const fn = map[section];
    if (fn) document.querySelectorAll('.bottom-nav-item').forEach(item => {
        if ((item.getAttribute('onclick') || '').includes(fn)) item.classList.add('active');
    });
}
function showHomeMobile() { showMobileSection('mobile-home'); }
function hasTMDBKey() {
    if (typeof API_KEY !== 'undefined' && API_KEY) return true;
    showMobileError('Chiave TMDB mancante: inserisci la tua API key TMDB in mobile-api.js per caricare i contenuti.');
    return false;
}
function showAllMoviesMobile() { showMobileSection('mobile-allMovies'); if (hasTMDBKey() && typeof loadMoviesMobile === 'function') loadMoviesMobile(1); }
function showAllTVMobile() { showMobileSection('mobile-allTV'); if (hasTMDBKey() && typeof loadTVMobile === 'function') loadTVMobile(1); }
function showCategoriesMobile() { showMobileSection('mobile-categories'); if (typeof loadCategoriesMobile === 'function') loadCategoriesMobile(); }
function showPreferitiMobile() { showMobileSection('mobile-preferiti'); if (hasTMDBKey() && typeof loadPreferitiMobile === 'function') loadPreferitiMobile(); }
function showCategoryContentMobile(category) {
    if (!category) return;
    mobileCategoryId = category.id;
    mobileCategoryName = category.name || '';
    showMobileSection('mobile-category-results');
    const title = document.getElementById('mobile-category-title');
    if (title) title.textContent = mobileCategoryName;
    if (typeof loadCategoryMovies === 'function') loadCategoryMovies(category.id);
}
function showMobileLoading(show, message = 'Caricamento...') {
    let loader = document.getElementById('mobile-loading');
    if (!loader && show) {
        loader = document.createElement('div');
        loader.id = 'mobile-loading';
        loader.className = 'mobile-loader';
        loader.setAttribute('role', 'status');
        loader.setAttribute('aria-live', 'polite');
        const ring = document.createElement('div');
        ring.className = 'mobile-loader-ring';
        const text = document.createElement('div');
        text.className = 'mobile-loader-text';
        loader.appendChild(ring);
        loader.appendChild(text);
        document.body.appendChild(loader);
    }
    if (!loader) return;
    loader.style.display = show ? 'flex' : 'none';
    const text = loader.querySelector('.mobile-loader-text');
    if (text) text.textContent = message;
}
function showMobileError(message) {
    let box = document.getElementById('mobile-error');
    if (!box) {
        box = document.createElement('div');
        box.id = 'mobile-error';
        box.className = 'mobile-toast';
        box.setAttribute('role', 'alert');
        const heading = document.createElement('strong');
        heading.textContent = 'Attenzione';
        const text = document.createElement('p');
        box.appendChild(heading);
        box.appendChild(text);
        box.addEventListener('click', () => box.remove());
        document.body.appendChild(box);
    }
    const text = box.querySelector('p');
    if (text) text.textContent = String(message || 'Si è verificato un errore.');
    clearTimeout(box._hideTimer);
    box._hideTimer = setTimeout(() => box.remove(), 6000);
}
function debounce(func, wait) {
    let timeout;
    return function(...args) { clearTimeout(timeout); timeout = setTimeout(() => func(...args), wait); };
}
function formatTime(seconds) {
    return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
}
