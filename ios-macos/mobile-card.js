// mobile-card.js - Schede contenuti e categorie
function escapeMobileHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function createMobileCard(item, options = {}) {
    if (!item || item.id == null) return document.createElement('div');
    const hasReleaseDate = typeof item.release_date === 'string' && item.release_date.length > 0;
    const hasFirstAirDate = typeof item.first_air_date === 'string' && item.first_air_date.length > 0;
    const fallbackMediaType = hasReleaseDate !== hasFirstAirDate
        ? (hasReleaseDate ? 'movie' : 'tv')
        : (item.media_type === 'movie' || item.media_type === 'tv'
            ? item.media_type
            : (item.title && !item.name ? 'movie' : (item.name && !item.title ? 'tv' : null)));
    const mediaType = typeof resolveMobileMediaType === 'function'
        ? resolveMobileMediaType(item)
        : fallbackMediaType;
    if (!mediaType) return document.createElement('div');
    const isMovie = mediaType === 'movie';
    const card = document.createElement('div');
    card.className = 'mobile-card';
    // Raggiungibile con Tab (PC) e con le frecce del telecomando (TV).
    card.tabIndex = 0;
    card.dataset.favKey = `${mediaType}-${item.id}`;
    const removable = Boolean(options.removable);
    const imageUrl = item.poster_path ? `https://image.tmdb.org/t/p/w342${item.poster_path}` : 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22342%22 height=%22513%22%3E%3Crect width=%22342%22 height=%22513%22 fill=%22%231c1a27%22/%3E%3Ctext x=%22171%22 y=%22262%22 fill=%22%238c879b%22 font-family=%22sans-serif%22 font-size=%2222%22 text-anchor=%22middle%22%3ENessuna immagine%3C/text%3E%3C/svg%3E';
    const title = isMovie ? (item.title || item.name || 'Senza titolo') : (item.name || item.title || 'Senza titolo');
    const date = isMovie ? item.release_date : item.first_air_date;
    const year = date ? new Date(date).getFullYear() : 'N/A';
    const isFav = checkIfFavorite(item.id, mediaType);
    const displayTitle = title.length > 25 ? title.substring(0, 22) + '...' : title;
    card.innerHTML = `
        <img src="${escapeMobileHTML(imageUrl)}" alt="${escapeMobileHTML(title)}" class="mobile-card-image" onerror="this.onerror=null;this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22342%22 height=%22513%22%3E%3Crect width=%22342%22 height=%22513%22 fill=%22%231c1a27%22/%3E%3Ctext x=%22171%22 y=%22262%22 fill=%22%238c879b%22 font-family=%22sans-serif%22 font-size=%2222%22 text-anchor=%22middle%22%3ENessuna immagine%3C/text%3E%3C/svg%3E'">
        <div class="mobile-card-content">
            <div class="mobile-card-title" title="${escapeMobileHTML(title)}">${escapeMobileHTML(displayTitle)}</div>
            <div class="mobile-card-meta">${year} • ${isMovie ? '🎬 Film' : '📺 Serie'}</div>
            <div class="mobile-card-buttons">
                <button type="button" class="mobile-card-btn play" aria-label="Apri ${escapeMobileHTML(title)}"><i class="fas fa-play"></i></button>
                ${removable
                    ? `<button type="button" class="mobile-card-btn remove-fav" aria-label="Rimuovi ${escapeMobileHTML(title)} dai preferiti"><i class="fas fa-trash" aria-hidden="true"></i></button>`
                    : `<button type="button" class="mobile-card-btn fav" aria-label="${isFav ? 'Rimuovi dai' : 'Aggiungi ai'} preferiti" data-fav="${isFav}">
                    <i class="${isFav ? 'fas fa-star star-active' : 'far fa-star star-empty'}"></i>
                </button>`}
            </div>
        </div>`;
    const playButton = card.querySelector('.mobile-card-btn.play');
    const favButton = card.querySelector('.mobile-card-btn.fav');
    if (playButton) playButton.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openMobilePlayer(item); });
    if (removable) {
        const removeButton = card.querySelector('.mobile-card-btn.remove-fav');
        if (removeButton) removeButton.addEventListener('click', e => {
            e.preventDefault(); e.stopPropagation();
            removePreferito({ id: item.id, media_type: mediaType });
            card.classList.add('is-removing');
            setTimeout(() => {
                card.remove();
                if (typeof loadPreferitiMobile === 'function' && getPreferiti().length === 0) loadPreferitiMobile();
            }, 220);
        });
    } else if (favButton) {
        favButton.addEventListener('click', e => { e.preventDefault(); toggleFavoriteMobile(item.id, mediaType, title, e); });
    }
    card.addEventListener('click', e => { if (!e.target.closest('.mobile-card-btn')) openMobilePlayer(item); });
    return card;
}
function populateMobileCarousel(containerId, items) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    (items || []).slice(0, 10).forEach(item => container.appendChild(createMobileCard(item)));
}
function createCategoryCard(category) {
    const card = document.createElement('div');
    card.className = 'mobile-category-card';
    card.tabIndex = 0;
    card.innerHTML = `<div class="mobile-category-icon">${escapeMobileHTML(category.icon)}</div><div class="mobile-category-name">${escapeMobileHTML(category.name)}</div>`;
    card.addEventListener('click', () => showCategoryContentMobile(category));
    card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showCategoryContentMobile(category); }
    });
    return card;
}
