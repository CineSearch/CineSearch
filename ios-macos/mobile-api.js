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
async function loadMobileHomeData() {
    try {
        const [trending, movies, tv] = await Promise.all([
            fetchTMDB('trending/all/day'), fetchTMDB('movie/now_playing'), fetchTMDB('tv/on_the_air')
        ]);
        if (trending.results) populateMobileCarousel('mobile-trending-carousel', trending.results.slice(0, 10));
        if (movies.results) populateMobileCarousel('mobile-nowPlaying-carousel', movies.results.slice(0, 10).map(item => ({...item, media_type:'movie'})));
        if (tv.results) populateMobileCarousel('mobile-onTheAir-carousel', tv.results.slice(0, 10).map(item => ({...item, media_type:'tv'})));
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
        if (grid.dataset.genre !== String(genreId)) return;
        grid.innerHTML = '';
        const movies = (data.results || []).slice(0, ITEMS_PER_PAGE);
        movies.forEach(movie => { movie.media_type = 'movie'; grid.appendChild(createMobileCard(movie)); });
        if (!movies.length) grid.innerHTML = '<div class="empty-state"><i class="fas fa-film"></i><p>Nessun film in questa categoria</p></div>';
    } catch (error) {
        console.error('Errore caricamento categoria:', error);
        if (grid.dataset.genre === String(genreId)) setMobileGridError(grid, 'Impossibile caricare la categoria. Riprova.');
    }
}
