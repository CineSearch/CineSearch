// mobile-player.js - Player video con redirect diretto a VixSrc (senza iframe)

let currentMobileItem = null;
let currentMobileSeasons = [];
let currentEmbedUrl = null;
let mobilePlayerRequestId = 0;
let mobileEpisodeRequestId = 0;
let mobilePlayerControlsBound = false;
// Sezione da cui è stato aperto il player: chiudendolo si torna lì (es. risultati di ricerca)
let mobilePlayerReturnSection = 'home';

function initMobilePlayerControls() {
    if (mobilePlayerControlsBound) return;
    for (const id of ['mobile-play-link', 'mobile-external-link']) {
        const link = document.getElementById(id);
        if (!link) continue;
        link.addEventListener('click', event => {
            if (!link.hasAttribute('href')) {
                event.preventDefault();
                showMobileError('Seleziona un episodio per avviare la serie');
            }
        });
    }
    mobilePlayerControlsBound = true;
}

function syncMobilePlayerLinks(url) {
    for (const id of ['mobile-play-link', 'mobile-external-link']) {
        const link = document.getElementById(id);
        if (!link) continue;
        if (url) link.setAttribute('href', url);
        else link.removeAttribute('href');
    }
}

function normalizeMobileTMDBId(id) {
    const value = typeof id === 'number' ? String(id) : id;
    return typeof value === 'string' && /^[1-9]\d*$/.test(value) &&
        Number.isSafeInteger(Number(value)) ? value : null;
}

// TMDB search, home and stored favorites do not always carry media_type.
// Use the API date fields first; only then fall back to the canonical title/name.
function resolveMobileMediaType(item) {
    if (!item || typeof item !== 'object') return null;

    const hasReleaseDate = typeof item.release_date === 'string' && item.release_date.length > 0;
    const hasFirstAirDate = typeof item.first_air_date === 'string' && item.first_air_date.length > 0;
    // Search fallback code may have assigned "tv" to a result with no title;
    // a movie release_date is the stronger signal and must win in that case.
    if (hasReleaseDate !== hasFirstAirDate) return hasReleaseDate ? 'movie' : 'tv';
    if (item.media_type === 'movie' || item.media_type === 'tv') return item.media_type;

    const hasTitle = typeof item.title === 'string' && item.title.trim().length > 0;
    const hasName = typeof item.name === 'string' && item.name.trim().length > 0;
    if (hasTitle !== hasName) return hasTitle ? 'movie' : 'tv';
    return null;
}

function isCurrentMobilePlayer(requestId, tmdbId) {
    return requestId === mobilePlayerRequestId &&
        currentMobileItem !== null &&
        normalizeMobileTMDBId(currentMobileItem.id) === tmdbId;
}

async function openMobilePlayer(item) {
    initMobilePlayerControls();
    const requestId = ++mobilePlayerRequestId;
    ++mobileEpisodeRequestId;
    currentMobileSeasons = [];
    currentMobileItem = null;
    currentEmbedUrl = null;

    const mediaType = resolveMobileMediaType(item);
    const tmdbId = item && normalizeMobileTMDBId(item.id);
    if (!item || !tmdbId || !['movie', 'tv'].includes(mediaType)) {
        showMobileError('Elemento non valido');
        return;
    }

    currentMobileItem = item;
    if (typeof currentMobileSection !== 'undefined' && currentMobileSection &&
        currentMobileSection !== 'player') {
        mobilePlayerReturnSection = currentMobileSection;
    }
    showMobileSection('mobile-player');
    restorePlayerScroll(item);

    const title = item.title || item.name || 'Senza titolo';
    const episodeSelector = document.getElementById('mobile-episode-selector');
    if (episodeSelector) {
        const isTV = mediaType === 'tv';
        episodeSelector.hidden = !isTV;
        episodeSelector.setAttribute('aria-hidden', String(!isTV));
        episodeSelector.style.display = isTV ? 'block' : 'none';
    }
    currentEmbedUrl = mediaType === 'movie'
        ? getEmbedUrlMobile(tmdbId, true)
        : null;
    syncMobilePlayerLinks(currentEmbedUrl);

    const titleElement = document.getElementById('mobile-player-title');
    if (titleElement) titleElement.textContent = String(title);
    const metaElement = document.getElementById('mobile-player-meta');
    const overviewElement = document.getElementById('mobile-player-overview');
    const seasonElement = document.getElementById('mobile-season-select');
    const episodesElement = document.getElementById('mobile-episodes-list');
    if (metaElement) metaElement.textContent = '';
    const tagsElement = document.getElementById('mobile-player-tags');
    if (tagsElement) tagsElement.replaceChildren();
    if (overviewElement) overviewElement.textContent = '';
    if (seasonElement) {
        seasonElement.replaceChildren();
        seasonElement.onchange = null;
    }
    if (episodesElement) episodesElement.textContent = mediaType === 'tv' ? 'Caricamento episodi...' : '';

    try {
        const details = await fetchTMDB(`${mediaType}/${tmdbId}`, mediaType === 'tv' ? { append_to_response: 'external_ids' } : {});
        if (!isCurrentMobilePlayer(requestId, tmdbId)) return;

        const metaDiv = document.getElementById('mobile-player-meta');
        const overviewDiv = document.getElementById('mobile-player-overview');

        if (metaDiv) {
            const meta = [];
            if (details.release_date || details.first_air_date) {
                meta.push(new Date(details.release_date || details.first_air_date).getFullYear());
            }
            if (details.vote_average) {
                meta.push(`⭐ ${details.vote_average.toFixed(1)}/10`);
            }
            if (details.runtime) {
                const hours = Math.floor(details.runtime / 60);
                const minutes = details.runtime % 60;
                meta.push(`${hours}h ${minutes}m`);
            }
            metaDiv.textContent = meta.join(' • ');
        }

        if (overviewDiv) {
            overviewDiv.textContent = details.overview || 'Nessuna descrizione disponibile.';
        }

        renderPlayerTags(details, mediaType);
        loadParentsGuideMobile(getImdbId(details), requestId, tmdbId);
        restorePlayerScroll(currentMobileItem);
        if (mediaType === 'tv') {
            await loadTVSeasonsMobile(tmdbId, requestId, details);
        }
        // Movies are prepared for explicit launch via the external-player button;
        // never navigate automatically after the metadata request completes.
    } catch (error) {
        if (!isCurrentMobilePlayer(requestId, tmdbId)) return;
        console.error('Errore caricamento dettagli:', error);
        showMobileError('Errore nel caricamento dei dettagli');
    }
}

function playItemMobile(id, type, season = null, episode = null) {
    const tmdbId = normalizeMobileTMDBId(id);
    if (!tmdbId || !['movie', 'tv'].includes(type)) {
        showMobileError('Elemento non valido');
        return;
    }

    let validSeason = null;
    let validEpisode = null;
    if (type === 'tv') {
        validSeason = Number(season);
        validEpisode = Number(episode);
        if (!Number.isSafeInteger(validSeason) || validSeason < 1 ||
            !Number.isSafeInteger(validEpisode) || validEpisode < 1) {
            showMobileError('Episodio non valido');
            return;
        }
    }

    showMobileLoading(true, 'Reindirizzamento al player...');
    currentEmbedUrl = getEmbedUrlMobile(tmdbId, type === 'movie', validSeason, validEpisode);
    showMobileLoading(false);

    // Redirect top-level diretto al player VixSrc, solo su richiesta esplicita.
    window.open(currentEmbedUrl, '_blank', 'noreferrer');
}

function getEmbedUrlMobile(tmdbId, isMovie, season = null, episode = null) {
    const validId = normalizeMobileTMDBId(tmdbId);
    if (!validId) return null;
    if (isMovie) return `https://${VIXSRC_URL}/movie/${validId}`;

    const validSeason = Number(season);
    const validEpisode = Number(episode);
    if (!Number.isSafeInteger(validSeason) || validSeason < 1 ||
        !Number.isSafeInteger(validEpisode) || validEpisode < 1) return null;
    return `https://${VIXSRC_URL}/tv/${validId}/${validSeason}/${validEpisode}`;
}

// ============ GESTIONE STAGIONI ED EPISODI ============
async function loadTVSeasonsMobile(tmdbId, requestId = mobilePlayerRequestId, detailsData = null) {
    const validId = normalizeMobileTMDBId(tmdbId);
    if (!validId || !isCurrentMobilePlayer(requestId, validId)) return;

    try {
        const details = detailsData || await fetchTMDB(`tv/${validId}`);
        if (!isCurrentMobilePlayer(requestId, validId)) return;

        const seasons = Array.isArray(details.seasons) ? details.seasons : [];
        currentMobileSeasons = seasons;
        const seasonSelect = document.getElementById('mobile-season-select');
        const episodesList = document.getElementById('mobile-episodes-list');
        if (!seasonSelect || !episodesList) return;

        seasonSelect.replaceChildren();
        const validSeasons = seasons.filter(season => season &&
            Number.isSafeInteger(Number(season.season_number)) && Number(season.season_number) > 0 &&
            Number(season.episode_count) > 0 && isReleasedDate(season.air_date));
        const pillsBox = document.getElementById('mobile-season-pills');
        if (pillsBox) pillsBox.replaceChildren();

        validSeasons.forEach(season => {
            const seasonNumber = Number(season.season_number);
            const option = document.createElement('option');
            option.value = String(seasonNumber);
            option.textContent = `Stagione ${seasonNumber}`;
            seasonSelect.appendChild(option);
            if (pillsBox) {
                const pill = document.createElement('button');
                pill.type = 'button';
                pill.className = 'season-pill';
                pill.dataset.season = String(seasonNumber);
                pill.textContent = `Stagione ${seasonNumber}`;
                pill.setAttribute('role', 'tab');
                pill.addEventListener('click', () => {
                    seasonSelect.value = String(seasonNumber);
                    seasonSelect.dispatchEvent(new Event('change'));
                });
                pillsBox.appendChild(pill);
            }
        });

        const setActiveSeasonPill = seasonNumber => {
            if (!pillsBox) return;
            pillsBox.querySelectorAll('.season-pill').forEach(pill => {
                const isActive = pill.dataset.season === String(seasonNumber);
                pill.classList.toggle('active', isActive);
                pill.setAttribute('aria-selected', String(isActive));
            });
            // Porta la stagione attiva nella vista della riga, scorrendo solo la riga (non la pagina)
            const active = pillsBox.querySelector('.season-pill.active');
            if (active) {
                const target = active.offsetLeft - (pillsBox.clientWidth - active.offsetWidth) / 2;
                pillsBox.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
            }
        };

        seasonSelect.onchange = function () {
            if (isCurrentMobilePlayer(requestId, validId)) {
                setActiveSeasonPill(this.value);
                loadSeasonEpisodesMobile(validId, Number(this.value), requestId);
            }
        };
        setActiveSeasonPill(validSeasons.length ? Number(validSeasons[0].season_number) : null);

        await loadSeasonEpisodesMobile(validId,
            validSeasons.length ? Number(validSeasons[0].season_number) : 1,
            requestId);
    } catch (error) {
        if (!isCurrentMobilePlayer(requestId, validId)) return;
        console.error('Errore caricamento stagioni:', error);
    }
}

async function loadSeasonEpisodesMobile(tmdbId, seasonNumber, playerRequestId = mobilePlayerRequestId) {
    const validId = normalizeMobileTMDBId(tmdbId);
    const validSeason = Number(seasonNumber);
    if (!validId || !Number.isSafeInteger(validSeason) || validSeason < 1 ||
        !isCurrentMobilePlayer(playerRequestId, validId)) return;

    const requestId = ++mobileEpisodeRequestId;
    const episodesList = document.getElementById('mobile-episodes-list');
    if (!episodesList) return;

    const loading = document.createElement('div');
    loading.className = 'mobile-episode-item';
    loading.textContent = 'Caricamento episodi...';
    episodesList.replaceChildren(loading);

    try {
        const seasonData = await fetchTMDB(`tv/${validId}/season/${validSeason}`);
        if (requestId !== mobileEpisodeRequestId ||
            !isCurrentMobilePlayer(playerRequestId, validId)) return;

        const episodes = Array.isArray(seasonData.episodes) ? seasonData.episodes : [];
        const validEpisodes = episodes.filter(episode => episode &&
            Number.isSafeInteger(Number(episode.episode_number)) && Number(episode.episode_number) > 0);
        episodesList.replaceChildren();

        validEpisodes.forEach(episode => {
            const episodeNumber = Number(episode.episode_number);
            const episodeItem = document.createElement('div');
            episodeItem.className = 'mobile-episode-item';
            const released = isReleasedDate(episode.air_date);
            if (!released) episodeItem.classList.add('is-upcoming');

            const row = document.createElement('div');
            row.className = released ? 'episode-row' : 'episode-row has-upcoming';
            const info = document.createElement('div');
            info.className = 'episode-info';
            const heading = document.createElement('strong');
            heading.textContent = `Episodio ${episodeNumber}`;
            info.appendChild(heading);

            const episodeName = String(episode.name || '').trim();
            if (episodeName && !/^episodio\s*\d+$/i.test(episodeName)) {
                const name = document.createElement('div');
                name.className = 'episode-name';
                name.textContent = episodeName;
                info.appendChild(name);
            }

            if (episode.overview) {
                const overview = document.createElement('div');
                overview.className = 'episode-overview';
                const overviewText = String(episode.overview);
                overview.textContent = overviewText;
                info.appendChild(overview);
            }

            const button = document.createElement('a');
            button.className = 'mobile-control-btn episode-play';
            button.href = getEmbedUrlMobile(validId, false, validSeason, episodeNumber);
            button.target = '_blank';
            button.rel = 'noopener noreferrer';
            button.referrerPolicy = 'no-referrer';
            button.setAttribute('aria-label', `Riproduci episodio ${episodeNumber}`);
            const icon = document.createElement('i');
            icon.className = 'fas fa-play';
            button.appendChild(icon);
            button.addEventListener('click', () => {
                currentEmbedUrl = button.href;
                syncMobilePlayerLinks(currentEmbedUrl);
            });

            row.appendChild(info);
            row.appendChild(released ? button : buildUpcomingBadge(episode));
            episodeItem.appendChild(row);
            episodesList.appendChild(episodeItem);
        });

        const savedKey = playerMemoryKey(currentMobileItem);
        if (savedKey && mobilePlayerScrollMemory.has(savedKey)) restorePlayerScroll(currentMobileItem);
        if (validEpisodes.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'mobile-episode-item';
            empty.textContent = 'Nessun episodio disponibile';
            episodesList.appendChild(empty);
        }
    } catch (error) {
        if (requestId !== mobileEpisodeRequestId ||
            !isCurrentMobilePlayer(playerRequestId, validId)) return;
        console.error('Errore caricamento episodi:', error);
        showMobileError('Errore nel caricamento degli episodi');
    }
}

function playTVEpisodeMobile(tmdbId, seasonNumber, episodeNumber) {
    const validId = normalizeMobileTMDBId(tmdbId);
    if (!validId || !currentMobileItem ||
        normalizeMobileTMDBId(currentMobileItem.id) !== validId ||
        resolveMobileMediaType(currentMobileItem) !== 'tv') {
        showMobileError('Elemento non valido');
        return;
    }

    const validSeason = Number(seasonNumber);
    const validEpisode = Number(episodeNumber);
    if (!Number.isSafeInteger(validSeason) || validSeason < 1 ||
        !Number.isSafeInteger(validEpisode) || validEpisode < 1) {
        showMobileError('Episodio non valido');
        return;
    }

    const titleElement = document.getElementById('mobile-player-title');
    if (titleElement) titleElement.textContent = `Stagione ${validSeason}, Episodio ${validEpisode}`;
    playItemMobile(validId, 'tv', validSeason, validEpisode);
}

// ============ PLAYER CLEANUP ============
function closePlayerMobile() {
    rememberPlayerScroll();
    ++mobilePlayerRequestId;
    ++mobileEpisodeRequestId;
    currentMobileItem = null;
    currentMobileSeasons = [];
    currentEmbedUrl = null;
    syncMobilePlayerLinks(null);

    // Torna alla sezione di partenza: se la serie veniva dai risultati di ricerca,
    // i risultati restano lì invece di sparire nella home.
    const backSection = 'mobile-' + (mobilePlayerReturnSection || 'home');
    if (document.getElementById(backSection)) showMobileSection(backSection);
    else showHomeMobile();
    mobilePlayerReturnSection = 'home';
    updateMobileFavCount();
}

function openInExternalPlayer() {
    if (currentEmbedUrl) {
        window.open(currentEmbedUrl, '_blank', 'noreferrer');
    } else {
        showMobileError(currentMobileItem && (currentMobileItem.media_type || (currentMobileItem.title ? 'movie' : 'tv')) === 'tv'
            ? 'Seleziona un episodio per avviare la serie'
            : 'Nessun video caricato');
    }
}

window.openMobilePlayer = openMobilePlayer;
window.playItemMobile = playItemMobile;
window.playTVEpisodeMobile = playTVEpisodeMobile;
window.closePlayerMobile = closePlayerMobile;
window.openInExternalPlayer = openInExternalPlayer;
initMobilePlayerControls();

// ============ GENERI ============
function renderPlayerTags(details, mediaType) {
    const box = document.getElementById('mobile-player-tags');
    if (!box || !details) return;
    box.replaceChildren();
    (Array.isArray(details.genres) ? details.genres : [])
        .filter(g => g && g.name)
        .slice(0, 4)
        .forEach(g => {
            const chip = document.createElement('span');
            chip.className = 'player-chip';
            chip.textContent = String(g.name);
            box.appendChild(chip);
        });
}

// Mostra solo episodi e stagioni già usciti (data di messa in onda passata).
function isReleasedDate(value) {
    if (!value) return false;
    const time = new Date(value).getTime();
    return !Number.isNaN(time) && time <= Date.now();
}

// Ricorda dove l'utente ha lasciato un titolo a metà; altrimenti si parte dall'inizio.
const mobilePlayerScrollMemory = new Map();
function playerMemoryKey(item) {
    if (!item) return null;
    const type = item.media_type || (item.title ? 'movie' : 'tv');
    const id = normalizeMobileTMDBId(item.id);
    return id ? `${type}-${id}` : null;
}
function rememberPlayerScroll() {
    const key = playerMemoryKey(currentMobileItem);
    const player = document.getElementById('mobile-player');
    if (!key || !player) return;
    if (player.scrollTop > 0) mobilePlayerScrollMemory.set(key, player.scrollTop);
    else mobilePlayerScrollMemory.delete(key);
}
function restorePlayerScroll(item) {
    const player = document.getElementById('mobile-player');
    if (!player) return;
    const key = playerMemoryKey(item);
    player.scrollTop = key ? (mobilePlayerScrollMemory.get(key) || 0) : 0;
}

// ============ CONTENUTI (consigli dei genitori) ============
const PARENTS_GUIDE_ENDPOINT = 'https://api.tiffara.com/titles/{id}/parentsGuide';
const SEVERITY_LABELS = { NONE: 'Nessuno', MILD: 'Lieve', MODERATE: 'Moderato', SEVERE: 'Severo' };
const PARENTS_GUIDE_CATEGORY_LABELS = {
    SEXUAL_CONTENT: 'Sesso e nudità',
    VIOLENCE: 'Violenza e sangue',
    PROFANITY: 'Linguaggio',
    ALCOHOL_DRUGS: 'Alcol, droghe e fumo',
    FRIGHTENING_INTENSE_SCENES: 'Scene intense'
};

function getImdbId(details) {
    const id = (details && (details.imdb_id || (details.external_ids && details.external_ids.imdb_id))) || '';
    return /^tt\d+$/.test(id) ? id : null;
}

// Per ogni categoria prende il livello di gravità più votato dagli utenti.
function parseParentsGuide(json) {
    const entries = Array.isArray(json && json.parentsGuide) ? json.parentsGuide : [];
    return entries
        .map(entry => {
            const breakdowns = Array.isArray(entry.severityBreakdowns) ? entry.severityBreakdowns : [];
            const top = breakdowns
                .filter(b => b && b.severityLevel)
                .sort((a, b) => (Number(b.voteCount) || 0) - (Number(a.voteCount) || 0))[0];
            if (!top) return null;
            return {
                category: PARENTS_GUIDE_CATEGORY_LABELS[entry.category] || String(entry.category),
                severity: String(top.severityLevel).toUpperCase()
            };
        })
        .filter(Boolean);
}

async function loadParentsGuideMobile(imdbId, requestId, tmdbId) {
    const box = document.getElementById('mobile-player-guide');
    if (!box) return;
    box.hidden = true;
    box.replaceChildren();
    if (!imdbId) return;
    const guide = await fetch(PARENTS_GUIDE_ENDPOINT.replace('{id}', encodeURIComponent(imdbId)))
        .then(r => (r.ok ? r.json() : null))
        .then(json => (json ? parseParentsGuide(json) : []))
        .catch(error => { console.error('Errore contenuti:', error); return []; });
    if (!isCurrentMobilePlayer(requestId, normalizeMobileTMDBId(tmdbId))) return;
    if (guide.length === 0) return;
    const title = document.createElement('div');
    title.className = 'player-guide-title';
    title.textContent = 'Contenuti';
    box.appendChild(title);
    const list = document.createElement('div');
    list.className = 'player-tags';
    guide.forEach(entry => {
        const chip = document.createElement('span');
        chip.className = 'player-chip guide-chip';
        chip.textContent = `${entry.category}: ${SEVERITY_LABELS[entry.severity] || entry.severity}`;
        list.appendChild(chip);
    });
    box.appendChild(list);
    box.hidden = false;
}

// ============ EPISODI IN ARRIVO ============
function daysUntilMobile(isoDate) {
    const [y, m, d] = String(isoDate).split('-').map(Number);
    if (!y || !m || !d) return null;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
}

// Badge per gli episodi non ancora usciti: icona, quanto manca e la data, senza pulsante di riproduzione.
function buildUpcomingBadge(episode) {
    const badge = document.createElement('div');
    badge.className = 'episode-upcoming';

    const iconBox = document.createElement('span');
    iconBox.className = 'episode-upcoming-icon';
    // Icona SVG inline: nessuna dipendenza dalla CDN delle icone.
    iconBox.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" '
        + 'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        + '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>';
    badge.appendChild(iconBox);

    const body = document.createElement('span');
    body.className = 'episode-upcoming-body';
    const label = document.createElement('span');
    label.className = 'episode-upcoming-text';
    const dateLine = document.createElement('span');
    dateLine.className = 'episode-upcoming-date';
    body.appendChild(label);
    body.appendChild(dateLine);
    badge.appendChild(body);

    if (!episode.air_date) {
        badge.classList.add('is-undated');
        label.textContent = 'In arrivo';
        dateLine.remove();
        return badge;
    }

    const days = daysUntilMobile(episode.air_date);
    const date = new Date(`${episode.air_date}T00:00:00`);
    const shortDate = Number.isNaN(date.getTime())
        ? ''
        : date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

    if (days === 0) label.textContent = 'Oggi';
    else if (days === 1) label.textContent = 'Domani';
    else if (days !== null && days > 1) label.textContent = `Tra ${days} giorni`;
    else label.textContent = 'In arrivo';

    if (shortDate) {
        dateLine.textContent = shortDate;
    } else {
        dateLine.remove();
    }

    if (days !== null && days >= 0 && days <= 3) badge.classList.add('is-soon');
    return badge;
}
