// mobile-continua.js - Gestione "Continua Visione"
function showContinuaMobile() { showMobileSection('mobile-continua'); loadContinuaMobile(); }
async function loadContinuaMobile() {
    const grid = document.getElementById('mobile-continua-grid');
    const empty = document.getElementById('mobile-empty-continua');
    if (!grid) return;
    try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('videoTime_')) keys.push(key);
        }
        grid.innerHTML = '';
        const items = [];
        for (const key of keys) {
            try {
                const parts = key.slice('videoTime_'.length).split('_');
                if (parts.length < 2 || !['movie','tv'].includes(parts[0])) continue;
                const type = parts[0], id = parseInt(parts[1], 10);
                if (!Number.isFinite(id) || id < 1) continue;
                const progress = Number(getFromStorage(key));
                if (!Number.isFinite(progress) || progress < 60) continue;
                const item = await fetchTMDB(`${type}/${id}`);
                item.media_type = type;
                item.progress = progress;
                if (type === 'tv' && parts.length >= 4) {
                    const season = parseInt(parts[2].replace('S',''), 10);
                    const episode = parseInt(parts[3].replace('E',''), 10);
                    if (Number.isFinite(season) && Number.isFinite(episode)) {
                        item.season = season; item.episode = episode;
                        try { item.episode_title = (await fetchTMDB(`tv/${id}/season/${season}/episode/${episode}`)).name; }
                        catch (_) { item.episode_title = `Episodio ${episode}`; }
                    }
                }
                items.push(item);
            } catch (error) { console.error('Errore elaborazione continua:', error); }
        }
        items.sort((a,b) => b.progress - a.progress);
        items.forEach(item => grid.appendChild(createContinueCard(item)));
        if (empty) empty.style.display = items.length ? 'none' : 'block';
    } catch (error) {
        console.error('Errore caricamento Continua Visione:', error);
        showMobileError('Errore nel caricamento di Continua Visione.');
    }
}
function createContinueCard(item) {
    const card = document.createElement('div');
    card.className = 'mobile-card continue-card';
    const isMovie = item.media_type === 'movie';
    const imageUrl = item.poster_path ? `https://image.tmdb.org/t/p/w342${item.poster_path}` : 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22342%22 height=%22513%22%3E%3Crect width=%22342%22 height=%22513%22 fill=%22%231c1a27%22/%3E%3Ctext x=%22171%22 y=%22262%22 fill=%22%238c879b%22 font-family=%22sans-serif%22 font-size=%2222%22 text-anchor=%22middle%22%3ENessuna immagine%3C/text%3E%3C/svg%3E';
    const title = isMovie ? (item.title || 'Senza titolo') : (item.name || 'Senza titolo');
    const progress = Math.max(0, Number(item.progress) || 0);
    const runtimeMinutes = Number(item.runtime) || (isMovie ? 120 : 45);
    const progressPercent = Math.min(100, Math.round(progress / (runtimeMinutes * 60) * 100));
    const episodeLabel = isMovie ? '' : `S${item.season || 1} E${item.episode || 1}`;
    card.innerHTML = `
        <img src="${escapeMobileHTML(imageUrl)}" alt="${escapeMobileHTML(title)}" class="mobile-card-image" onerror="this.onerror=null;this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22342%22 height=%22513%22%3E%3Crect width=%22342%22 height=%22513%22 fill=%22%231c1a27%22/%3E%3Ctext x=%22171%22 y=%22262%22 fill=%22%238c879b%22 font-family=%22sans-serif%22 font-size=%2222%22 text-anchor=%22middle%22%3ENessuna immagine%3C/text%3E%3C/svg%3E'">
        <div class="mobile-progress-bar"><div class="mobile-progress-fill" style="width:${progressPercent}%"></div></div>
        <div class="mobile-card-content">
            <div class="mobile-card-title" title="${escapeMobileHTML(title)}">${escapeMobileHTML(title)}</div>
            <div class="mobile-continua-meta"><div class="mobile-progress-info"><i class="fas fa-play-circle"></i><span>${Math.round(progress / 60)} min guardati</span></div>
            ${isMovie ? '' : `<div class="mobile-episode-info">${episodeLabel}</div>`}</div>
            <div class="mobile-card-buttons"><button type="button" class="mobile-card-btn play" aria-label="Apri ${escapeMobileHTML(title)}"><i class="fas fa-play"></i></button></div>
        </div>`;
    const open = e => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        openMobilePlayer({...item, media_type:item.media_type, season:item.season || null, episode:item.episode || null});
    };
    const button = card.querySelector('.mobile-card-btn.play');
    if (button) button.addEventListener('click', open);
    card.addEventListener('click', e => { if (!e.target.closest('.mobile-card-btn')) open(e); });
    return card;
}
function playContinueItem(id, type, season = 1, episode = 1) {
    openMobilePlayer({id, media_type:type, season:type === 'tv' ? season : null, episode:type === 'tv' ? episode : null});
}
function removeContinueItem(id, type, season = null, episode = null, button) {
    let key = `videoTime_${type}_${id}`;
    if (type === 'tv' && season != null && episode != null) key += `_S${season}_E${episode}`;
    localStorage.removeItem(key);
    const card = button && button.closest ? button.closest('.mobile-card') : null;
    if (card) card.remove();
    const grid = document.getElementById('mobile-continua-grid');
    if (grid && grid.children.length === 0) {
        const empty = document.getElementById('mobile-empty-continua');
        if (empty) empty.style.display = 'block';
    }
}
function updateContinuaVisione() { if (currentMobileSection === 'continua') loadContinuaMobile(); }
window.showContinuaMobile = showContinuaMobile;
window.playContinueItem = playContinueItem;
window.removeContinueItem = removeContinueItem;
