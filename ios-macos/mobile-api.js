// mobile-api.js - Gestione chiamate API
const API_KEY = 'f75aac685f3389aa89c4f8580c078a28';
const VIXSRC_URL = 'vixsrc.to';
const ITEMS_PER_PAGE = 20;

async function fetchTMDB(endpoint, params = {}) {
    if (!API_KEY) {
        const message = 'Chiave TMDB mancante: inserisci la tua API key TMDB in mobile-api.js per caricare i contenuti.';
        if (typeof showMobileError === 'function') showMobileError(message);
        throw new Error(message);
    }
    const url = new URL(`https://api.themoviedb.org/3/${String(endpoint).replace(/^\/+/, '')}`);
    url.searchParams.set('api_key', API_KEY);
    url.searchParams.set('language', 'it-IT');
    Object.keys(params || {}).forEach(key => {
        if (params[key] !== undefined && params[key] !== null) url.searchParams.set(key, params[key]);
    });
    // Timeout: su rete lenta la richiesta non resta appesa all'infinito
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
        const response = await fetch(url.toString(), { signal: controller.signal });
        if (!response.ok) throw new Error(`TMDB API error: ${response.status}`);
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
}
// ============ DISPONIBILITÀ DEL CATALOGO VIXSRC ============
// https://vixsrc.to/api/list/{movie|tv}?lang=it restituisce l'elenco dei titoli
// che il provider ha davvero: si tiene solo quelli, così non compaiono serie che
// poi non si possono guardare. L'elenco resta in memoria per mezz'ora.
const VIX_LIST_URL = 'https://vixsrc.to/api/list/';
const VIX_LIST_TTL = 30 * 60 * 1000;
const vixListCache = new Map();

// L'elenco può arrivare come [123, 456], [{id:123}, ...] oppure dentro items/results/data.
function vixIdsFromPayload(payload) {
    const ids = new Set();
    const push = value => {
        if (value === null || value === undefined) return;
        const text = String(value).trim();
        if (/^\d+$/.test(text)) ids.add(text);
    };
    const take = item => {
        if (item === null || item === undefined) return;
        if (Array.isArray(item)) return item.forEach(take);
        if (typeof item === 'object') {
            push(item.id); push(item.tmdb_id); push(item.tmdbId); push(item.tmdbID); push(item.tmdb);
            return;
        }
        push(item);
    };
    if (Array.isArray(payload)) payload.forEach(take);
    else if (payload && typeof payload === 'object') {
        const list = payload.items || payload.results || payload.data || payload.list;
        if (Array.isArray(list)) list.forEach(take);
        else take(payload);
    }
    return ids;
}
// Scarica l'elenco una volta sola e tiene la promessa: le chiamate successive
// aspettano la stessa richiesta invece di ripeterla.
// Prima si prova il file vix-list.php sullo stesso hosting (il server scarica
// l'elenco, quindi il blocco CORS del browser non c'entra), poi il collegamento
// diretto a vixsrc.to.
// Sorgenti in ordine di preferenza (solo hosting statico, GitHub Pages):
//  1. vix-catalog.json - file aggiornato da GitHub Actions ogni mezz'ora
//  2. vixsrc.to diretto - funziona solo se il provider permette le chiamate da altri domini
const VIX_CATALOG_FILE = 'vix-catalog.json';
function vixIdsFromCatalogFile(payload, type) {
    if (payload && Array.isArray(payload[type])) return vixIdsFromPayload(payload[type]);
    return vixIdsFromPayload(payload);
}
async function requestVixList(type) {
    const sources = [
        { url: VIX_CATALOG_FILE, kind: 'file' },
        { url: `${VIX_LIST_URL}${type}?lang=it`, kind: 'direct' }
    ];
    let lastError = null;
    for (const source of sources) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
            const response = await fetch(source.url, {
                signal: controller.signal,
                headers: { Accept: 'application/json' }
            });
            if (!response.ok) throw new Error(`${source.kind} API error: ${response.status}`);
            const payload = await response.json();
            const ids = source.kind === 'file' ? vixIdsFromCatalogFile(payload, type) : vixIdsFromPayload(payload);
            if (!ids.size) throw new Error('elenco vuoto');
            const labels = { file: 'vix-catalog.json (file statico)', direct: 'vixsrc.to (diretto)' };
            console.info(`Catalogo VixSrc: elenco letto da ${labels[source.kind]}`);
            return ids;
        } catch (error) {
            lastError = error;
        } finally {
            clearTimeout(timer);
        }
    }
    throw lastError || new Error('nessuna sorgente disponibile');
}
function fetchVixList(type) {
    const cached = vixListCache.get(type);
    if (cached && Date.now() - cached.at < VIX_LIST_TTL) return cached.promise;
    const promise = requestVixList(type);
    vixListCache.set(type, { promise, at: Date.now() });
    // Se è andata male non resta in cache un errore: al prossimo giro si riprova.
    promise.catch(() => {
        const current = vixListCache.get(type);
        if (current && current.promise === promise) vixListCache.delete(type);
    });
    return promise;
}
// Parte all'apertura del sito, insieme alle altre richieste: quando le schede
// arrivano da TMDB l'elenco è già lì e il filtro è immediato.
function prefetchVixLists() {
    ['movie', 'tv'].forEach(type => { fetchVixList(type).catch(() => {}); });
}
prefetchVixLists();
// Se l'elenco non arriva (rete, blocco CORS, provider giù) si restituisce null e
// non si nasconde niente: il sito continua a funzionare come prima.
async function vixAvailableIds(type) {
    try {
        const ids = await fetchVixList(type);
        return ids && ids.size ? ids : null;
    } catch (error) {
        console.warn(`Elenco VixSrc (${type}) non disponibile:`, error && error.message ? error.message : error);
        return null;
    }
}
async function filterAvailableMobile(items, typeHint) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return list;
    const [movieIds, tvIds] = await Promise.all([vixAvailableIds('movie'), vixAvailableIds('tv')]);
    if (!movieIds && !tvIds) return list;
    return list.filter(item => {
        if (!item || item.id === undefined || item.id === null) return false;
        const type = item.media_type === 'movie' || item.media_type === 'tv'
            ? item.media_type
            : (typeHint || (item.first_air_date && !item.release_date ? 'tv' : 'movie'));
        const ids = type === 'tv' ? tvIds : movieIds;
        if (!ids) return true;
        return ids.has(String(item.id));
    });
}

// Costruisce le schede partendo dagli ID del catalogo VixSrc e chiedendo a TMDB
// solo i dati che servono a disegnarle (titolo, poster, anno). Così nella home
// compaiono per forza titoli che si possono guardare.
async function buildItemsFromVix(ids, type, limit) {
    const list = ids ? [...ids] : [];
    if (!list.length || limit <= 0) return [];
    const items = [];
    const tried = new Set();
    // Si provano un po' più ID del necessario: qualcuno può non esistere su TMDB.
    const pool = list.slice(0, limit * 3);
    for (let i = 0; i < pool.length && items.length < limit; i += 5) {
        const chunk = pool.slice(i, i + 5).filter(id => !tried.has(id));
        chunk.forEach(id => tried.add(id));
        const found = await Promise.all(chunk.map(async id => {
            try {
                const data = await fetchTMDB(`${type}/${encodeURIComponent(id)}`);
                if (!data || data.id === undefined || data.id === null) return null;
                return { ...data, media_type: type };
            } catch (error) {
                return null;
            }
        }));
        found.forEach(item => {
            if (item && items.length < limit && !items.some(other => String(other.id) === String(item.id))) items.push(item);
        });
    }
    return items;
}
// Alterna film e serie per la fila "Trending"
function mixForTrending(movies, series, limit) {
    const out = [];
    const max = Math.max(movies.length, series.length);
    for (let i = 0; i < max && out.length < limit; i++) {
        if (movies[i]) out.push(movies[i]);
        if (series[i] && out.length < limit) out.push(series[i]);
    }
    return out;
}
// Riempie una fila della home e nasconde titolo e fila quando non c'è niente da
// mostrare, così non resta un'intestazione appesa nel vuoto.
function renderHomeRow(carouselId, items) {
    const box = document.getElementById(carouselId);
    if (!box) return;
    populateMobileCarousel(carouselId, items || []);
    const row = box.closest('.cs-row') || box.parentElement;
    const empty = !items || items.length === 0;
    if (row) row.hidden = empty;
    const title = row && row.previousElementSibling;
    if (title && title.classList && title.classList.contains('mobile-section-title')) title.hidden = empty;
}
async function loadMobileHomeData() {
    try {
        // 1. Elenco del catalogo: le file della home si costruiscono da qui.
        const [movieIds, tvIds] = await Promise.all([vixAvailableIds('movie'), vixAvailableIds('tv')]);
        const [catalogMovies, catalogSeries] = await Promise.all([
            buildItemsFromVix(movieIds, 'movie', 10),
            buildItemsFromVix(tvIds, 'tv', 10)
        ]);
        const trending = mixForTrending(catalogMovies, catalogSeries, 10);
        if (trending.length) {
            renderHomeRow('mobile-trending-carousel', trending);
            renderHomeRow('mobile-nowPlaying-carousel', catalogMovies);
            renderHomeRow('mobile-onTheAir-carousel', catalogSeries);
            return;
        }

        // 2. Se l'elenco non è utilizzabile (provider muto, ID non riconosciuti) si
        //    torna al comportamento di prima: righe TMDB, nessun titolo nascosto.
        const [trendingData, movies, tv] = await Promise.all([
            fetchTMDB('trending/all/day'), fetchTMDB('movie/now_playing'), fetchTMDB('tv/on_the_air')
        ]);
        const trendingList = trendingData.results || [];
        const moviesList = (movies.results || []).map(item => ({...item, media_type:'movie'}));
        const tvList = (tv.results || []).map(item => ({...item, media_type:'tv'}));
        if (trendingList.length) populateMobileCarousel('mobile-trending-carousel', trendingList.slice(0, 10));
        if (moviesList.length) populateMobileCarousel('mobile-nowPlaying-carousel', moviesList.slice(0, 10));
        if (tvList.length) populateMobileCarousel('mobile-onTheAir-carousel', tvList.slice(0, 10));
    } catch (error) { console.error('Errore caricamento home mobile:', error); }
}
const categories = [
    {id:28,name:'Azione',icon:'💥'}, {id:12,name:'Avventura',icon:'🗺️'}, {id:16,name:'Animazione',icon:'🐭'},
    {id:35,name:'Commedia',icon:'😂'}, {id:80,name:'Crime',icon:'🔫'}, {id:99,name:'Documentario',icon:'🎥'},
    {id:18,name:'Dramma',icon:'🎭'}, {id:10751,name:'Famiglia',icon:'👨‍👩‍👧‍👦'}, {id:14,name:'Fantasy',icon:'🧙‍♂️'},
    {id:36,name:'Storico',icon:'🏛️'}, {id:27,name:'Horror',icon:'👻'}, {id:10402,name:'Musical',icon:'🎵'},
    {id:9648,name:'Mistero',icon:'🔍'}, {id:10749,name:'Romantico',icon:'❤️'}, {id:878,name:'Fantascienza',icon:'🚀'},
    {id:10770,name:'TV Movie',icon:'📺'}, {id:53,name:'Thriller',icon:'🔪'}, {id:10752,name:'Guerra',icon:'⚔️'}, {id:37,name:'Western',icon:'🤠'}
];
async function loadCategoryMovies(genreId) {
    const grid = document.getElementById('mobile-category-grid');
    if (!grid) return;
    // Il genere richiesto per ultimo vince: una risposta lenta di una categoria precedente viene ignorata
    grid.dataset.genre = String(genreId);
    try {
        const data = await fetchTMDB('discover/movie', {sort_by:'popularity.desc', page:1, with_genres:genreId});
        const available = await filterAvailableMobile(data.results || [], 'movie');
        if (grid.dataset.genre !== String(genreId)) return;
        grid.innerHTML = '';
        const movies = available.slice(0, ITEMS_PER_PAGE);
        movies.forEach(movie => { movie.media_type = 'movie'; grid.appendChild(createMobileCard(movie)); });
        if (!movies.length) grid.innerHTML = '<div class="empty-state"><i class="fas fa-film"></i><p>Nessun film in questa categoria</p></div>';
    } catch (error) {
        console.error('Errore caricamento categoria:', error);
        if (grid.dataset.genre === String(genreId)) setMobileGridError(grid, 'Impossibile caricare la categoria. Riprova.');
    }
}
