// mobile-ui.js - Gestione interfaccia mobile
let currentMobileSection = 'home';

function initMobileUI() {
    initDeviceProfile();
    initMobileHamburgerMenu();
    initMobileSearch();
    initMobileBottomNav();
    initMobileHeaderHeight();
    initCarouselDrag();
    initCarouselArrows();
    initPlayerScrollLock();
    initHolidayEffectsToggle();
    if (typeof initMobilePlayerControls === 'function') initMobilePlayerControls();
    updateMobileFavCount();
}
// Riconosce il tipo di dispositivo e lo scrive su <html> (data-device / data-input).
// Il CSS usa data-device="tv" per l'interfaccia da salotto: molte Smart TV dichiarano
// solo 1280 o 960 pixel CSS, quindi la misura da sola non basta a riconoscerle.
const TV_USER_AGENT = /smart-?tv|smarttv|tizen|web0s|webos|netcast|hbbtv|bravia|aquos|viera|philips|hisense|vidaa|roku|appletv|aft[bmst]|android tv|google ?tv|crkey|googletv|pov_tv|opera tv|dlnatv/i;
function detectDeviceProfile() {
    const ua = navigator.userAgent || '';
    const coarse = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
    const noHover = window.matchMedia && window.matchMedia('(hover:none)').matches;
    const width = window.innerWidth || document.documentElement.clientWidth || 0;
    // Solo l'user agent riconosce una TV: un PC senza mouse risponde anch'esso a
    // (hover:none), quindi la sola assenza di puntatore non basta come prova.
    const isTV = TV_USER_AGENT.test(ua);
    if (isTV) return { device: 'tv', input: 'remote' };
    if (coarse || noHover) return { device: width >= 640 ? 'tablet' : 'phone', input: 'touch' };
    return { device: width >= 1024 ? 'desktop' : (width >= 640 ? 'tablet' : 'phone'), input: 'pointer' };
}
function initDeviceProfile() {
    const root = document.documentElement;
    const profile = detectDeviceProfile();
    root.setAttribute('data-device', profile.device);
    root.setAttribute('data-input', profile.input);
}
// Le file della home scorrono da destra verso sinistra. Sul telefono basta il dito
// (scorrimento nativo); con il mouse serve il trascinamento, altrimenti la fila
// resta ferma perché la rotella scorre la pagina in verticale.
// Nota: niente setPointerCapture, altrimenti il click della scheda finirebbe sulla
// fila e le schede non si aprirebbero più col mouse.
function initCarouselDrag() {
    document.querySelectorAll('.mobile-carousel-container').forEach(box => {
        if (box.dataset.dragReady === '1') return;
        box.dataset.dragReady = '1';
        let startX = 0, startScroll = 0, moved = false;
        box.addEventListener('pointerdown', e => {
            if (e.pointerType === 'touch' || e.button !== 0) return;
            startX = e.clientX;
            startScroll = box.scrollLeft;
            moved = false;
            const onMove = ev => {
                const dx = ev.clientX - startX;
                if (!moved && Math.abs(dx) > 4) {
                    moved = true;
                    box.classList.add('is-dragging');
                }
                if (moved) box.scrollLeft = startScroll - dx;
            };
            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
                box.classList.remove('is-dragging');
                if (!moved) return;
                // Il click che chiude il trascinamento non deve aprire la scheda.
                const kill = ev => { ev.stopPropagation(); ev.preventDefault(); };
                box.addEventListener('click', kill, true);
                setTimeout(() => box.removeEventListener('click', kill, true), 300);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
        });
        box.addEventListener('dragstart', e => e.preventDefault());
        // Rotella del mouse: sulla fila scorre le schede di lato. Quando la fila è
        // arrivata in fondo la rotella torna a scorrere la pagina, così non resta
        // mai bloccata.
        let wheelTimer = null;
        box.addEventListener('wheel', e => {
            if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;   // trackpad orizzontale: nativo
            const max = box.scrollWidth - box.clientWidth;
            if (max <= 4) return;
            if (e.deltaY > 0 && box.scrollLeft >= max - 1) return;
            if (e.deltaY < 0 && box.scrollLeft <= 1) return;
            e.preventDefault();
            box.classList.add('is-wheeling');
            box.scrollLeft += e.deltaY;
            clearTimeout(wheelTimer);
            wheelTimer = setTimeout(() => box.classList.remove('is-wheeling'), 160);
        }, { passive: false });
    });
}
// Con il player aperto la pagina sotto non deve scorrere: altrimenti si vedono due
// barre di scorrimento (quella del player e quella della pagina). La classe sta su
// <html> e si accende da sola quando il player prende la classe "active".
// Bloccare la pagina ne azzera la posizione, quindi la si ricorda PRIMA: quando il
// player si apre la sezione sotto viene nascosta e la pagina si accorcia subito, così
// leggere scrollY in quel momento darebbe zero. Si tiene l'ultima posizione buona
// letta mentre si scorre, e la si rimette alla chiusura.
function initPlayerScrollLock() {
    const player = document.getElementById('mobile-player');
    if (!player) return;
    let lastY = window.scrollY || document.documentElement.scrollTop || 0;
    let savedY = 0;
    let locked = false;
    const remember = () => {
        if (!locked) lastY = window.scrollY || document.documentElement.scrollTop || 0;
    };
    window.addEventListener('scroll', remember, { passive: true });
    // Prima di aprire un film c'è sempre un tocco o un tasto: lì la pagina non è
    // ancora stata accorciata, quindi la posizione letta è quella giusta.
    document.addEventListener('pointerdown', remember, true);
    document.addEventListener('keydown', remember, true);
    document.addEventListener('click', remember, true);
    const apply = () => {
        const open = player.classList.contains('active');
        if (open && !locked) {
            savedY = Math.max(lastY, window.scrollY || 0);
            locked = true;
            document.documentElement.classList.add('cs-player-open');
        } else if (!open && locked) {
            locked = false;
            document.documentElement.classList.remove('cs-player-open');
            window.scrollTo(0, savedY);
            // se il layout si assesta un attimo dopo, rimetto la posizione una volta sola
            requestAnimationFrame(() => {
                if (Math.abs((window.scrollY || 0) - savedY) > 2) window.scrollTo(0, savedY);
            });
        }
    };
    apply();
    if (typeof MutationObserver === 'function') {
        new MutationObserver(apply).observe(player, { attributes: true, attributeFilter: ['class'] });
    }
}
// Frecce per scorrere le file con il mouse (e col telecomando). Su telefono e tablet
// non si vedono: lì basta il dito. Ogni freccia si spegne quando non c'è più nulla
// da scorrere in quella direzione.
function initCarouselArrows() {
    document.querySelectorAll('.mobile-carousel-container').forEach(box => {
        if (box.dataset.arrowsReady === '1' || !box.parentNode) return;
        box.dataset.arrowsReady = '1';
        const row = document.createElement('div');
        row.className = 'cs-row';
        box.parentNode.insertBefore(row, box);
        row.appendChild(box);
        const makeButton = (direction, label) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cs-row-btn ' + direction;
            btn.setAttribute('aria-label', label);
            btn.innerHTML = '<i class="fas fa-chevron-' + (direction === 'prev' ? 'left' : 'right') + '" aria-hidden="true"></i>';
            btn.addEventListener('click', () => {
                const step = Math.max(240, Math.round(box.clientWidth * 0.8));
                box.scrollBy({ left: direction === 'prev' ? -step : step, behavior: 'smooth' });
            });
            row.appendChild(btn);
            return btn;
        };
        const prev = makeButton('prev', 'Scorri la fila a sinistra');
        const next = makeButton('next', 'Scorri la fila a destra');
        const sync = () => {
            const max = box.scrollWidth - box.clientWidth;
            row.classList.toggle('no-scroll', max <= 4);
            prev.disabled = box.scrollLeft <= 2;
            next.disabled = max <= 4 || box.scrollLeft >= max - 2;
        };
        box.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', sync);
        if (typeof ResizeObserver === 'function') {
            new ResizeObserver(sync).observe(box);
            if (box.firstElementChild) new ResizeObserver(sync).observe(box.firstElementChild);
        }
        sync();
    });
}
// L'intestazione cambia altezza (due righe su telefono, una su PC): il contenuto
// sotto si sposta della misura reale, non di un valore fisso.
function syncMobileHeaderHeight() {
    const header = document.getElementById('mobile-header');
    if (!header) return;
    const height = Math.round(header.getBoundingClientRect().height);
    if (height > 0) document.documentElement.style.setProperty('--cs-header-h', height + 'px');
}
function initMobileHeaderHeight() {
    syncMobileHeaderHeight();
    window.addEventListener('resize', syncMobileHeaderHeight);
    window.addEventListener('orientationchange', () => setTimeout(syncMobileHeaderHeight, 150));
    // Sui browser mobili la barra degli indirizzi che si ritrae cambia l'altezza visibile:
    // senza questo il contenuto resta spostato dopo lo scorrimento.
    if (window.visualViewport) window.visualViewport.addEventListener('resize', syncMobileHeaderHeight);
    const header = document.getElementById('mobile-header');
    if (header && typeof ResizeObserver === 'function') new ResizeObserver(syncMobileHeaderHeight).observe(header);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncMobileHeaderHeight).catch(() => {});
}
// Effetti delle feste: interruttore nel menu, scelta ricordata nel browser
const HOLIDAY_EFFECTS_KEY = 'cinesearch:holidayEffects';
function holidayEffectsEnabled() {
    try { return localStorage.getItem(HOLIDAY_EFFECTS_KEY) !== 'off'; } catch (e) { return true; }
}
function applyHolidayEffects(enabled) {
    document.documentElement.classList.toggle('holiday-effects-off', !enabled);
    const toggle = document.getElementById('holiday-effects-toggle');
    if (toggle) toggle.checked = enabled;
    // La preferenza va salvata prima: applyHolidayTheme la rilegge per decidere se applicare i colori.
    try { localStorage.setItem(HOLIDAY_EFFECTS_KEY, enabled ? 'on' : 'off'); } catch (e) { /* storage non disponibile */ }
    // Spegnendo le feste torna anche il tema normale (viola), riaccendendo torna quello della festività.
    if (enabled) {
        if (typeof applyHolidayTheme === 'function' && window.currentHolidayTheme) applyHolidayTheme(window.currentHolidayTheme);
    } else if (typeof clearHolidayTheme === 'function') {
        clearHolidayTheme();
    }
}
function initHolidayEffectsToggle() {
    const toggle = document.getElementById('holiday-effects-toggle');
    if (!toggle) return;
    const enabled = holidayEffectsEnabled();
    toggle.checked = enabled;
    document.documentElement.classList.toggle('holiday-effects-off', !enabled);
    toggle.addEventListener('change', () => applyHolidayEffects(toggle.checked));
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
    const run = () => {
        const value = String(input.value || '').trim();
        if (value.length >= 2) performMobileSearch(value);
    };
    // Ricerca mentre si scrive: 300 ms dopo l'ultimo tasto, senza aspettare Invio.
    // handleMobileSearch azzera anche la ricerca quando si cancella il testo.
    const liveSearch = debounce(() => {
        if (typeof handleMobileSearch === 'function') handleMobileSearch({ target: input });
        else run();
    }, 300);
    input.addEventListener('input', liveSearch);
    input.addEventListener('compositionend', liveSearch);
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); run(); input.blur(); }
    });
    input.addEventListener('search', run);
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
