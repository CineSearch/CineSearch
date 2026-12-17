// mobile-main.js - File principale che collega tutto

document.addEventListener('DOMContentLoaded', function() {
    initMobileUI();
    cleanupExpiredStorage();
    // La navigazione si inizializza subito; i dati vengono caricati in background.
    loadMobileHomeData();
    loadHolidayMobile();
    const style = document.createElement('style');
    style.textContent = '@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}';
    document.head.appendChild(style);
});

document.addEventListener('keydown', function(e) {
    const focused = document.activeElement;
    if (focused && focused.classList && focused.classList.contains('mobile-card') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        focused.click();
    }
    if (e.key === 'Escape' && currentMobileSection === 'player') closePlayerMobile();
});

// API globali usate dai gestori inline già presenti nel markup originale.
window.showHomeMobile = showHomeMobile;
window.showAllMoviesMobile = showAllMoviesMobile;
window.showAllTVMobile = showAllTVMobile;
window.showCategoriesMobile = showCategoriesMobile;
window.showPreferitiMobile = showPreferitiMobile;
window.showCategoryContentMobile = showCategoryContentMobile;
window.openMobilePlayer = openMobilePlayer;
window.playItemMobile = playItemMobile;
window.toggleFavoriteMobile = toggleFavoriteMobile;
window.closePlayerMobile = closePlayerMobile;
window.openInExternalPlayer = openInExternalPlayer;
window.prevMoviePageMobile = prevMoviePageMobile;
window.nextMoviePageMobile = nextMoviePageMobile;
window.prevTVPageMobile = prevTVPageMobile;
window.nextTVPageMobile = nextTVPageMobile;
window.applyMovieFilterMobile = applyMovieFilterMobile;
window.applyTVFilterMobile = applyTVFilterMobile;

// Rimuove i badge di disponibilità (es. "disponibilità non verificata") ovunque compaiano,
// anche in elementi generati da codice non presente in questo progetto.
const AVAILABILITY_TEXT = /disponibilit[àa]\s+non\s+verificata/i;
function removeAvailabilityBadges(root = document.body) {
    if (!root) return;
    root.querySelectorAll('.mobile-availability-status').forEach(el => el.remove());
    const candidates = root.querySelectorAll('div, span, p, small, em');
    candidates.forEach(el => {
        if (!el.isConnected || !AVAILABILITY_TEXT.test(el.textContent || '')) return;
        // Rimuove solo l'elemento più interno che contiene il testo, non la card che lo ospita.
        const hasMatchingChild = Array.from(el.children).some(child => AVAILABILITY_TEXT.test(child.textContent || ''));
        if (!hasMatchingChild) el.remove();
    });
}
document.addEventListener('DOMContentLoaded', () => {
    removeAvailabilityBadges();
    new MutationObserver(() => removeAvailabilityBadges()).observe(document.body, { childList: true, subtree: true });
});

// ============ PER LE FESTE ============
// Festività principali: data fissa e parola chiave TMDB da cercare.
const HOLIDAYS = [
    { name: 'Capodanno', emoji: '🎆', month: 1, day: 1, keyword: 'new year', theme: { main: '#a67c00', light: '#ffe08a', soft: 'rgba(166,124,0,.16)', heroA: '#4f3b06', heroB: '#33270a', btnA: '#c49a1a', btnB: '#7d6008' } },
    { name: 'San Valentino', emoji: '💘', month: 2, day: 14, keyword: 'valentine', theme: { main: '#c2185b', light: '#ffa6c9', soft: 'rgba(194,24,91,.16)', heroA: '#6e0f35', heroB: '#4a0c24', btnA: '#d81b60', btnB: '#8e1247' } },
    { name: 'Halloween', emoji: '🎃', month: 10, day: 31, keyword: 'halloween', theme: { main: '#d9661a', light: '#ffc08a', soft: 'rgba(217,102,26,.16)', heroA: '#5a2a0b', heroB: '#3a1c0a', btnA: '#e07a2c', btnB: '#a4501a' } },
    { name: 'Natale', emoji: '🎄', month: 12, day: 25, keyword: 'christmas', theme: { main: '#b3261e', light: '#ffb4a9', soft: 'rgba(179,38,30,.16)', heroA: '#5c1310', heroB: '#3b0d0b', btnA: '#c8302a', btnB: '#8a1d18' } }
];

function nextHolidayMobile(now = new Date()) {
    const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    let best = null;
    HOLIDAYS.forEach(holiday => {
        [now.getFullYear(), now.getFullYear() + 1].forEach(year => {
            const days = Math.round((Date.UTC(year, holiday.month - 1, holiday.day) - todayUTC) / 86400000);
            if (days >= 0 && (!best || days < best.days)) best = { ...holiday, days };
        });
    });
    return best;
}

async function loadHolidayMobile() {
    const holiday = nextHolidayMobile();
    const title = document.querySelector('#mobile-holiday-title h2');
    const container = document.getElementById('mobile-holiday-container');
    if (!holiday || !title || !container) return;
    const when = holiday.days === 0 ? 'oggi' : `tra ${holiday.days} ${holiday.days === 1 ? 'giorno' : 'giorni'}`;
    title.textContent = `${holiday.emoji} ${holiday.name} · ${when}`;
    applyHolidayTheme(holiday.theme);
    applyHolidayDecor(holiday.name);
    try {
        const keywords = await fetchTMDB('search/keyword', { query: holiday.keyword });
        const keywordId = keywords && Array.isArray(keywords.results) && keywords.results[0] && keywords.results[0].id;
        if (!keywordId) throw new Error(`Parola chiave non trovata: ${holiday.keyword}`);
        const data = await fetchTMDB('discover/movie', {
            with_keywords: keywordId,
            sort_by: 'popularity.desc',
            'vote_count.gte': 50
        });
        const found = (data && Array.isArray(data.results) ? data.results : []).map(movie => ({ ...movie, media_type: 'movie' }));
        const movies = (await filterAvailableMobile(found, 'movie')).slice(0, 10);
        if (movies.length === 0) throw new Error('Nessun film trovato');
        populateMobileCarousel('mobile-holiday-carousel', movies);
    } catch (error) {
        console.error('Errore sezione feste:', error);
        container.hidden = true;
    }
}

// Adatta i colori dell'app alla festività: senza tema restano i valori predefiniti del CSS.
const HOLIDAY_THEME_PROPS = ['--cs-violet', '--cs-violet-light', '--cs-violet-soft',
    '--hol-hero-a', '--hol-hero-b', '--hol-btn-a', '--hol-btn-b',
    '--cs-main-rgb', '--cs-violet-rgb'];

// Toglie il tema della festività: tornano i colori normali definiti in :root.
function clearHolidayTheme() {
    const root = document.documentElement.style;
    HOLIDAY_THEME_PROPS.forEach(prop => root.removeProperty(prop));
}

function applyHolidayTheme(theme) {
    if (!theme) return;
    window.currentHolidayTheme = theme;
    // Se nel menu sono disattivati gli effetti delle feste, resta il tema normale.
    if (typeof holidayEffectsEnabled === 'function' && !holidayEffectsEnabled()) {
        clearHolidayTheme();
        return;
    }
    const root = document.documentElement.style;
    root.setProperty('--cs-violet', theme.main);
    root.setProperty('--cs-violet-light', theme.light);
    root.setProperty('--cs-violet-soft', theme.soft);
    root.setProperty('--hol-hero-a', theme.heroA);
    root.setProperty('--hol-hero-b', theme.heroB);
    root.setProperty('--hol-btn-a', theme.btnA);
    root.setProperty('--hol-btn-b', theme.btnB);
    root.setProperty('--cs-main-rgb', hexToRgbTriplet(theme.main));
    root.setProperty('--cs-violet-rgb', hexToRgbTriplet(theme.light));
}
function hexToRgbTriplet(hex) {
    const n = parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

// Decorazioni della festività: particelle che cadono e un'icona sul logo.
const HOLIDAY_DECOR = {
    'Natale': { particle: '❄', count: 38, hat: true },
    'Halloween': { particle: '🦇', count: 12, badge: '🎃' },
    'San Valentino': { particle: '❤', count: 16, badge: '💘' },
    'Capodanno': { particle: '✨', count: 22, badge: '🥳' }
};
const SANTA_HAT_SVG = '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 17C5 12 8 8 13 4c2-1.6 5-1.4 6 0.6 0.6 1.2-0.6 2.6-2 3.4-1.2 0.7-1.4 2.6 0.3 9z" fill="#c8302a"/><rect x="1" y="14.5" width="20" height="4.5" rx="2.2" fill="#ffffff"/><circle cx="20.5" cy="3" r="2.6" fill="#ffffff"/></svg>';

function applyHolidayDecor(holidayName) {
    document.querySelectorAll('.holiday-particles, .holiday-hat, .holiday-badge').forEach(el => el.remove());
    const decor = HOLIDAY_DECOR[holidayName];
    if (!decor) return;
    const logo = document.getElementById('mobile-logo');
    if (logo && decor.hat) {
        const hat = document.createElement('span');
        hat.className = 'holiday-hat';
        hat.innerHTML = SANTA_HAT_SVG;
        logo.appendChild(hat);
    }
    if (logo && decor.badge) {
        const badge = document.createElement('span');
        badge.className = 'holiday-badge';
        badge.textContent = decor.badge;
        badge.setAttribute('aria-hidden', 'true');
        logo.appendChild(badge);
    }
    const layer = document.createElement('div');
    layer.className = 'holiday-particles';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < decor.count; i++) {
        const piece = document.createElement('span');
        piece.textContent = decor.particle;
        piece.style.left = `${Math.random() * 100}%`;
        piece.style.fontSize = `${10 + Math.random() * 10}px`;
        piece.style.animationDuration = `${7 + Math.random() * 7}s`;
        piece.style.animationDelay = `${-Math.random() * 14}s`;
        layer.appendChild(piece);
    }
    document.body.appendChild(layer);
}
