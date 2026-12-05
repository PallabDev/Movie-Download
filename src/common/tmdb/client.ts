import { env } from "../utils/env.js";
import { safeReadJson } from "../utils/http.js";

const TMDB_BASE_URL = "https://api.tmdb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

const READ_ACCESS_TOKEN = (env.TMDB_API_READ_ACCESS_TOKEN || "").trim();
const API_KEY = (env.TMDB_API_KEY || "").trim();

export interface TMDBGenre {
    id: number;
    name: string;
}

export interface TMDBCastMember {
    id: number;
    name: string;
    character: string;
    order: number;
}

export interface TMDBCrewMember {
    id: number;
    name: string;
    job: string;
    department: string;
}

export interface TMDBSeasonSummary {
    id: number;
    season_number: number;
    name: string;
    episode_count: number;
    air_date?: string;
    overview?: string;
    poster_path?: string;
}

export interface TMDBEpisode {
    id: number;
    episode_number: number;
    name: string;
    overview?: string;
    air_date?: string;
    runtime?: number;
    still_path?: string;
    vote_average?: number;
}

export interface TMDBCollectionPart {
    id: number;
    title: string;
    original_title?: string;
    overview?: string;
    release_date?: string;
    poster_path?: string;
    backdrop_path?: string;
    vote_average?: number;
}

export interface TMDBCollection {
    id: number;
    name: string;
    overview?: string;
    poster_path?: string;
    backdrop_path?: string;
    parts: TMDBCollectionPart[];
}

export interface TMDBMediaLookupResult {
    found: boolean;
    type: "movie" | "series";
    id: number;
    title: string;
    originalTitle: string;
    year: string;
    releaseDate: string;
    overview: string;
    posterUrl: string | null;
    backdropUrl: string | null;
    rating: number;
    voteCount: number;
    genres: string[];
    directors: string[];
    cast: string[];
    status?: string;
    // TV Series specific
    totalSeasons?: number;
    totalEpisodes?: number;
    seasons?: Array<{
        seasonNumber: number;
        name: string;
        episodeCount: number;
        airDate?: string;
        overview?: string;
    }>;
    episodesPerSeason?: number[];
    // Movie specific
    runtime?: number;
    collection?: {
        id: number;
        name: string;
        partsCount: number;
        parts: Array<{
            id: number;
            title: string;
            releaseDate: string;
            year: string;
            overview?: string;
        }>;
    } | null;
}

/**
 * Robust fetch wrapper with retries and timeout for TMDB API
 */
export async function tmdbFetch(endpoint: string, params: Record<string, string | number | boolean> = {}): Promise<any> {
    const url = new URL(`${TMDB_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`);

    // Add query params
    url.searchParams.set("language", "en-US");
    if (API_KEY) {
        url.searchParams.set("api_key", API_KEY);
    }
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== "") {
            url.searchParams.set(k, String(v));
        }
    }

    const headers: Record<string, string> = {
        "Accept": "application/json",
        "User-Agent": "CineGrab/2.0 (Telegram Movie Downloader)",
    };

    if (READ_ACCESS_TOKEN) {
        headers["Authorization"] = `Bearer ${READ_ACCESS_TOKEN}`;
    }

    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);

            const res = await fetch(url.toString(), {
                method: "GET",
                headers,
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            if (res.status === 404) {
                return null;
            }

            if (!res.ok) {
                const errText = await res.text().catch(() => "");
                console.warn(`[TMDB] HTTP ${res.status} for ${endpoint}: ${errText.substring(0, 100)}`);
                if (attempt < maxRetries) {
                    await new Promise(r => setTimeout(r, 600 * attempt));
                    continue;
                }
                return null;
            }

            const parsed = await safeReadJson(res, "TMDB");
            if (!parsed.ok) {
                console.warn(`[TMDB] Non-JSON response for ${endpoint}: ${parsed.error}`);
                if (attempt < maxRetries) {
                    await new Promise(r => setTimeout(r, 600 * attempt));
                    continue;
                }
                return null;
            }
            return parsed.data;
        } catch (err: any) {
            const isAbort = err.name === "AbortError";
            console.warn(`[TMDB] Attempt ${attempt} failed for ${endpoint}: ${isAbort ? "Timeout (8s)" : err.message}`);
            if (attempt < maxRetries) {
                await new Promise(r => setTimeout(r, 600 * attempt));
            } else {
                return null;
            }
        }
    }

    return null;
}

export function getTMDBImageUrl(path: string | null | undefined, size: "w500" | "original" | "w300" = "w500"): string | null {
    if (!path) return null;
    return `${TMDB_IMAGE_BASE}/${size}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Search multi (movies, TV shows, and persons)
 */
export async function searchMulti(query: string, page = 1): Promise<{ results: any[]; total_results: number; total_pages: number }> {
    const data = await tmdbFetch("/search/multi", {
        query: query.trim(),
        include_adult: false,
        page,
    });
    return data || { results: [], total_results: 0, total_pages: 0 };
}

/**
 * Search movies
 */
export async function searchMovie(query: string, year?: string | number, page = 1): Promise<{ results: any[]; total_results: number }> {
    const params: Record<string, any> = {
        query: query.trim(),
        include_adult: false,
        page,
    };
    if (year) {
        params.primary_release_year = String(year);
    }
    const data = await tmdbFetch("/search/movie", params);
    return data || { results: [], total_results: 0 };
}

/**
 * Search TV series
 */
export async function searchTV(query: string, year?: string | number, page = 1): Promise<{ results: any[]; total_results: number }> {
    const params: Record<string, any> = {
        query: query.trim(),
        include_adult: false,
        page,
    };
    if (year) {
        params.first_air_date_year = String(year);
    }
    const data = await tmdbFetch("/search/tv", params);
    return data || { results: [], total_results: 0 };
}

/**
 * Search collections (movie franchises)
 */
export async function searchCollection(query: string): Promise<{ results: any[]; total_results: number }> {
    const data = await tmdbFetch("/search/collection", {
        query: query.trim(),
        include_adult: false,
    });
    return data || { results: [], total_results: 0 };
}

/**
 * Get detailed movie information with cast & crew
 */
export async function getMovieDetails(id: number): Promise<any> {
    return await tmdbFetch(`/movie/${id}`, {
        append_to_response: "credits,videos,images",
    });
}

/**
 * Get detailed TV series information with seasons & cast
 */
export async function getTVDetails(id: number): Promise<any> {
    return await tmdbFetch(`/tv/${id}`, {
        append_to_response: "credits,videos,images",
    });
}

/**
 * Get detailed season episode list
 */
export async function getSeasonDetails(tvId: number, seasonNumber: number): Promise<{
    season_number: number;
    name: string;
    overview: string;
    air_date?: string;
    episodes: TMDBEpisode[];
} | null> {
    return await tmdbFetch(`/tv/${tvId}/season/${seasonNumber}`);
}

/**
 * Get collection / franchise details
 */
export async function getCollectionDetails(collectionId: number): Promise<TMDBCollection | null> {
    return await tmdbFetch(`/collection/${collectionId}`);
}

/**
 * Clean user search text to extract the core title
 */
export function cleanMediaTitle(query: string): { title: string; year?: string; season?: number; episode?: number; isSpecial?: boolean } {
    let q = query.trim();

    // Check for OAD / OVA / Special(s)
    const isSpecial = /\b(?:oad|ova|specials?)\b/i.test(q);

    // Extract season/episode if mentioned
    let season: number | undefined;
    let episode: number | undefined;

    if (isSpecial) {
        season = 0;
    } else {
        const sMatch = q.match(/\bS(\d{1,2})\b/i) || q.match(/\bSeason\s*(\d{1,2})\b/i);
        if (sMatch) season = parseInt(sMatch[1], 10);
    }

    const eMatch = q.match(/(?:[sS]\d{1,2}[-._\s]*)?[eE](\d{1,3})\b|\b(?:ep|episode|oad|ova)[-._\s]*(\d{1,3})\b/i);
    if (eMatch) episode = parseInt(eMatch[1] || eMatch[2], 10);

    // Extract year
    let year: string | undefined;
    const yearMatch = q.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch) {
        year = yearMatch[1];
    }

    // Clean common search noise, phrases and typos
    q = q
        .replace(/\b(?:search\s+and\s+download|download\s+and\s+search|find\s+and\s+download|search\s+for|look\s+for|please\s+download|can\s+you\s+download|how many|how much|part is released|parts|part|till date|from internet|search|saerch|serach|download|downlaod|dwonlaod|dowload|dwnld|donwload|downlod|dwload|downlaoding|downloading|find|watch|get|play|stream|all seasons|all episodes|full movie|web series|series|tv show|show|movie|film|option\s*\d+|oad|ova|specials?)\b/gi, " ")
        .replace(/(?:\[|\(|\b)S\d{1,2}[\s._-]*E\d{1,2}(?:\]|\)|\b)/gi, " ")
        .replace(/(?:\[|\(|\b)Season\s*\d{1,2}(?:\]|\)|\b)/gi, " ")
        .replace(/(?:\[|\(|\b)S\d{1,2}(?:\]|\)|\b)/gi, " ")
        .replace(/\b(19\d{2}|20\d{2})\b/g, " ")
        .replace(/\b(?:4k|2160p|1080p|720p|480p|hdrip|ds4k|bluray|brrip|web[-_.\s]*dl|webrip|x264|x265|hevc|10bit|dual audio|org|dd5\.1|esubs?|complete)\b.*$/i, " ")
        .replace(/\b(?:4k|2160p|1080p|720p|480p|hdrip|ds4k|bluray|brrip|web[-_.\s]*dl|webrip|x264|x265|hevc|10bit|dual audio|org|dd5\.1|esubs?|complete)\b/gi, " ")
        .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, " ") // Remove bracketed tags like [Hindi (ORG 2.0) & English]
        .replace(/[\(\)\[\]\{\}\<\>:]/g, " ")
        .replace(/[:\-–—_]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    // Clean leading/trailing leftover conjunctions/prepositions (e.g. "and Love Oh Love" -> "Love Oh Love")
    q = q.replace(/^(?:and|for|the|to|with|in|a|an)\s+/i, "")
         .replace(/\s+(?:and|for|to|with|in)$/i, "")
         .trim();

    return {
        title: q || query.trim(),
        year,
        season,
        episode,
        isSpecial,
    };
}

/**
 * Helper to score a TMDB candidate against a search target and target year
 */
function scoreCandidate(c: any, target: string, year?: string): number {
    let score = 0;
    const candTitle = (c.title || c.name || c.original_title || c.original_name || "").toLowerCase().trim();
    const cleanTarget = target.toLowerCase().trim();
    const candYear = (c.release_date || c.first_air_date || "").slice(0, 4);

    // 1. Title matching
    if (candTitle === cleanTarget) {
        score += 120; // Exact match!
    } else {
        const normCand = candTitle.replace(/[^a-z0-9]/g, "");
        const normTarget = cleanTarget.replace(/[^a-z0-9]/g, "");
        if (normCand && normCand === normTarget) {
            score += 110;
        } else if (normCand.startsWith(normTarget) || normTarget.startsWith(normCand)) {
            score += 60;
        } else if (candTitle.includes(cleanTarget) || cleanTarget.includes(candTitle)) {
            score += 40;
        } else {
            const tWords = cleanTarget.split(/\s+/).filter(w => w.length > 1);
            const matches = tWords.filter(w => candTitle.includes(w)).length;
            score += (matches / Math.max(tWords.length, 1)) * 30;
        }
    }

    // 2. Year matching
    if (year) {
        if (candYear === year) {
            score += 90; // Exact release year match
        } else if (candYear && Math.abs(parseInt(candYear, 10) - parseInt(year, 10)) <= 1) {
            score += 30; // Within 1 year
        } else if (candYear) {
            score -= 30; // Year mismatch
        }
    }

    // 3. Media Type Preference (Movies slightly favored for equal matches)
    if (c.media_type === "movie") {
        score += 15;
    }

    // 4. Popularity & Vote count weighting (ensures major titles are recognized)
    if (c.popularity) {
        score += Math.min(c.popularity * 0.2, 40);
    }
    if (c.vote_count) {
        if (c.vote_count > 1000) score += 30;
        else if (c.vote_count > 100) score += 20;
        else if (c.vote_count > 10) score += 10;
        else if (c.vote_count > 0) score += 3;
    }

    return score;
}

/**
 * Comprehensive Smart Media Lookup:
 * Searches TMDB, identifies if it is a movie or series, gets exact release year,
 * per-season counts, franchise/collection parts, synopsis, cast, and poster.
 */
export async function lookupMedia(rawQuery: string, optionalYear?: string | number): Promise<TMDBMediaLookupResult | null> {
    const { title: cleanTitle, year: extractedYear } = cleanMediaTitle(rawQuery);
    const searchTarget = cleanTitle || rawQuery.trim();
    const targetYear = optionalYear ? String(optionalYear) : extractedYear;

    console.log(`[TMDB] Looking up media for: "${rawQuery}" -> Cleaned: "${searchTarget}" (Year: ${targetYear || "none"})`);

    // 1. Check if it's a known movie franchise/collection (e.g., "Baahubali", "Harry Potter")
    const collectionSearch = await searchCollection(searchTarget);
    let matchedCollection: TMDBCollection | null = null;
    if (collectionSearch.results && collectionSearch.results.length > 0) {
        const topColl = collectionSearch.results[0];
        const collDetails = await getCollectionDetails(topColl.id);
        if (collDetails && collDetails.parts && collDetails.parts.length > 0) {
            matchedCollection = collDetails;
        }
    }

    // 2. Perform multi-search and direct movie search
    const [multi, movieDirect] = await Promise.all([
        searchMulti(searchTarget),
        searchMovie(searchTarget, targetYear)
    ]);

    const candidatesMap = new Map<string, any>();

    // Add multi-search candidates
    for (const r of (multi.results || [])) {
        if (r.media_type === "movie" || r.media_type === "tv") {
            candidatesMap.set(`${r.media_type}_${r.id}`, r);
        }
    }

    // Add movie direct search candidates
    for (const r of (movieDirect.results || [])) {
        const key = `movie_${r.id}`;
        if (!candidatesMap.has(key)) {
            candidatesMap.set(key, { ...r, media_type: "movie" });
        }
    }

    // If still empty, try direct TV search
    if (candidatesMap.size === 0) {
        const tvRes = await searchTV(searchTarget, targetYear);
        for (const r of (tvRes.results || [])) {
            candidatesMap.set(`tv_${r.id}`, { ...r, media_type: "tv" });
        }
    }

    const candidates = Array.from(candidatesMap.values());

    if (candidates.length === 0 && matchedCollection) {
        // We found a collection even if single movie didn't hit
        const parts = matchedCollection.parts.map(p => ({
            id: p.id,
            title: p.title,
            releaseDate: p.release_date || "",
            year: p.release_date ? p.release_date.slice(0, 4) : "",
            overview: p.overview,
        })).sort((a, b) => (a.releaseDate > b.releaseDate ? 1 : -1));

        return {
            found: true,
            type: "movie",
            id: matchedCollection.id,
            title: matchedCollection.name,
            originalTitle: matchedCollection.name,
            year: parts[0]?.year || "",
            releaseDate: parts[0]?.releaseDate || "",
            overview: matchedCollection.overview || `Movie franchise with ${parts.length} released parts.`,
            posterUrl: getTMDBImageUrl(matchedCollection.poster_path),
            backdropUrl: getTMDBImageUrl(matchedCollection.backdrop_path, "original"),
            rating: 8.0,
            voteCount: 100,
            genres: ["Action", "Adventure", "Drama"],
            directors: [],
            cast: [],
            collection: {
                id: matchedCollection.id,
                name: matchedCollection.name,
                partsCount: parts.length,
                parts,
            },
        };
    }

    if (candidates.length === 0) {
        return null;
    }

    // Rank candidates using scoreCandidate
    candidates.sort((a, b) => scoreCandidate(b, searchTarget, targetYear) - scoreCandidate(a, searchTarget, targetYear));
    const bestCandidate = candidates[0];

    // Process TV series
    if (bestCandidate.media_type === "tv") {
        const tv = await getTVDetails(bestCandidate.id);
        if (!tv) return null;

        const mainSeasons = (tv.seasons || []).filter((s: TMDBSeasonSummary) => s.season_number > 0);
        const seasons = mainSeasons.map((s: TMDBSeasonSummary) => ({
            seasonNumber: s.season_number,
            name: s.name,
            episodeCount: s.episode_count,
            airDate: s.air_date,
            overview: s.overview,
        }));

        const episodesPerSeason = seasons.map((s: any) => s.episodeCount);

        const cast = (tv.credits?.cast || []).slice(0, 5).map((c: TMDBCastMember) => c.name);
        const creators = (tv.created_by || []).map((c: any) => c.name);

        return {
            found: true,
            type: "series",
            id: tv.id,
            title: tv.name,
            originalTitle: tv.original_name || tv.name,
            year: tv.first_air_date ? tv.first_air_date.slice(0, 4) : "",
            releaseDate: tv.first_air_date || "",
            overview: tv.overview || "",
            posterUrl: getTMDBImageUrl(tv.poster_path),
            backdropUrl: getTMDBImageUrl(tv.backdrop_path, "original"),
            rating: tv.vote_average || 0,
            voteCount: tv.vote_count || 0,
            genres: (tv.genres || []).map((g: TMDBGenre) => g.name),
            directors: creators,
            cast,
            status: tv.status,
            totalSeasons: tv.number_of_seasons || seasons.length,
            totalEpisodes: tv.number_of_episodes || episodesPerSeason.reduce((a: number, b: number) => a + b, 0),
            seasons,
            episodesPerSeason,
        };
    }

    // Process Movie
    const movie = await getMovieDetails(bestCandidate.id);
    if (!movie) return null;

    const cast = (movie.credits?.cast || []).slice(0, 5).map((c: TMDBCastMember) => c.name);
    const directors = (movie.credits?.crew || [])
        .filter((c: TMDBCrewMember) => c.job === "Director")
        .map((c: TMDBCrewMember) => c.name);

    let collectionObj: any = null;
    if (movie.belongs_to_collection || matchedCollection) {
        const collId = movie.belongs_to_collection?.id || matchedCollection?.id;
        if (collId) {
            const collDetails = matchedCollection && matchedCollection.id === collId
                ? matchedCollection
                : await getCollectionDetails(collId);

            if (collDetails && collDetails.parts) {
                const parts = collDetails.parts.map(p => ({
                    id: p.id,
                    title: p.title,
                    releaseDate: p.release_date || "",
                    year: p.release_date ? p.release_date.slice(0, 4) : "",
                    overview: p.overview,
                })).sort((a, b) => (a.releaseDate > b.releaseDate ? 1 : -1));

                collectionObj = {
                    id: collDetails.id,
                    name: collDetails.name,
                    partsCount: parts.length,
                    parts,
                };
            }
        }
    }

    return {
        found: true,
        type: "movie",
        id: movie.id,
        title: movie.title,
        originalTitle: movie.original_title || movie.title,
        year: movie.release_date ? movie.release_date.slice(0, 4) : "",
        releaseDate: movie.release_date || "",
        overview: movie.overview || "",
        posterUrl: getTMDBImageUrl(movie.poster_path),
        backdropUrl: getTMDBImageUrl(movie.backdrop_path, "original"),
        rating: movie.vote_average || 0,
        voteCount: movie.vote_count || 0,
        genres: (movie.genres || []).map((g: TMDBGenre) => g.name),
        directors,
        cast,
        runtime: movie.runtime || 0,
        collection: collectionObj,
    };
}

/**
 * Specifically get TV series season & episode details
 */
export async function getSeriesSeasonsAndEpisodes(title: string): Promise<{
    found: boolean;
    title: string;
    totalSeasons: number;
    totalEpisodes: number;
    seasons: Array<{ seasonNumber: number; name: string; episodeCount: number; airDate?: string }>;
    episodesPerSeason: number[];
}> {
    const lookup = await lookupMedia(title);
    if (lookup && lookup.type === "series" && lookup.seasons) {
        return {
            found: true,
            title: lookup.title,
            totalSeasons: lookup.totalSeasons || lookup.seasons.length,
            totalEpisodes: lookup.totalEpisodes || 0,
            seasons: lookup.seasons,
            episodesPerSeason: lookup.episodesPerSeason || lookup.seasons.map(s => s.episodeCount),
        };
    }

    // Try direct search
    const tvSearch = await searchTV(title);
    if (tvSearch.results && tvSearch.results.length > 0) {
        const tv = await getTVDetails(tvSearch.results[0].id);
        if (tv) {
            const mainSeasons = (tv.seasons || []).filter((s: TMDBSeasonSummary) => s.season_number > 0);
            const seasons = mainSeasons.map((s: TMDBSeasonSummary) => ({
                seasonNumber: s.season_number,
                name: s.name,
                episodeCount: s.episode_count,
                airDate: s.air_date,
            }));
            return {
                found: true,
                title: tv.name,
                totalSeasons: tv.number_of_seasons || seasons.length,
                totalEpisodes: tv.number_of_episodes || 0,
                seasons,
                episodesPerSeason: seasons.map((s: any) => s.episodeCount),
            };
        }
    }

    return {
        found: false,
        title,
        totalSeasons: 1,
        totalEpisodes: 10,
        seasons: [{ seasonNumber: 1, name: "Season 1", episodeCount: 10 }],
        episodesPerSeason: [10],
    };
}

/**
 * Get episode list for a specific season
 */
export async function getSeasonEpisodesList(title: string, seasonNumber: number): Promise<{
    found: boolean;
    title: string;
    seasonNumber: number;
    episodes: Array<{ episodeNumber: number; name: string; airDate?: string; overview?: string; runtime?: number }>;
}> {
    const lookup = await lookupMedia(title);
    if (!lookup) {
        return {
            found: false,
            title,
            seasonNumber,
            episodes: Array.from({ length: 10 }, (_, i) => ({ episodeNumber: i + 1, name: `Episode ${i + 1}` })),
        };
    }

    const seasonData = await getSeasonDetails(lookup.id, seasonNumber);
    if (seasonData && seasonData.episodes && seasonData.episodes.length > 0) {
        return {
            found: true,
            title: lookup.title,
            seasonNumber,
            episodes: seasonData.episodes.map(e => ({
                episodeNumber: e.episode_number,
                name: e.name || `Episode ${e.episode_number}`,
                airDate: e.air_date,
                overview: e.overview,
                runtime: e.runtime,
            })),
        };
    }

    const count = lookup.episodesPerSeason?.[seasonNumber - 1] || 10;
    return {
        found: true,
        title: lookup.title,
        seasonNumber,
        episodes: Array.from({ length: count }, (_, i) => ({ episodeNumber: i + 1, name: `Episode ${i + 1}` })),
    };
}

// ─── INDIAN OTT RELEASES DISCOVERY (Bollywood & South Indian Cinema) ───

export interface OTTProviderInfo {
    id: number;
    name: string;
    logoUrl: string | null;
    type: "flatrate" | "rent" | "buy" | "free" | "ads";
}

export interface IndianOTTReleaseItem {
    tmdbId: number;
    mediaType?: "movie" | "series";
    title: string;
    originalTitle: string;
    originalLanguage: string;
    industry: string;
    releaseDate: string;
    ottReleaseDate?: string;
    trailerKey?: string;
    year: string;
    overview: string;
    posterUrl: string | null;
    backdropUrl: string | null;
    rating: number;
    voteCount: number;
    popularity: number;
    providers: OTTProviderInfo[];
    latestSeason?: number;
    jellyfinExists?: boolean;
}

export function mapLanguageToIndustry(lang: string): { industry: string; label: string } {
    const lower = (lang || "").toLowerCase().trim();
    switch (lower) {
        case "hi":
            return { industry: "Bollywood", label: "Hindi • Bollywood" };
        case "te":
            return { industry: "Tollywood", label: "Telugu • Tollywood" };
        case "ta":
            return { industry: "Kollywood", label: "Tamil • South" };
        case "ml":
            return { industry: "Mollywood", label: "Malayalam • South" };
        case "kn":
            return { industry: "Sandalwood", label: "Kannada • South" };
        case "en":
            return { industry: "Hollywood", label: "English • Hollywood" };
        case "bn":
            return { industry: "Bengali", label: "Bengali Cinema" };
        case "pa":
            return { industry: "Pollywood", label: "Punjabi Cinema" };
        case "mr":
            return { industry: "Marathi", label: "Marathi Cinema" };
        case "ko":
            return { industry: "K-Drama", label: "Korean • K-Drama" };
        case "ja":
            return { industry: "Anime", label: "Japanese • Anime" };
        default:
            return { industry: "International", label: (lang || "Global").toUpperCase() };
    }
}

const OTT_STREAMING_PROVIDER_IDS = "8|119|2100|2336|122|337|220|232|237|350|532|309|315|515|1898|561|482|11|614|2792";
const OTT_MONETIZATION_TYPES = "flatrate|free|ads";
const NON_STREAMING_PROVIDER_IDS = new Set<number>([192, 2, 10, 9]); // Exclude YouTube & TVOD Rent/Buy stores
const DEFAULT_OTT_LANGUAGES = "hi|te|ta|ml|kn|en|bn|ko";

const INDIAN_REGIONAL_LANGUAGES = "hi|te|ta|ml|kn|bn";
const RETURNING_TV_EXCLUDED_GENRES = "10766,10763,10767,10764"; // Exclude Soap, News, Talk, Reality clutter
const MAX_SEASON_EPISODES_FOR_RETURNING_OTT = 45;

interface TVSeriesOTTMeta {
    providers: OTTProviderInfo[];
    latestSeasonNumber: number | null;
    latestSeasonAirDate: string | null;
    latestSeasonEpisodeCount: number;
    timestamp: number;
}

const providerCacheStore = new Map<string, { providers: OTTProviderInfo[]; timestamp: number }>();
const digitalDateCacheStore = new Map<number, { date: string | null; timestamp: number }>();
const tvSeriesMetaCacheStore = new Map<number, TVSeriesOTTMeta>();
const OTT_META_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function getCachedWatchProviders(pKey: string): OTTProviderInfo[] | null {
    const hit = providerCacheStore.get(pKey);
    if (hit && Date.now() - hit.timestamp < OTT_META_CACHE_TTL_MS) {
        return hit.providers;
    }
    return null;
}

function setCachedWatchProviders(pKey: string, providers: OTTProviderInfo[]) {
    if (providerCacheStore.size > 5000) {
        providerCacheStore.clear();
    }
    providerCacheStore.set(pKey, { providers, timestamp: Date.now() });
}

function extractINStreamingProviders(inRegion: any): OTTProviderInfo[] {
    if (!inRegion) return [];
    const providersList: OTTProviderInfo[] = [];
    const seenIds = new Set<number>();

    const addProviders = (list: any[], type: OTTProviderInfo["type"]) => {
        if (!Array.isArray(list)) return;
        for (const p of list) {
            if (!p || !p.provider_id || NON_STREAMING_PROVIDER_IDS.has(p.provider_id)) continue;
            if (!seenIds.has(p.provider_id)) {
                seenIds.add(p.provider_id);
                providersList.push({
                    id: p.provider_id,
                    name: p.provider_name,
                    logoUrl: getTMDBImageUrl(p.logo_path, "w300"),
                    type,
                });
            }
        }
    };

    addProviders(inRegion.flatrate, "flatrate");
    addProviders(inRegion.ads, "ads");
    addProviders(inRegion.free, "free");
    return providersList;
}

async function fetchTVSeriesOTTMeta(seriesId: number): Promise<TVSeriesOTTMeta> {
    const cached = tvSeriesMetaCacheStore.get(seriesId);
    if (cached && Date.now() - cached.timestamp < OTT_META_CACHE_TTL_MS) {
        return cached;
    }

    const today = new Date().toISOString().split("T")[0];
    try {
        const data = await tmdbFetch(`/tv/${seriesId}`, { append_to_response: "watch/providers" });
        const providers = extractINStreamingProviders(data?.["watch/providers"]?.results?.IN);
        setCachedWatchProviders(`series_${seriesId}`, providers);

        const releasedSeasons = (Array.isArray(data?.seasons) ? data.seasons : [])
            .filter((sn: any) => Number(sn.season_number) > 0 && sn.air_date && String(sn.air_date).slice(0, 10) <= today)
            .sort((a: any, b: any) => {
                const dateCmp = String(a.air_date).slice(0, 10).localeCompare(String(b.air_date).slice(0, 10));
                if (dateCmp !== 0) return dateCmp;
                return Number(a.season_number) - Number(b.season_number);
            });

        const latestSeason = releasedSeasons[releasedSeasons.length - 1];
        const meta: TVSeriesOTTMeta = {
            providers,
            latestSeasonNumber: latestSeason ? Number(latestSeason.season_number) : null,
            latestSeasonAirDate: latestSeason ? String(latestSeason.air_date).slice(0, 10) : null,
            latestSeasonEpisodeCount: latestSeason ? Number(latestSeason.episode_count || 0) : 0,
            timestamp: Date.now(),
        };

        if (tvSeriesMetaCacheStore.size > 5000) tvSeriesMetaCacheStore.clear();
        tvSeriesMetaCacheStore.set(seriesId, meta);
        return meta;
    } catch (err: any) {
        console.warn(`[TMDB] TV series OTT metadata error for ${seriesId}:`, err.message);
        return {
            providers: [],
            latestSeasonNumber: null,
            latestSeasonAirDate: null,
            latestSeasonEpisodeCount: 0,
            timestamp: Date.now(),
        };
    }
}

/**
 * Shared fetcher for verified India (IN) OTT streaming providers ONLY (flatrate, free, ads).
 * Deliberately excludes TVOD rent/buy stores and YouTube.
 */
async function fetchStreamingWatchProviders(mediaType: "movie" | "series", tmdbId: number): Promise<OTTProviderInfo[]> {
    if (mediaType === "series") {
        const meta = await fetchTVSeriesOTTMeta(tmdbId);
        return meta.providers;
    }

    const cacheKey = `${mediaType}_${tmdbId}`;
    const cached = getCachedWatchProviders(cacheKey);
    if (cached !== null) return cached;

    try {
        const data = await tmdbFetch(`/movie/${tmdbId}/watch/providers`);
        const providersList = extractINStreamingProviders(data?.results?.IN);
        setCachedWatchProviders(cacheKey, providersList);
        return providersList;
    } catch (err: any) {
        console.warn(`[TMDB] Streaming watch providers lookup error for ${mediaType} ${tmdbId}:`, err.message);
        return [];
    }
}

/**
 * Fetch Watch Providers for India (IN) for a specific TMDB movie (streaming OTT only)
 */
export async function getMovieWatchProviders(movieId: number): Promise<OTTProviderInfo[]> {
    return fetchStreamingWatchProviders("movie", movieId);
}

/**
 * Fetch Watch Providers in India (IN) for a TV series (streaming OTT only)
 */
export async function getTVWatchProviders(seriesId: number): Promise<OTTProviderInfo[]> {
    return fetchStreamingWatchProviders("series", seriesId);
}

/**
 * Fetch earliest digital/OTT streaming release date (type: 4) from TMDB (cached)
 */
export async function getMovieDigitalReleaseDate(movieId: number): Promise<string | null> {
    const cached = digitalDateCacheStore.get(movieId);
    if (cached && Date.now() - cached.timestamp < OTT_META_CACHE_TTL_MS) {
        return cached.date;
    }

    try {
        const data = await tmdbFetch(`/movie/${movieId}/release_dates`);
        if (!data || !Array.isArray(data.results)) {
            digitalDateCacheStore.set(movieId, { date: null, timestamp: Date.now() });
            return null;
        }

        const inRegion = data.results.find((r: any) => r.iso_3166_1 === "IN");
        const usRegion = data.results.find((r: any) => r.iso_3166_1 === "US");
        const candidates = [inRegion, usRegion, ...data.results.filter((r: any) => r !== inRegion && r !== usRegion)];

        for (const reg of candidates) {
            if (!reg || !Array.isArray(reg.release_dates)) continue;
            const digitalDates = reg.release_dates
                .filter((d: any) => d.type === 4 && d.release_date)
                .map((d: any) => String(d.release_date).slice(0, 10))
                .sort();
            if (digitalDates.length > 0) {
                const picked = digitalDates[0];
                if (digitalDateCacheStore.size > 5000) digitalDateCacheStore.clear();
                digitalDateCacheStore.set(movieId, { date: picked, timestamp: Date.now() });
                return picked;
            }
        }
        digitalDateCacheStore.set(movieId, { date: null, timestamp: Date.now() });
        return null;
    } catch {
        return null;
    }
}

/**
 * Fetch official YouTube trailer key from TMDB
 */
export async function getMediaTrailerKey(id: number, type: "movie" | "tv" = "movie"): Promise<string | null> {
    try {
        const data = await tmdbFetch(`/${type}/${id}/videos`);
        if (!data || !Array.isArray(data.results)) return null;

        const ytVideos = data.results.filter((v: any) => v.site === "YouTube" && v.key);
        if (!ytVideos.length) return null;

        const officialTrailer = ytVideos.find((v: any) => v.type === "Trailer" && v.official);
        if (officialTrailer) return officialTrailer.key;

        const anyTrailer = ytVideos.find((v: any) => v.type === "Trailer");
        if (anyTrailer) return anyTrailer.key;

        const teaser = ytVideos.find((v: any) => v.type === "Teaser");
        if (teaser) return teaser.key;

        return ytVideos[0].key;
    } catch {
        return null;
    }
}

/**
 * Discover newly released movies on OTT platforms across Bollywood, Tollywood, South Cinema, Hollywood, etc.
 */
export async function discoverIndianOTTReleases(options: {
    daysBack?: number;
    page?: number;
    language?: string;
    sortBy?: string;
} = {}): Promise<{
    results: IndianOTTReleaseItem[];
    totalResults: number;
    totalPages: number;
    page: number;
}> {
    const daysBack = options.daysBack !== undefined ? options.daysBack : 90;
    const page = options.page || 1;
    const sortBy = options.sortBy || "primary_release_date.desc";

    const now = new Date();
    const pastDate = new Date();
    pastDate.setDate(now.getDate() - (daysBack > 0 ? daysBack : 1));

    const fromDate = pastDate.toISOString().split("T")[0];
    const toDate = now.toISOString().split("T")[0];

    const ottProviders = OTT_STREAMING_PROVIDER_IDS;
    // Bollywood (hi), Tollywood (te), South (ta, ml, kn), Hollywood (en), Bengali (bn), K-Drama (ko)
    const targetLanguages = options.language || DEFAULT_OTT_LANGUAGES;

    console.log(`[TMDB] Discovering OTT movie releases (${fromDate} to ${toDate}, page: ${page}, langs: ${targetLanguages})`);

    const data = await tmdbFetch("/discover/movie", {
        watch_region: "IN",
        with_watch_providers: ottProviders,
        with_watch_monetization_types: OTT_MONETIZATION_TYPES,
        with_release_type: "4",
        with_original_language: targetLanguages,
        "release_date.gte": fromDate,
        "release_date.lte": toDate,
        sort_by: sortBy === "primary_release_date.desc" ? "release_date.desc" : sortBy,
        page,
    });

    if (!data || !Array.isArray(data.results)) {
        return { results: [], totalResults: 0, totalPages: 0, page };
    }

    const items = (await Promise.all(data.results.map(async (m: any): Promise<IndianOTTReleaseItem | null> => {
        const { industry } = mapLanguageToIndustry(m.original_language);
        const year = m.release_date ? m.release_date.slice(0, 4) : "";

        const [providers, ottReleaseDate, trailerKey] = await Promise.all([
            getMovieWatchProviders(m.id),
            getMovieDigitalReleaseDate(m.id),
            getMediaTrailerKey(m.id, "movie")
        ]);

        if (providers.length === 0) return null;
        if (ottReleaseDate && ottReleaseDate > toDate) return null;

        return {
            tmdbId: m.id,
            mediaType: "movie",
            title: m.title,
            originalTitle: m.original_title || m.title,
            originalLanguage: m.original_language || "hi",
            industry,
            releaseDate: m.release_date || "",
            ottReleaseDate: ottReleaseDate || m.release_date || "",
            trailerKey: trailerKey || undefined,
            year,
            overview: m.overview || "",
            posterUrl: getTMDBImageUrl(m.poster_path, "w500"),
            backdropUrl: getTMDBImageUrl(m.backdrop_path, "original"),
            rating: m.vote_average || 0,
            voteCount: m.vote_count || 0,
            popularity: m.popularity || 0,
            providers,
        };
    }))).filter((x): x is IndianOTTReleaseItem => x !== null);

    return {
        results: items,
        totalResults: data.total_results || items.length,
        totalPages: data.total_pages || 1,
        page: data.page || page,
    };
}

function mapRawTVDiscoveryItem(s: any): IndianOTTReleaseItem {
    const { industry } = mapLanguageToIndustry(s.original_language);
    const firstAir = s.first_air_date ? String(s.first_air_date).slice(0, 10) : "";
    return {
        tmdbId: s.id,
        mediaType: "series",
        title: s.name || s.original_name || "Untitled",
        originalTitle: s.original_name || s.name || "Untitled",
        originalLanguage: s.original_language || "hi",
        industry,
        releaseDate: firstAir,
        ottReleaseDate: firstAir,
        year: firstAir ? firstAir.slice(0, 4) : "",
        overview: s.overview || "",
        posterUrl: getTMDBImageUrl(s.poster_path, "w500"),
        backdropUrl: getTMDBImageUrl(s.backdrop_path, "original"),
        rating: s.vote_average || 0,
        voteCount: s.vote_count || 0,
        popularity: s.popularity || 0,
        providers: [],
    };
}

async function discoverReturningOTTSeriesRaw(options: {
    fromDate: string;
    toDate: string;
    targetLanguages: string;
    ottProviders: string;
    page?: number;
    extraParams?: Record<string, any>;
}): Promise<any[]> {
    const page = options.page || 1;
    const baseParams: Record<string, any> = {
        watch_region: "IN",
        with_watch_providers: options.ottProviders,
        with_watch_monetization_types: OTT_MONETIZATION_TYPES,
        without_genres: RETURNING_TV_EXCLUDED_GENRES,
        "air_date.gte": options.fromDate,
        "air_date.lte": options.toDate,
        sort_by: "popularity.desc",
        page,
        ...(options.extraParams || {}),
    };

    const queries = [
        tmdbFetch("/discover/tv", { ...baseParams, with_original_language: options.targetLanguages }),
    ];

    if (options.targetLanguages === DEFAULT_OTT_LANGUAGES) {
        queries.push(
            tmdbFetch("/discover/tv", { ...baseParams, with_original_language: INDIAN_REGIONAL_LANGUAGES })
        );
    }

    const responses = await Promise.all(queries);
    const byId = new Map<number, any>();
    // Prioritize Indian regional hits first so returning local shows are never crowded out
    for (let i = responses.length - 1; i >= 0; i--) {
        for (const item of responses[i]?.results || []) {
            if (item?.id && !byId.has(item.id)) {
                byId.set(item.id, item);
            }
        }
    }
    return Array.from(byId.values());
}

/**
 * Discover newly released TV series & returning new seasons on OTT platforms (e.g. Panchayat S05)
 */
export async function discoverOTTSeries(options: {
    daysBack?: number;
    page?: number;
    language?: string;
    sortBy?: string;
} = {}): Promise<{
    results: IndianOTTReleaseItem[];
    totalResults: number;
    totalPages: number;
    page: number;
}> {
    const daysBack = options.daysBack !== undefined ? options.daysBack : 90; // last 3 months
    const page = options.page || 1;
    const sortBy = options.sortBy || "first_air_date.desc";

    const now = new Date();
    const pastDate = new Date();
    pastDate.setDate(now.getDate() - (daysBack > 0 ? daysBack : 1));

    const fromDate = pastDate.toISOString().split("T")[0];
    const toDate = now.toISOString().split("T")[0];

    const ottProviders = OTT_STREAMING_PROVIDER_IDS;
    const targetLanguages = options.language || DEFAULT_OTT_LANGUAGES;

    console.log(`[TMDB] Discovering OTT series & new seasons (${fromDate} to ${toDate}, page: ${page}, langs: ${targetLanguages})`);

    const [data, returningRaw] = await Promise.all([
        tmdbFetch("/discover/tv", {
            watch_region: "IN",
            with_watch_providers: ottProviders,
            with_watch_monetization_types: OTT_MONETIZATION_TYPES,
            with_original_language: targetLanguages,
            "first_air_date.gte": fromDate,
            "first_air_date.lte": toDate,
            sort_by: sortBy,
            page,
        }),
        page <= 2
            ? discoverReturningOTTSeriesRaw({ fromDate, toDate, targetLanguages, ottProviders, page })
            : Promise.resolve([]),
    ]);

    const firstAirIds = new Set<number>();
    const rawCombined: IndianOTTReleaseItem[] = [];
    const seenIds = new Set<number>();

    for (const s of data?.results || []) {
        if (!s?.id) continue;
        firstAirIds.add(s.id);
        seenIds.add(s.id);
        rawCombined.push(mapRawTVDiscoveryItem(s));
    }

    const returningOnlyMinDate = new Map<number, string>();
    for (const s of returningRaw.slice(0, 20)) {
        if (!s?.id || seenIds.has(s.id)) continue;
        seenIds.add(s.id);
        if (!firstAirIds.has(s.id)) {
            returningOnlyMinDate.set(s.id, fromDate);
        }
        rawCombined.push(mapRawTVDiscoveryItem(s));
    }

    if (rawCombined.length === 0) {
        return { results: [], totalResults: 0, totalPages: 0, page };
    }

    const items = await filterAndEnrichVerifiedOTTItems(rawCombined, "all", undefined, returningOnlyMinDate);
    items.sort((a, b) => (b.ottReleaseDate || b.releaseDate || "").localeCompare(a.ottReleaseDate || a.releaseDate || ""));

    return {
        results: items,
        totalResults: Math.max(data?.total_results || 0, items.length),
        totalPages: data?.total_pages || 1,
        page: data?.page || page,
    };
}

/**
 * Synchronize newly discovered OTT movie & TV series releases from TMDB into PostgreSQL
 */
export async function syncIndianOTTReleasesToDB(options: {
    daysBack?: number;
    pageLimit?: number;
} = {}): Promise<{
    totalFetched: number;
    newlyAdded: number;
    updated: number;
}> {
    const daysBack = options.daysBack !== undefined ? options.daysBack : 90;
    const pageLimit = options.pageLimit || (daysBack >= 90 ? 4 : 2);

    const { db, schema } = await import("../db/index.js");
    const { checkMovieExists, checkSeriesExists } = await import("../jellyfin/client.js");
    const { eq, and } = await import("drizzle-orm");

    let totalFetched = 0;
    let newlyAdded = 0;
    let updated = 0;

    const syncItems = async (items: IndianOTTReleaseItem[]) => {
        for (const item of items) {
            totalFetched++;
            const mediaType = item.mediaType || "movie";

            let jellyfinExists = false;
            try {
                if (mediaType === "series") {
                    const jf = await checkSeriesExists(item.title);
                    jellyfinExists = jf.exists;
                } else {
                    const jf = await checkMovieExists(item.title, item.year);
                    jellyfinExists = jf.exists;
                }
            } catch {}

            const existing = await db
                .select({ id: schema.ottReleases.id })
                .from(schema.ottReleases)
                .where(and(
                    eq(schema.ottReleases.tmdbId, item.tmdbId),
                    eq(schema.ottReleases.mediaType, mediaType)
                ))
                .limit(1);

            if (existing.length > 0) {
                await db
                    .update(schema.ottReleases)
                    .set({
                        title: item.title,
                        mediaType,
                        originalTitle: item.originalTitle,
                        originalLanguage: item.originalLanguage,
                        industry: item.industry,
                        releaseDate: item.releaseDate,
                        ottReleaseDate: item.ottReleaseDate || item.releaseDate,
                        trailerKey: item.trailerKey || null,
                        year: item.year,
                        overview: item.overview,
                        posterUrl: item.posterUrl,
                        backdropUrl: item.backdropUrl,
                        rating: item.rating,
                        voteCount: item.voteCount,
                        popularity: item.popularity,
                        providers: item.providers,
                        jellyfinExists,
                        updatedAt: new Date(),
                    })
                    .where(and(
                        eq(schema.ottReleases.tmdbId, item.tmdbId),
                        eq(schema.ottReleases.mediaType, mediaType)
                    ));
                updated++;
            } else {
                await db.insert(schema.ottReleases).values({
                    tmdbId: item.tmdbId,
                    mediaType,
                    title: item.title,
                    originalTitle: item.originalTitle,
                    originalLanguage: item.originalLanguage,
                    industry: item.industry,
                    releaseDate: item.releaseDate,
                    ottReleaseDate: item.ottReleaseDate || item.releaseDate,
                    trailerKey: item.trailerKey || null,
                    year: item.year,
                    overview: item.overview,
                    posterUrl: item.posterUrl,
                    backdropUrl: item.backdropUrl,
                    rating: item.rating,
                    voteCount: item.voteCount,
                    popularity: item.popularity,
                    providers: item.providers,
                    jellyfinExists,
                });
                newlyAdded++;
            }
        }
    };

    // 1. Sync Movies across Bollywood, Tollywood, South Cinema, Hollywood
    for (let p = 1; p <= pageLimit; p++) {
        const discoverRes = await discoverIndianOTTReleases({ daysBack, page: p });
        if (!discoverRes.results.length) break;
        await syncItems(discoverRes.results);
        if (p >= discoverRes.totalPages) break;
    }

    // 2. Sync TV Shows / Series across Bollywood, Tollywood, South Cinema, Hollywood (last 3 months)
    for (let p = 1; p <= pageLimit; p++) {
        const seriesRes = await discoverOTTSeries({ daysBack, page: p });
        if (!seriesRes.results.length) break;
        await syncItems(seriesRes.results);
        if (p >= seriesRes.totalPages) break;
    }

    console.log(`[TMDB SYNC] OTT sync completed: ${totalFetched} processed (${newlyAdded} added, ${updated} updated)`);
    return { totalFetched, newlyAdded, updated };
}

// ─── CURATED TRENDING & POPULAR OTT MEDIA DISCOVERY ───

export type ScraperAvailabilityFilterFn = (
    items: IndianOTTReleaseItem[],
    deepCheck?: boolean
) => Promise<IndianOTTReleaseItem[]>;

export interface CuratedOTTOptions {
    mode: "trending" | "popular";
    window?: "3m" | "12m" | "10y";
    type?: "all" | "movie" | "series";
    industry?: "all" | "bollywood" | "tollywood" | "south" | "hollywood" | "k-drama";
    limit?: number; // up to 100
    page?: number;
    search?: string;
    availabilityCheck?: ScraperAvailabilityFilterFn;
    availabilityCacheKey?: string;
}

const curatedMediaCache = new Map<string, { data: IndianOTTReleaseItem[]; timestamp: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface ComprehensiveCatalogPool {
    items: IndianOTTReleaseItem[];
    itemKeys: Set<string>;
    seenRawKeys: Set<string>;
    nextTmdbPage: number;
    maxMoviePages: number;
    maxTvPages: number;
    tmdbTotalResults: number;
    timestamp: number;
}

const comprehensiveCatalogCache = new Map<string, ComprehensiveCatalogPool>();
const comprehensiveCatalogInflight = new Map<string, Promise<ComprehensiveOTTResult>>();
const COMPREHENSIVE_POOL_TTL_MS = 20 * 60 * 1000;

export function clearComprehensiveCatalogCache() {
    comprehensiveCatalogCache.clear();
    curatedMediaCache.clear();
}

/**
 * Resolves a provider filter label (e.g. "netflix", "prime", "hotstar", "jio") into TMDB India provider IDs
 */
function resolveTMDBProviderIds(provider: string): string {
    const p = (provider || "").toLowerCase().trim();
    if (!p || p === "all") return OTT_STREAMING_PROVIDER_IDS;
    if (p.includes("netflix")) return "8";
    if (p.includes("prime") || p.includes("amazon")) return "119|2100|1898|2792";
    if (p.includes("hotstar") || p.includes("disney") || p.includes("jio")) return "2336|122|337|220";
    if (p.includes("zee")) return "232";
    if (p.includes("sony")) return "237|2792";
    if (p.includes("apple")) return "350";
    if (p.includes("aha")) return "532";
    if (p.includes("sun")) return "309";
    if (p.includes("hoichoi")) return "315";
    if (p.includes("mx")) return "515|1898";
    return OTT_STREAMING_PROVIDER_IDS;
}

/**
 * Enriches candidate media items with real IN watch providers & digital/season release dates and strictly
 * removes any item that is NOT released on any streaming OTT platform (flatrate/free/ads).
 */
async function filterAndEnrichVerifiedOTTItems(
    items: IndianOTTReleaseItem[],
    providerFilter = "all",
    maxItems?: number,
    returningSeriesMinAirDate?: Map<number, string>
): Promise<IndianOTTReleaseItem[]> {
    if (!items || items.length === 0) return [];
    const today = new Date().toISOString().split("T")[0];
    const pFilter = (providerFilter || "all").toLowerCase().trim();

    const matchesProviderFilter = (providers: OTTProviderInfo[]) => {
        if (!pFilter || pFilter === "all") return true;
        return providers.some(p => {
            const n = (p.name || "").toLowerCase();
            if (pFilter.includes("hotstar") || pFilter.includes("jio") || pFilter.includes("disney")) {
                return n.includes("hotstar") || n.includes("jio") || n.includes("disney");
            }
            if (pFilter.includes("prime") || pFilter.includes("amazon")) {
                return n.includes("prime") || n.includes("amazon");
            }
            return n.includes(pFilter);
        });
    };

    const enriched = await Promise.all(
        items.map(async (item): Promise<IndianOTTReleaseItem | null> => {
            const mediaType = item.mediaType === "series" ? "series" : "movie";
            const baseRel = (item.releaseDate || "").slice(0, 10);

            if (mediaType === "series") {
                const tvMeta = await fetchTVSeriesOTTMeta(item.tmdbId);
                if (tvMeta.providers.length === 0 || !matchesProviderFilter(tvMeta.providers)) {
                    return null;
                }

                const minSeasonAirDate = returningSeriesMinAirDate?.get(item.tmdbId);
                if (minSeasonAirDate) {
                    if (
                        !tvMeta.latestSeasonAirDate ||
                        tvMeta.latestSeasonAirDate < minSeasonAirDate ||
                        tvMeta.latestSeasonAirDate > today ||
                        tvMeta.latestSeasonEpisodeCount > MAX_SEASON_EPISODES_FOR_RETURNING_OTT
                    ) {
                        return null;
                    }
                }

                const effectiveOttDate = tvMeta.latestSeasonAirDate || baseRel;
                if (!effectiveOttDate || effectiveOttDate > today) {
                    return null;
                }

                return {
                    ...item,
                    releaseDate: baseRel || effectiveOttDate,
                    ottReleaseDate: effectiveOttDate,
                    year: effectiveOttDate.slice(0, 4) || item.year,
                    latestSeason: tvMeta.latestSeasonNumber || item.latestSeason,
                    providers: tvMeta.providers,
                };
            }

            const [providers, digDate] = await Promise.all([
                fetchStreamingWatchProviders("movie", item.tmdbId),
                getMovieDigitalReleaseDate(item.tmdbId),
            ]);

            if (!providers || providers.length === 0 || !matchesProviderFilter(providers)) {
                return null;
            }

            if (!baseRel || baseRel > today) {
                return null;
            }
            if (digDate && digDate > today) {
                return null;
            }

            return {
                ...item,
                ottReleaseDate: digDate || baseRel,
                providers,
            };
        })
    );

    const verified = enriched.filter((x): x is IndianOTTReleaseItem => x !== null);
    return maxItems ? verified.slice(0, maxItems) : verified;
}

export async function fetchCuratedOTTMedia(options: CuratedOTTOptions): Promise<{
    items: IndianOTTReleaseItem[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}> {
    const mode = options.mode || "trending";
    const window = options.window || "3m";
    const type = options.type || "all";
    const industry = (options.industry || "all").toLowerCase();
    const limit = Math.min(100, Math.max(1, options.limit || 100));
    const page = Math.max(1, options.page || 1);
    const pageSize = 24;
    const search = (options.search || "").trim().toLowerCase();

    const cacheKey = `${mode}_${window}_${type}_${industry}_${options.availabilityCacheKey || "all"}`;
    const now = Date.now();

    let allItems: IndianOTTReleaseItem[] = [];

    const cached = curatedMediaCache.get(cacheKey);
    if (cached && (now - cached.timestamp < CACHE_TTL_MS)) {
        allItems = cached.data;
    } else {
        // Compute date range
        const nowDate = new Date();
        const pastDate = new Date();
        if (window === "10y") {
            pastDate.setFullYear(nowDate.getFullYear() - 10);
        } else if (window === "12m") {
            pastDate.setFullYear(nowDate.getFullYear() - 1);
        } else {
            pastDate.setDate(nowDate.getDate() - 90); // default 3m
        }

        const fromDate = pastDate.toISOString().split("T")[0];
        const toDate = nowDate.toISOString().split("T")[0];

        // Language resolution
        let targetLanguages = DEFAULT_OTT_LANGUAGES;
        if (industry === "bollywood") targetLanguages = "hi";
        else if (industry === "tollywood") targetLanguages = "te";
        else if (industry === "south") targetLanguages = "te|ta|ml|kn";
        else if (industry === "hollywood") targetLanguages = "en";
        else if (industry === "k-drama" || industry === "kdrama") targetLanguages = "ko";

        const ottProviders = OTT_STREAMING_PROVIDER_IDS;

        const sortBy = mode === "popular" 
            ? (window === "10y" ? "vote_count.desc" : "popularity.desc") 
            : "popularity.desc";

        const movieParams = (p: number) => ({
            watch_region: "IN",
            with_watch_providers: ottProviders,
            with_watch_monetization_types: OTT_MONETIZATION_TYPES,
            with_release_type: "4",
            with_original_language: targetLanguages,
            "release_date.gte": fromDate,
            "release_date.lte": toDate,
            sort_by: sortBy,
            page: p,
            ...(mode === "popular" && window !== "10y" ? { "vote_count.gte": 5 } : {}),
            ...(mode === "popular" && window === "10y" ? { "vote_count.gte": 50 } : {}),
        });

        const tvParams = (p: number) => ({
            watch_region: "IN",
            with_watch_providers: ottProviders,
            with_watch_monetization_types: OTT_MONETIZATION_TYPES,
            with_original_language: targetLanguages,
            "first_air_date.gte": fromDate,
            "first_air_date.lte": toDate,
            sort_by: sortBy,
            page: p,
            ...(mode === "popular" && window !== "10y" ? { "vote_count.gte": 5 } : {}),
            ...(mode === "popular" && window === "10y" ? { "vote_count.gte": 50 } : {}),
        });

        const rawMovies: any[] = [];
        const rawTV: any[] = [];
        const returningRawTV: any[] = [];
        const includeReturningTV = window !== "10y" && type !== "movie";
        const returningMinDateMap = new Map<number, string>();

        if (type === "all") {
            const [m1, m2, m3, t1, t2, t3, retTV] = await Promise.all([
                tmdbFetch("/discover/movie", movieParams(1)),
                tmdbFetch("/discover/movie", movieParams(2)),
                tmdbFetch("/discover/movie", movieParams(3)),
                tmdbFetch("/discover/tv", tvParams(1)),
                tmdbFetch("/discover/tv", tvParams(2)),
                tmdbFetch("/discover/tv", tvParams(3)),
                includeReturningTV
                    ? discoverReturningOTTSeriesRaw({
                        fromDate,
                        toDate,
                        targetLanguages,
                        ottProviders,
                        page: 1,
                        extraParams: mode === "popular" ? { "vote_count.gte": 5 } : undefined,
                    })
                    : Promise.resolve([]),
            ]);
            if (m1?.results) rawMovies.push(...m1.results);
            if (m2?.results) rawMovies.push(...m2.results);
            if (m3?.results) rawMovies.push(...m3.results);
            if (t1?.results) rawTV.push(...t1.results);
            if (t2?.results) rawTV.push(...t2.results);
            if (t3?.results) rawTV.push(...t3.results);
            returningRawTV.push(...retTV.slice(0, 20));
        } else if (type === "movie") {
            const pages = await Promise.all([
                tmdbFetch("/discover/movie", movieParams(1)),
                tmdbFetch("/discover/movie", movieParams(2)),
                tmdbFetch("/discover/movie", movieParams(3)),
                tmdbFetch("/discover/movie", movieParams(4)),
                tmdbFetch("/discover/movie", movieParams(5)),
            ]);
            for (const res of pages) {
                if (res?.results) rawMovies.push(...res.results);
            }
        } else if (type === "series") {
            const [pages, retTV] = await Promise.all([
                Promise.all([
                    tmdbFetch("/discover/tv", tvParams(1)),
                    tmdbFetch("/discover/tv", tvParams(2)),
                    tmdbFetch("/discover/tv", tvParams(3)),
                    tmdbFetch("/discover/tv", tvParams(4)),
                    tmdbFetch("/discover/tv", tvParams(5)),
                ]),
                includeReturningTV
                    ? discoverReturningOTTSeriesRaw({
                        fromDate,
                        toDate,
                        targetLanguages,
                        ottProviders,
                        page: 1,
                        extraParams: mode === "popular" ? { "vote_count.gte": 5 } : undefined,
                    })
                    : Promise.resolve([]),
            ]);
            for (const res of pages) {
                if (res?.results) rawTV.push(...res.results);
            }
            returningRawTV.push(...retTV.slice(0, 25));
        }

        const firstAirTvIds = new Set(rawTV.map((s: any) => s?.id).filter(Boolean));
        for (const s of returningRawTV) {
            if (s?.id && !firstAirTvIds.has(s.id)) {
                returningMinDateMap.set(s.id, fromDate);
                rawTV.push(s);
            }
        }

        // Transform movies
        const transformedMovies: IndianOTTReleaseItem[] = rawMovies.map(m => {
            const { industry: ind } = mapLanguageToIndustry(m.original_language);
            return {
                tmdbId: m.id,
                mediaType: "movie",
                title: m.title,
                originalTitle: m.original_title || m.title,
                originalLanguage: m.original_language || "hi",
                industry: ind,
                releaseDate: m.release_date || "",
                ottReleaseDate: m.release_date || "",
                year: m.release_date ? m.release_date.slice(0, 4) : "",
                overview: m.overview || "",
                posterUrl: getTMDBImageUrl(m.poster_path, "w500"),
                backdropUrl: getTMDBImageUrl(m.backdrop_path, "original"),
                rating: m.vote_average || 0,
                voteCount: m.vote_count || 0,
                popularity: m.popularity || 0,
                providers: [],
            };
        });

        // Transform TV series
        const transformedTV: IndianOTTReleaseItem[] = rawTV.map(s => {
            const { industry: ind } = mapLanguageToIndustry(s.original_language);
            return {
                tmdbId: s.id,
                mediaType: "series",
                title: s.name,
                originalTitle: s.original_name || s.name,
                originalLanguage: s.original_language || "hi",
                industry: ind,
                releaseDate: s.first_air_date || "",
                ottReleaseDate: s.first_air_date || "",
                year: s.first_air_date ? s.first_air_date.slice(0, 4) : "",
                overview: s.overview || "",
                posterUrl: getTMDBImageUrl(s.poster_path, "w500"),
                backdropUrl: getTMDBImageUrl(s.backdrop_path, "original"),
                rating: s.vote_average || 0,
                voteCount: s.vote_count || 0,
                popularity: s.popularity || 0,
                providers: [],
            };
        });

        let combined = [...transformedMovies, ...transformedTV];

        if (mode === "popular" && window === "10y") {
            combined.sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0));
        } else {
            combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
        }

        // Deduplicate, verify scraper availability if configured, and enrich OTT streaming providers
        const seenIds = new Set<string>();
        const uniqueCandidates: IndianOTTReleaseItem[] = [];
        const candidateCap = options.availabilityCheck ? 220 : limit + 40;
        for (const item of combined) {
            const key = `${item.mediaType}_${item.tmdbId}`;
            if (!seenIds.has(key)) {
                seenIds.add(key);
                uniqueCandidates.push(item);
                if (uniqueCandidates.length >= candidateCap) break;
            }
        }

        const scraperMatchedCandidates = options.availabilityCheck
            ? await options.availabilityCheck(uniqueCandidates, false)
            : uniqueCandidates;

        allItems = await filterAndEnrichVerifiedOTTItems(scraperMatchedCandidates, "all", limit, returningMinDateMap);

        curatedMediaCache.set(cacheKey, { data: allItems, timestamp: now });
    }

    // Apply client search query if any
    let filtered = allItems;
    if (search) {
        filtered = allItems.filter(item => 
            (item.title && item.title.toLowerCase().includes(search)) ||
            (item.originalTitle && item.originalTitle.toLowerCase().includes(search))
        );
    }

    const total = filtered.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const offset = (page - 1) * pageSize;
    const pageItems = filtered.slice(offset, offset + pageSize);

    return {
        items: pageItems,
        total,
        page,
        pageSize,
        totalPages,
    };
}

export interface ComprehensiveOTTOptions {
    page?: number;
    limit?: number;
    type?: string; // "all" | "movie" | "series"
    industry?: string; // "all" | "bollywood" | "tollywood" | "south" | "hollywood" | "k-drama"
    provider?: string;
    sort?: string; // "date_desc" | "popularity_desc" | "rating_desc"
    search?: string;
    availabilityCheck?: ScraperAvailabilityFilterFn;
    availabilityCacheKey?: string;
}

export interface ComprehensiveOTTResult {
    results: IndianOTTReleaseItem[];
    totalResults: number;
    totalPages: number;
    page: number;
}

function sortComprehensiveOTTList(list: IndianOTTReleaseItem[], sort: string) {
    if (sort === "popularity_desc") {
        list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    } else if (sort === "rating_desc") {
        list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else {
        list.sort((a, b) => {
            const dateA = a.ottReleaseDate || a.releaseDate || "";
            const dateB = b.ottReleaseDate || b.releaseDate || "";
            return dateB.localeCompare(dateA);
        });
    }
}

/**
 * High-performance, comprehensive OTT media discovery across thousands of movies and TV shows
 * Supports deep pagination (up to 500 pages / 20,000+ streaming titles) and optional scraper availability filtering.
 */
export async function discoverComprehensiveOTTMedia(options: ComprehensiveOTTOptions = {}): Promise<ComprehensiveOTTResult> {
    const page = Math.min(500, Math.max(1, options.page || 1));
    const limit = Math.min(100, Math.max(1, options.limit || 24));
    const type = (options.type || "all").toLowerCase();
    const industry = (options.industry || "all").toLowerCase();
    const provider = (options.provider || "all").toLowerCase();
    const sort = (options.sort || "date_desc").toLowerCase();
    const search = (options.search || "").trim();

    // 1. Live TMDB Multi-search strictly filtered to items released on OTT streaming services + enabled scrapers
    if (search && search.length >= 2) {
        const searchData = await tmdbFetch("/search/multi", {
            query: search,
            page,
            include_adult: false,
        });

        if (!searchData || !Array.isArray(searchData.results)) {
            return { results: [], totalResults: 0, totalPages: 1, page };
        }

        const filtered = searchData.results.filter((item: any) => {
            if (item.media_type !== "movie" && item.media_type !== "tv") return false;
            if (type === "movie" && item.media_type !== "movie") return false;
            if (type === "series" && item.media_type !== "tv") return false;
            if (industry && industry !== "all") {
                const { industry: itemInd } = mapLanguageToIndustry(item.original_language);
                const normItemInd = itemInd.toLowerCase();
                if (industry === "k-drama" || industry === "kdrama") {
                    if (item.original_language !== "ko") return false;
                } else if (industry === "south") {
                    if (!["te", "ta", "ml", "kn"].includes(item.original_language)) return false;
                } else if (normItemInd !== industry) {
                    return false;
                }
            }
            return true;
        });

        const rawCandidates: IndianOTTReleaseItem[] = filtered.map((m: any) => {
            const isTv = m.media_type === "tv";
            const { industry: ind } = mapLanguageToIndustry(m.original_language);
            const releaseDate = isTv ? (m.first_air_date || "") : (m.release_date || "");
            const year = releaseDate ? releaseDate.slice(0, 4) : "";
            const title = isTv ? (m.name || m.original_name) : (m.title || m.original_title);

            return {
                tmdbId: m.id,
                mediaType: isTv ? "series" : "movie",
                title: title || "Untitled",
                originalTitle: isTv ? (m.original_name || m.name) : (m.original_title || m.title),
                originalLanguage: m.original_language || "en",
                industry: ind,
                releaseDate,
                ottReleaseDate: releaseDate,
                year,
                overview: m.overview || "",
                posterUrl: getTMDBImageUrl(m.poster_path, "w500"),
                backdropUrl: getTMDBImageUrl(m.backdrop_path, "original"),
                rating: m.vote_average || 0,
                voteCount: m.vote_count || 0,
                popularity: m.popularity || 0,
                providers: [],
            };
        });

        const scraperMatched = options.availabilityCheck
            ? await options.availabilityCheck(rawCandidates, true)
            : rawCandidates;

        const verifiedResults = await filterAndEnrichVerifiedOTTItems(scraperMatched, provider, limit);
        const totalSearchPages = Math.min(500, searchData.total_pages || 1);

        return {
            results: verifiedResults,
            totalResults: verifiedResults.length,
            totalPages: verifiedResults.length === 0 && page >= totalSearchPages ? page : totalSearchPages,
            page,
        };
    }

    // 2. Discover Catalog (Strictly verified OTT releases only — never unfiltered theatrical releases)
    const today = new Date().toISOString().split("T")[0];

    // Language targeting
    let targetLanguages = DEFAULT_OTT_LANGUAGES;
    if (industry === "bollywood") targetLanguages = "hi";
    else if (industry === "tollywood") targetLanguages = "te";
    else if (industry === "south") targetLanguages = "te|ta|ml|kn";
    else if (industry === "hollywood") targetLanguages = "en";
    else if (industry === "k-drama" || industry === "kdrama") targetLanguages = "ko";

    const ottProviders = resolveTMDBProviderIds(provider);

    // Movie discovery parameters — require digital release (type=4) + OTT streaming monetization
    const movieParams: Record<string, any> = {
        watch_region: "IN",
        with_watch_providers: ottProviders,
        with_watch_monetization_types: OTT_MONETIZATION_TYPES,
        with_release_type: "4",
        with_original_language: targetLanguages,
        "release_date.lte": today,
        page,
    };

    if (sort === "popularity_desc") {
        movieParams["sort_by"] = "popularity.desc";
    } else if (sort === "rating_desc") {
        movieParams["sort_by"] = "vote_average.desc";
        movieParams["vote_count.gte"] = 50;
    } else {
        movieParams["sort_by"] = "release_date.desc";
    }

    // TV discovery parameters — require released air date + OTT streaming monetization
    const tvParams: Record<string, any> = {
        watch_region: "IN",
        with_watch_providers: ottProviders,
        with_watch_monetization_types: OTT_MONETIZATION_TYPES,
        with_original_language: targetLanguages,
        "first_air_date.lte": today,
        page,
    };

    if (sort === "popularity_desc") {
        tvParams["sort_by"] = "popularity.desc";
    } else if (sort === "rating_desc") {
        tvParams["sort_by"] = "vote_average.desc";
        tvParams["vote_count.gte"] = 30;
    } else {
        tvParams["sort_by"] = "first_air_date.desc";
    }

    const mapMovie = (m: any): IndianOTTReleaseItem => {
        const { industry: ind } = mapLanguageToIndustry(m.original_language);
        const year = m.release_date ? m.release_date.slice(0, 4) : "";

        return {
            tmdbId: m.id,
            mediaType: "movie",
            title: m.title || m.original_title || "Untitled",
            originalTitle: m.original_title || m.title,
            originalLanguage: m.original_language || "hi",
            industry: ind,
            releaseDate: m.release_date || "",
            ottReleaseDate: m.release_date || "",
            year,
            overview: m.overview || "",
            posterUrl: getTMDBImageUrl(m.poster_path, "w500"),
            backdropUrl: getTMDBImageUrl(m.backdrop_path, "original"),
            rating: m.vote_average || 0,
            voteCount: m.vote_count || 0,
            popularity: m.popularity || 0,
            providers: [],
        };
    };

    const mapTV = (s: any): IndianOTTReleaseItem => {
        const { industry: ind } = mapLanguageToIndustry(s.original_language);
        const year = s.first_air_date ? s.first_air_date.slice(0, 4) : "";

        return {
            tmdbId: s.id,
            mediaType: "series",
            title: s.name || s.original_name || "Untitled",
            originalTitle: s.original_name || s.name,
            originalLanguage: s.original_language || "hi",
            industry: ind,
            releaseDate: s.first_air_date || "",
            ottReleaseDate: s.first_air_date || "",
            year,
            overview: s.overview || "",
            posterUrl: getTMDBImageUrl(s.poster_path, "w500"),
            backdropUrl: getTMDBImageUrl(s.backdrop_path, "original"),
            rating: s.vote_average || 0,
            voteCount: s.vote_count || 0,
            popularity: s.popularity || 0,
            providers: [],
        };
    };

    const pastSeasonDate = new Date();
    pastSeasonDate.setDate(pastSeasonDate.getDate() - 90);
    const seasonFromDate = pastSeasonDate.toISOString().split("T")[0];
    const shouldIncludeReturningSeasons = sort === "date_desc" && type !== "movie";

    // Scraper-verified catalog pool scan (incremental pagination + in-flight deduplication + TTL cache)
    if (options.availabilityCheck) {
        const availabilityCheck = options.availabilityCheck;
        const poolKey = `${type}:${industry}:${provider}:${sort}:${options.availabilityCacheKey || "default"}`;
        const inflightKey = `${poolKey}:p${page}:l${limit}`;

        const existingInflight = comprehensiveCatalogInflight.get(inflightKey);
        if (existingInflight) {
            return await existingInflight;
        }

        const runScan = async (): Promise<ComprehensiveOTTResult> => {
            const now = Date.now();
            if (comprehensiveCatalogCache.size > 40) {
                for (const [k, v] of comprehensiveCatalogCache) {
                    if (now - v.timestamp >= COMPREHENSIVE_POOL_TTL_MS) {
                        comprehensiveCatalogCache.delete(k);
                    }
                }
            }

            let pool = comprehensiveCatalogCache.get(poolKey);
            if (!pool || now - pool.timestamp >= COMPREHENSIVE_POOL_TTL_MS) {
                pool = {
                    items: [],
                    itemKeys: new Set<string>(),
                    seenRawKeys: new Set<string>(),
                    nextTmdbPage: 1,
                    maxMoviePages: type === "series" ? 0 : 500,
                    maxTvPages: type === "movie" ? 0 : 500,
                    tmdbTotalResults: 0,
                    timestamp: now,
                };
                comprehensiveCatalogCache.set(poolKey, pool);
            }

            const targetCount = page * limit;
            let batchesScanned = 0;
            const maxBatchesPerRequest = 4;

            while (
                pool.items.length < targetCount &&
                batchesScanned < maxBatchesPerRequest &&
                pool.nextTmdbPage <= Math.max(pool.maxMoviePages, pool.maxTvPages)
            ) {
                const p1 = pool.nextTmdbPage;
                const p2 = p1 + 1 <= Math.max(pool.maxMoviePages, pool.maxTvPages) ? p1 + 1 : null;
                const pageNums = p2 ? [p1, p2] : [p1];
                pool.nextTmdbPage += pageNums.length;
                batchesScanned++;

                const movieRequests = type !== "series"
                    ? pageNums
                        .filter(p => p <= pool!.maxMoviePages)
                        .map(p => tmdbFetch("/discover/movie", { ...movieParams, page: p }))
                    : [];
                const tvRequests = type !== "movie"
                    ? pageNums
                        .filter(p => p <= pool!.maxTvPages)
                        .map(p => tmdbFetch("/discover/tv", { ...tvParams, page: p }))
                    : [];
                const returningRequest = shouldIncludeReturningSeasons && p1 === 1
                    ? discoverReturningOTTSeriesRaw({
                        fromDate: seasonFromDate,
                        toDate: today,
                        targetLanguages,
                        ottProviders,
                        page: 1,
                    })
                    : Promise.resolve([]);

                const [moviePagesData, tvPagesData, returningRaw] = await Promise.all([
                    Promise.all(movieRequests),
                    Promise.all(tvRequests),
                    returningRequest,
                ]);

                let movieTotal = 0;
                let tvTotal = 0;
                const rawMovies: any[] = [];
                for (const md of moviePagesData) {
                    if (md) {
                        pool.maxMoviePages = Math.min(500, md.total_pages || pool.maxMoviePages);
                        movieTotal = Math.max(movieTotal, md.total_results || 0);
                        if (Array.isArray(md.results)) rawMovies.push(...md.results);
                    }
                }

                const rawTv: any[] = [];
                for (const td of tvPagesData) {
                    if (td) {
                        pool.maxTvPages = Math.min(500, td.total_pages || pool.maxTvPages);
                        tvTotal = Math.max(tvTotal, td.total_results || 0);
                        if (Array.isArray(td.results)) rawTv.push(...td.results);
                    }
                }
                if (movieTotal + tvTotal > 0) {
                    pool.tmdbTotalResults = movieTotal + tvTotal;
                }

                const firstAirIds = new Set(rawTv.map((s: any) => s?.id).filter(Boolean));
                const returningMinDateMap = new Map<number, string>();
                for (const s of (returningRaw || []).slice(0, 20)) {
                    if (s?.id && !firstAirIds.has(s.id)) {
                        firstAirIds.add(s.id);
                        returningMinDateMap.set(s.id, seasonFromDate);
                        rawTv.push(s);
                    }
                }

                const rawBatch: IndianOTTReleaseItem[] = [];
                for (const cand of [...rawMovies.map(mapMovie), ...rawTv.map(mapTV)]) {
                    const key = `${cand.mediaType}:${cand.tmdbId}`;
                    if (!pool.seenRawKeys.has(key)) {
                        pool.seenRawKeys.add(key);
                        rawBatch.push(cand);
                    }
                }

                if (rawBatch.length === 0) {
                    break;
                }

                // Filter raw candidates against configured scrapers BEFORE per-item TMDB provider calls
                const scraperMatched = await availabilityCheck(rawBatch, false);
                if (scraperMatched.length === 0) {
                    continue;
                }

                const verifiedBatch = await filterAndEnrichVerifiedOTTItems(
                    scraperMatched,
                    provider,
                    undefined,
                    returningMinDateMap
                );
                sortComprehensiveOTTList(verifiedBatch, sort);

                for (const item of verifiedBatch) {
                    const key = `${item.mediaType}:${item.tmdbId}`;
                    if (!pool.itemKeys.has(key)) {
                        pool.itemKeys.add(key);
                        pool.items.push(item);
                    }
                }
            }

            pool.timestamp = Date.now();
            const offset = (page - 1) * limit;
            const pageItems = pool.items.slice(offset, offset + limit);
            const exhausted = pool.nextTmdbPage > Math.max(pool.maxMoviePages, pool.maxTvPages);
            const knownTotalPages = Math.max(1, Math.ceil(pool.items.length / limit));
            const totalPages = exhausted
                ? Math.max(pageItems.length > 0 ? page : 1, knownTotalPages)
                : Math.max(page + 1, knownTotalPages + 1);

            return {
                results: pageItems,
                totalResults: exhausted ? pool.items.length : Math.max(pool.items.length, page * limit),
                totalPages,
                page,
            };
        };

        const scanPromise = runScan().finally(() => {
            comprehensiveCatalogInflight.delete(inflightKey);
        });
        comprehensiveCatalogInflight.set(inflightKey, scanPromise);
        return await scanPromise;
    }

    if (type === "movie") {
        const movieData = await tmdbFetch("/discover/movie", movieParams);
        const rawMovies = (movieData?.results || []).map(mapMovie);
        const results = await filterAndEnrichVerifiedOTTItems(rawMovies, provider, limit);
        if (sort === "date_desc") {
            results.sort((a, b) => (b.ottReleaseDate || b.releaseDate || "").localeCompare(a.ottReleaseDate || a.releaseDate || ""));
        }
        return {
            results,
            totalResults: movieData?.total_results || results.length,
            totalPages: Math.min(500, movieData?.total_pages || 1),
            page,
        };
    } else if (type === "series") {
        const [tvData, returningRaw] = await Promise.all([
            tmdbFetch("/discover/tv", tvParams),
            shouldIncludeReturningSeasons && page <= 2
                ? discoverReturningOTTSeriesRaw({
                    fromDate: seasonFromDate,
                    toDate: today,
                    targetLanguages,
                    ottProviders,
                    page,
                })
                : Promise.resolve([]),
        ]);

        const firstAirIds = new Set((tvData?.results || []).map((s: any) => s?.id).filter(Boolean));
        const returningMinDateMap = new Map<number, string>();
        const mergedTv: any[] = [...(tvData?.results || [])];
        for (const s of returningRaw.slice(0, 20)) {
            if (s?.id && !firstAirIds.has(s.id)) {
                firstAirIds.add(s.id);
                returningMinDateMap.set(s.id, seasonFromDate);
                mergedTv.push(s);
            }
        }

        const rawSeries = mergedTv.map(mapTV);
        const results = await filterAndEnrichVerifiedOTTItems(rawSeries, provider, undefined, returningMinDateMap);
        sortComprehensiveOTTList(results, sort);
        return {
            results: results.slice(0, limit),
            totalResults: tvData?.total_results || results.length,
            totalPages: Math.min(500, tvData?.total_pages || 1),
            page,
        };
    } else {
        // "all" — fetch movies, newly launched series, and returning OTT seasons concurrently
        const [movieData, tvData, returningRaw] = await Promise.all([
            tmdbFetch("/discover/movie", movieParams),
            tmdbFetch("/discover/tv", tvParams),
            shouldIncludeReturningSeasons && page <= 2
                ? discoverReturningOTTSeriesRaw({
                    fromDate: seasonFromDate,
                    toDate: today,
                    targetLanguages,
                    ottProviders,
                    page,
                })
                : Promise.resolve([]),
        ]);

        const firstAirIds = new Set((tvData?.results || []).map((s: any) => s?.id).filter(Boolean));
        const returningMinDateMap = new Map<number, string>();
        const mergedTv: any[] = [...(tvData?.results || [])];
        for (const s of returningRaw.slice(0, 18)) {
            if (s?.id && !firstAirIds.has(s.id)) {
                firstAirIds.add(s.id);
                returningMinDateMap.set(s.id, seasonFromDate);
                mergedTv.push(s);
            }
        }

        const rawCombined = [
            ...(movieData?.results || []).map(mapMovie),
            ...mergedTv.map(mapTV),
        ];

        const verified = await filterAndEnrichVerifiedOTTItems(rawCombined, provider, undefined, returningMinDateMap);
        sortComprehensiveOTTList(verified, sort);

        const totalResults = (movieData?.total_results || 0) + (tvData?.total_results || 0);
        const totalPages = Math.min(500, Math.max(movieData?.total_pages || 1, tvData?.total_pages || 1));

        return {
            results: verified.slice(0, limit),
            totalResults: totalResults || verified.length,
            totalPages,
            page,
        };
    }
}


