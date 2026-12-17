// update-vix-catalog.mjs - Scrive vix-catalog.json con i titoli presenti nel
// catalogo VixSrc. Serve a un hosting statico (GitHub Pages), dove il PHP non gira:
// GitHub Actions esegue questo file ogni mezz'ora e aggiorna il JSON, la pagina lo
// legge come un normale file.
// Uso: node tools/update-vix-catalog.mjs [cartella-del-sito]
import { writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const LIST_URL = 'https://vixsrc.to/api/list/';
const CANDIDATE_FOLDERS = ['ios-macos', '.', 'docs', 'public', 'site'];

// L'elenco può arrivare come [123, 456], [{id:123}], [{tmdb_id:123}] o dentro items/results/data.
export function idsFromPayload(payload) {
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
    return [...ids];
}

export function buildCatalog(moviePayload, tvPayload, now = new Date()) {
    return {
        updated: now.toISOString(),
        movie: idsFromPayload(moviePayload),
        tv: idsFromPayload(tvPayload),
    };
}

export function findSiteFolder(root = process.cwd()) {
    for (const candidate of CANDIDATE_FOLDERS) {
        const folder = path.resolve(root, candidate);
        if (existsSync(path.join(folder, 'index.html'))) return folder;
    }
    return null;
}

async function fetchList(type) {
    const response = await fetch(`${LIST_URL}${type}?lang=it`, {
        headers: { Accept: 'application/json', 'User-Agent': 'CineSearch-catalog/1.0' },
        signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`${type}: risposta ${response.status}`);
    return response.json();
}

async function main() {
    const explicit = process.argv[2];
    const folder = explicit ? path.resolve(explicit) : findSiteFolder();
    if (!folder) {
        console.error('Cartella del sito non trovata: passa il percorso come argomento.');
        process.exit(1);
    }
    const target = path.join(folder, 'vix-catalog.json');
    let previous = null;
    if (existsSync(target)) {
        try { previous = JSON.parse(await readFile(target, 'utf8')); } catch (e) { previous = null; }
    }
    const [movies, series] = await Promise.all([fetchList('movie'), fetchList('tv')]);
    const catalog = buildCatalog(movies, series);
    if (!catalog.movie.length && !catalog.tv.length) {
        console.error('Elenchi vuoti: non sovrascrivo il file esistente.');
        process.exit(1);
    }
    // Se un tipo arriva vuoto ma prima c'era, tengo quello vecchio invece di azzerarlo.
    if (!catalog.movie.length && previous && Array.isArray(previous.movie)) catalog.movie = previous.movie;
    if (!catalog.tv.length && previous && Array.isArray(previous.tv)) catalog.tv = previous.tv;
    await writeFile(target, JSON.stringify(catalog), 'utf8');
    console.log(`Scritto ${target}: ${catalog.movie.length} film, ${catalog.tv.length} serie.`);
}

const invoked = process.argv[1] ? process.argv[1].replace(/\\/g, '/') : '';
if (invoked.endsWith('update-vix-catalog.mjs')) {
    main().catch(error => { console.error('Aggiornamento non riuscito:', error.message); process.exit(1); });
}
