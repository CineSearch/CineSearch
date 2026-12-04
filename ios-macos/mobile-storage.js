// mobile-storage.js - Gestione localStorage
function getPreferiti() {
    try {
        const raw = localStorage.getItem('preferiti');
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : [];
    } catch (_) { return []; }
}
function addPreferito(item) {
    const preferiti = getPreferiti();
    const id = `${item.media_type || (item.title ? 'movie' : 'tv')}-${item.id}`;
    if (!preferiti.includes(id)) {
        preferiti.push(id);
        localStorage.setItem('preferiti', JSON.stringify(preferiti));
        updateMobileFavCount();
    }
}
function removePreferito(item) {
    const type = item.media_type || (item.title ? 'movie' : 'tv');
    localStorage.setItem('preferiti', JSON.stringify(getPreferiti().filter(p => p !== `${type}-${item.id}`)));
    updateMobileFavCount();
}
function updateMobileFavCount() {
    const count = getPreferiti().length;
    const countElement = document.getElementById('mobile-preferiti-count');
    const badgeElement = document.getElementById('mobile-fav-count');
    if (countElement) countElement.textContent = count;
    if (badgeElement) badgeElement.textContent = count;
    refreshFavoriteButtons();
}
// Aggiorna la stella di tutte le card visibili nella pagina, in ogni sezione.
function refreshFavoriteButtons() {
    const favorites = getPreferiti();
    document.querySelectorAll('.mobile-card[data-fav-key]').forEach(card => {
        const button = card.querySelector('.mobile-card-btn.fav');
        if (!button) return;
        const isFav = favorites.includes(card.dataset.favKey);
        button.dataset.fav = String(isFav);
        button.setAttribute('aria-label', `${isFav ? 'Rimuovi dai' : 'Aggiungi ai'} preferiti`);
        const icon = button.querySelector('i');
        if (icon) icon.className = isFav ? 'fas fa-star star-active' : 'far fa-star star-empty';
    });
}
function checkIfFavorite(id, type) { return getPreferiti().includes(`${type}-${id}`); }
function toggleFavoriteMobile(id, type, title, event) {
    if (event && event.stopPropagation) event.stopPropagation();
    const isFav = checkIfFavorite(id, type);
    const item = {id, media_type: type, title};
    if (isFav) removePreferito(item); else addPreferito(item);
    const target = event && event.target;
    const button = target && target.closest ? target.closest('.fav') : null;
    const icon = button && button.querySelector ? button.querySelector('i') : null;
    if (icon) {
        icon.className = isFav ? 'far fa-star star-empty' : 'fas fa-star star-active';
        if (icon.style) icon.style.color = isFav ? '' : '#ffcc00';
    }
    if (button) {
        button.setAttribute('data-fav', String(!isFav));
        button.classList.remove('pop');
        void button.offsetWidth;
        button.classList.add('pop');
    }
    if (currentMobileSection === 'preferiti' && typeof loadPreferitiMobile === 'function') loadPreferitiMobile();
    return !isFav;
}
function getFromStorage(key) {
    try {
        const raw = localStorage.getItem(key);
        if (raw == null) return null;
        const data = JSON.parse(raw);
        if (data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, 'expires')) {
            if (data.expires > Date.now()) return data.value;
            localStorage.removeItem(key);
            return null;
        }
        return data;
    } catch (_) { return localStorage.getItem(key); }
}
function saveToStorage(key, value, days = 7) {
    try { localStorage.setItem(key, JSON.stringify({value, expires: Date.now() + days * 86400000})); }
    catch (e) { console.error('Errore salvataggio storage:', e); }
}
function cleanupExpiredStorage() {
    try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('videoTime_')) keys.push(key);
        }
        keys.forEach(key => {
            try {
                const data = JSON.parse(localStorage.getItem(key));
                if (data && typeof data === 'object' && data.expires && data.expires < Date.now()) localStorage.removeItem(key);
            } catch (_) { /* preserve non-JSON legacy values */ }
        });
    } catch (e) { console.error('Errore pulizia storage:', e); }
}
