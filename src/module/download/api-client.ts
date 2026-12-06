/**
 * API Client for dl.pallabdev.in
 * Search and resolve 10Gbps CDN download links for movies and TV series
 */

import http from "node:http";
import https from "node:https";
import { safeReadJson } from "../../common/utils/http.js";

export const DL_API_BASE_URL = process.env.DL_API_BASE_URL || "http://localhost:8000";

export interface SearchResultItem {
    name: string;
    url: string;
    thumbnail?: string;
    category?: string[];
    director?: string[];
    stars?: string[];
    imdb_id?: string;
    post_date?: string;
    source?: string;
    sourceType?: string;
    source_type?: string;
    qualityTags?: string[];
    quality_tags?: string[];
    score?: number;
}

export interface ScraperSourceConfig {
    name: string;
    type: string;
    baseUrl: string;
    enabled: boolean;
    priority?: number;
    headers?: Record<string, string>;
}

export interface DownloadServer {
    server_name: string;
    server_type: string;
    download_url: string;
    file_size?: string;
}

export interface DownloadDetails {
    name: string;
    url: string;
    thumbnail?: string;
    synopsis?: string;
    category?: string[];
    screenshots?: string[];
    downloads: Record<string, DownloadServer[]>;
}

export interface SelectedQualityResult {
    qualityKey: string;
    isBatchPack: boolean;
    isEpisodeList: boolean;
    servers: DownloadServer[];
    episodes?: { episodeKey: string; episodeNum: number; servers: DownloadServer[] }[];
    fileSize?: string;
    title: string;
}

/**
 * Tests connectivity and latency to a scraper source mirror
 */
export async function testScraperSource(url: string, sourceType = "hdhub4u"): Promise<{
    success: boolean;
    status: string;
    latency_ms: number;
    message?: string;
    resolved_mirror?: string;
}> {
    try {
        const endpoint = `${DL_API_BASE_URL}/api/sources/test`;
        const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify({ url, source_type: sourceType }),
            signal: AbortSignal.timeout(15000)
        });
        if (res.ok) {
            const parsed = await safeReadJson(res, "Scraper test");
            if (!parsed.ok) {
                return { success: false, status: "error", latency_ms: 0, message: parsed.error || "Scraper returned non-JSON response" };
            }
            return parsed.data;
        }
        return { success: false, status: "error", latency_ms: 0, message: `Scraper test returned status ${res.status}` };
    } catch (err: any) {
        return { success: false, status: "offline", latency_ms: 0, message: err.message || "Connection timed out" };
    }
}

/**
 * Searches across all enabled scraper sources (HDHub4u, Modlist, Vegamovies, etc.) with auto-retry
 */
export async function searchMedia(query: string, sources?: ScraperSourceConfig[], maxRetries = 2): Promise<SearchResultItem[]> {
    const cleanQuery = (query || "").trim();
    if (!cleanQuery) return [];

    // 1. If multi-sources provided, attempt POST /api/scrape/multi-search first
    if (sources && Array.isArray(sources) && sources.length > 0) {
        const multiUrl = `${DL_API_BASE_URL}/api/scrape/multi-search`;
        console.log(`[DL-API] Multi-Source Searching (${sources.length} sources): "${cleanQuery}"`);

        for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
            try {
                const res = await fetch(multiUrl, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
                    },
                    body: JSON.stringify({
                        query: cleanQuery,
                        sources: sources.map(s => ({
                            name: s.name,
                            type: s.type,
                            base_url: s.baseUrl,
                            enabled: s.enabled
                        }))
                    }),
                    signal: AbortSignal.timeout(35000)
                });

                if (res.ok) {
                    const parsed = await safeReadJson(res, "Scraper multi-search");
                    if (!parsed.ok) {
                        throw new Error(parsed.error || "Scraper multi-search returned invalid JSON");
                    }
                    const data = parsed.data;
                    const list = Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : []);
                    if (list.length > 0) {
                        return list.map((r: any) => ({
                            ...r,
                            source: r.source || "HDHub4u",
                            sourceType: r.source_type || r.sourceType || "hdhub4u",
                            qualityTags: r.quality_tags || r.qualityTags || []
                        }));
                    }
                }
            } catch (err: any) {
                if (attempt <= maxRetries) {
                    console.warn(`[DL-API] Multi-search attempt ${attempt} failed (${err.message}). Retrying in 1.5s...`);
                    await new Promise(r => setTimeout(r, 1500));
                }
            }
        }
    }

    // 2. Fallback to standard GET /search?param=...
    const url = `${DL_API_BASE_URL}/search?param=${encodeURIComponent(cleanQuery)}`;
    console.log(`[DL-API] Searching standard: ${url}`);

    let lastError: any = null;
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
        try {
            const res = await fetch(url, {
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                    "Accept": "application/json"
                },
                signal: AbortSignal.timeout(35000)
            });

            if (!res.ok) {
                const errParsed = await safeReadJson<any>(res, "Scraper search");
                const detail = errParsed.data?.detail || errParsed.data?.error || errParsed.error || res.statusText;
                throw new Error(`Search API returned status ${res.status}: ${detail}`);
            }

            const parsed = await safeReadJson(res, "Scraper search");
            if (!parsed.ok) {
                throw new Error(parsed.error || "Scraper search returned invalid JSON");
            }
            const data = parsed.data;
            if (!Array.isArray(data)) {
                return [];
            }

            return data.map((r: any) => ({
                ...r,
                source: r.source || "HDHub4u",
                sourceType: r.source_type || r.sourceType || "hdhub4u",
                qualityTags: r.quality_tags || r.qualityTags || []
            }));
        } catch (err: any) {
            lastError = err;
            if (attempt <= maxRetries) {
                console.warn(`[DL-API] Search attempt ${attempt} failed (${err.message}). Retrying in 1.5s...`);
                await new Promise(r => setTimeout(r, 1500));
            }
        }
    }

    throw lastError || new Error(`Search failed for query "${cleanQuery}"`);
}

// In-memory cache for resolved download links (10 min TTL)
const downloadLinksCache = new Map<string, { data: DownloadDetails; timestamp: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Extracts direct download links for a specific movie or series permalink URL with auto-retry
 */
export async function getDownloadLinks(targetUrl: string, bypassCache = false, maxRetries = 2): Promise<DownloadDetails> {
    if (!targetUrl) throw new Error("Target URL is required to fetch download links");

    const cacheKey = targetUrl.trim();
    if (!bypassCache) {
        const cached = downloadLinksCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
            console.log(`[DL-API] Returning cached download links for: ${cacheKey}`);
            return cached.data;
        }
    }

    const url = `${DL_API_BASE_URL}/download?param=${encodeURIComponent(targetUrl)}`;
    console.log(`[DL-API] Resolving download links: ${url}`);

    let lastError: any = null;
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
        try {
            const res = await fetch(url, {
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                    "Accept": "application/json"
                },
                signal: AbortSignal.timeout(120000)
            });

            if (!res.ok) {
                const errParsed = await safeReadJson<any>(res, "Scraper download");
                const detail = errParsed.data?.detail || errParsed.data?.error || errParsed.error || res.statusText;
                throw new Error(`Download API returned status ${res.status}: ${detail}`);
            }

            const parsed = await safeReadJson<DownloadDetails>(res, "Scraper download");
            if (!parsed.ok || !parsed.data) {
                throw new Error(parsed.error || "Scraper download endpoint returned non-JSON response");
            }
            const data: DownloadDetails = parsed.data;
            if (data && data.downloads && Object.keys(data.downloads).length > 0) {
                downloadLinksCache.set(cacheKey, { data, timestamp: Date.now() });
            }
            return data;
        } catch (err: any) {
            lastError = err;
            if (attempt <= maxRetries) {
                console.warn(`[DL-API] Download resolution attempt ${attempt} failed (${err.message}). Retrying in 2s...`);
                await new Promise(r => setTimeout(r, 2000));
            }
        }
    }

    throw lastError || new Error(`Download link resolution failed for "${targetUrl}"`);
}

const DIRECT_CDN_URL_REGEX = /video-downloads\.googleusercontent\.com|pixeldrain\.com\/api\/file|r2\.cloudflarestorage\.com|workers\.dev|r2\.dev|pub-|storage\.googleapis\.com/i;
const INTERMEDIATE_GATEWAY_REGEX = /hubcloud|hubdrive|hubcdn|greenmount|greenmotors|unblockedgames|leechpro|modpro|links\.|techmny|fastdl|fast-dl|vcloud|hdstream4u|hblinks|multicloudlinks|multidownload|gamerxyt|gdflix|gdirect|filepress|nexdrive|drive|\/packs\/|\/file\/|dl\.php|cryptonewz/i;
const MEDIATOR_ONLY_REGEX = /greenmotors|greenmount|unblockedgames/i;

const verifyHttpAgent = new http.Agent({ keepAlive: true, maxSockets: 16, family: 4 } as any);
const verifyHttpsAgent = new https.Agent({ keepAlive: true, maxSockets: 16, family: 4 } as any);

function isBareHomepageUrl(url: string): boolean {
    if (!url) return true;
    try {
        const parsed = new URL(url.trim());
        return (parsed.pathname === "" || parsed.pathname === "/") && !parsed.search;
    } catch {
        return true;
    }
}

function getHostAndPath(url: string): { host: string; path: string; search: string } | null {
    try {
        const p = new URL(url.trim());
        return { host: p.hostname.toLowerCase(), path: p.pathname.toLowerCase(), search: p.search.toLowerCase() };
    } catch {
        return null;
    }
}

function isIntermediateGatewayUrl(url: string): boolean {
    if (!url) return false;
    const parts = getHostAndPath(url);
    if (!parts) return INTERMEDIATE_GATEWAY_REGEX.test(url) && !DIRECT_CDN_URL_REGEX.test(url);
    const hostPath = `${parts.host}${parts.path}`;
    if (parts.path.includes("dl.php") || parts.host.includes("cryptonewz")) return true;
    if ((parts.host.startsWith("gpdl.") || parts.host.endsWith(".workers.dev")) && parts.search.includes("id=")) return true;
    return INTERMEDIATE_GATEWAY_REGEX.test(hostPath) && !DIRECT_CDN_URL_REGEX.test(hostPath);
}

function isDirectCdnStreamUrl(url: string): boolean {
    if (!url) return false;
    const parts = getHostAndPath(url);
    if (!parts) return DIRECT_CDN_URL_REGEX.test(url);
    const hostPath = `${parts.host}${parts.path}`;
    if (parts.path.includes("dl.php") || parts.host.includes("cryptonewz")) return false;
    if ((parts.host.startsWith("gpdl.") || parts.host.endsWith(".workers.dev")) && parts.search.includes("id=")) return false;
    return DIRECT_CDN_URL_REGEX.test(hostPath);
}

function probeServerIpv4(
    rawUrl: string,
    maxRedirects = 5,
    timeoutMs = 5000
): Promise<{ ok: boolean; statusCode: number; finalUrl: string; contentType: string; supportsRange: boolean; error?: string }> {
    return new Promise((resolveProbe) => {
        let settled = false;
        let activeReq: http.ClientRequest | null = null;
        const done = (res: { ok: boolean; statusCode: number; finalUrl: string; contentType: string; supportsRange: boolean; error?: string }) => {
            if (settled) return;
            settled = true;
            resolveProbe(res);
        };

        const timer = setTimeout(() => {
            try { activeReq?.destroy(); } catch {}
            done({ ok: false, statusCode: 0, finalUrl: rawUrl, contentType: "", supportsRange: false, error: "Probe timeout" });
        }, timeoutMs);

        const step = (targetUrl: string, hopsLeft: number) => {
            const unwrapped = normalizeDirectStreamUrl(targetUrl);
            let parsed: URL;
            try {
                parsed = new URL(unwrapped);
            } catch (e: any) {
                clearTimeout(timer);
                return done({ ok: false, statusCode: 0, finalUrl: unwrapped, contentType: "", supportsRange: false, error: e?.message || "Invalid URL" });
            }

            const isHttps = parsed.protocol === "https:";
            const transport = isHttps ? https : http;
            const agent = isHttps ? verifyHttpsAgent : verifyHttpAgent;

            const req = transport.get(
                parsed,
                {
                    agent,
                    family: 4,
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                        "Range": "bytes=0-0",
                        "Accept": "*/*"
                    }
                },
                (res) => {
                    const code = res.statusCode || 0;
                    const loc = res.headers.location;
                    if ([301, 302, 303, 307, 308].includes(code) && loc && hopsLeft > 0) {
                        res.resume();
                        const nxt = normalizeDirectStreamUrl(new URL(loc, parsed).toString());
                        step(nxt, hopsLeft - 1);
                        return;
                    }
                    res.destroy();
                    clearTimeout(timer);
                    const ct = String(res.headers["content-type"] || "").toLowerCase();
                    const cd = String(res.headers["content-disposition"] || "").toLowerCase();
                    const isHtml = (ct.includes("text/html") || ct.includes("xhtml")) && !cd.includes("attachment");
                    const supportsRange = code === 206 || String(res.headers["accept-ranges"] || "").toLowerCase() === "bytes";
                    const alive = (code >= 200 && code < 400 && !isHtml) || (code === 403 && parsed.hostname.includes("cloudflarestorage.com"));
                    done({
                        ok: alive,
                        statusCode: code,
                        finalUrl: unwrapped,
                        contentType: ct,
                        supportsRange,
                        error: isHtml ? `HTML page (${ct})` : (code >= 400 ? `HTTP ${code}` : undefined)
                    });
                }
            );
            activeReq = req;
            req.on("error", (err) => {
                clearTimeout(timer);
                done({ ok: false, statusCode: 0, finalUrl: unwrapped, contentType: "", supportsRange: false, error: err?.message || "Network error" });
            });
        };

        step(rawUrl, maxRedirects);
    });
}

async function verifyServersAlive(servers: DownloadServer[]): Promise<DownloadServer[]> {
    const aliveServers: DownloadServer[] = [];
    await Promise.all(servers.map(async s => {
        if (!s.download_url || isBareHomepageUrl(s.download_url) || MEDIATOR_ONLY_REGEX.test(s.download_url)) return;
        const normalizedInput = normalizeDirectStreamUrl(s.download_url);
        const probe = await probeServerIpv4(normalizedInput, 5, 5000);
        if (probe.ok) {
            aliveServers.push({
                ...s,
                download_url: probe.finalUrl || normalizedInput
            });
            return;
        }
        // Explicitly drop deleted 404/410, 5xx errors, and HTML wrapper pages without media streams
        if (probe.statusCode === 404 || probe.statusCode === 410 || probe.statusCode >= 500 || (probe.error && probe.error.startsWith("HTML page"))) {
            console.warn(`[DL-API] Dropping dead/HTML upstream mirror (${probe.error || probe.statusCode}): ${s.download_url.slice(0, 90)}`);
            return;
        }
        if (/pixeldrain\.com/i.test(normalizedInput)) {
            console.warn(`[DL-API] Pixeldrain stream probe failed (${probe.error}): ${normalizedInput}`);
            return;
        }
        // Keep other transient-timeout CDN mirrors as last-resort fallback
        aliveServers.push({ ...s, download_url: probe.finalUrl || normalizedInput });
    }));
    return aliveServers;
}

async function resolveCandidateUrlToAliveServers(
    candidateUrl: string,
    fallbackName = "Direct Download File"
): Promise<{ name: string; servers: DownloadServer[]; fileSize: string }> {
    const url = (candidateUrl || "").trim();
    if (!url || isBareHomepageUrl(url)) {
        return { name: fallbackName, servers: [], fileSize: "" };
    }

    if (isDirectCdnStreamUrl(url)) {
        const singleServer: DownloadServer = {
            server_name: "Download [Server : 10Gbps]",
            server_type: "⚡ Server : 10Gbps High Speed (Google CDN)",
            download_url: url,
            file_size: ""
        };
        const alive = await verifyServersAlive([singleServer]);
        return { name: fallbackName, servers: sortServersByPriority(alive), fileSize: "" };
    }

    const resolveUrl = `${DL_API_BASE_URL}/api/resolve?url=${encodeURIComponent(url)}`;
    console.log(`[DL-API] Resolving candidate link: ${resolveUrl}`);
    try {
        const res = await fetch(resolveUrl, {
            headers: { "Accept": "application/json" },
            signal: AbortSignal.timeout(45000)
        });
        if (!res.ok) return { name: fallbackName, servers: [], fileSize: "" };

        const parsed = await safeReadJson<any>(res, "Scraper resolve");
        if (!parsed.ok || !parsed.data) {
            console.warn(`[DL-API] Candidate resolve returned non-JSON (${url}): ${parsed.error}`);
            return { name: fallbackName, servers: [], fileSize: "" };
        }
        const data: any = parsed.data;
        const rawServers: DownloadServer[] = data.final_downloads || [];
        const usableServers = rawServers.filter(s =>
            s.download_url && !isBareHomepageUrl(s.download_url) && !MEDIATOR_ONLY_REGEX.test(s.download_url)
        );
        const directOnly = usableServers.filter(s => !isIntermediateGatewayUrl(s.download_url));
        const toVerify = directOnly.length > 0 ? directOnly : usableServers;
        const alive = await verifyServersAlive(toVerify);
        const sorted = sortServersByPriority(alive);
        let detectedSize = "";
        for (const s of sorted) {
            const sz = cleanFileSize(s.file_size || "") || cleanFileSize(s.server_name || "");
            if (sz) { detectedSize = sz; break; }
        }
        return {
            name: data.filename || fallbackName,
            servers: sorted,
            fileSize: detectedSize || data.file_size || ""
        };
    } catch (err: any) {
        console.warn(`[DL-API] Candidate resolution failed (${url}): ${err?.message}`);
        return { name: fallbackName, servers: [], fileSize: "" };
    }
}

function normalizeFormatKeySlug(key?: string): string {
    return (key || "")
        .toLowerCase()
        .replace(/^format_/, "")
        .replace(/\bepisode_0+(\d+)/g, "episode_$1")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "");
}

function collectFormatMirrorsFromParsed(
    parsed: ParsedMediaDetails | null | undefined,
    qualityKey?: string,
    linkUrl?: string
): string[] {
    if (!parsed) return [];
    const urls: string[] = [];
    const pushAll = (item: { qualityKey?: string; linkUrl?: string; mirrorUrls?: string[] }) => {
        if (item.linkUrl) urls.push(item.linkUrl);
        if (item.mirrorUrls) urls.push(...item.mirrorUrls);
    };

    const normKey = normalizeFormatKeySlug(qualityKey);
    const items: Array<{ qualityKey?: string; linkUrl?: string; mirrorUrls?: string[] }> = [
        ...(parsed.movieFormats || []),
        ...(parsed.seriesBatches || []),
        ...((parsed.seriesEpisodes || []).flatMap(ep => ep.qualities || []))
    ];

    for (const item of items) {
        const itemKeyNorm = normalizeFormatKeySlug(item.qualityKey);
        const matchesLink = Boolean(linkUrl && (item.linkUrl === linkUrl || item.mirrorUrls?.includes(linkUrl)));
        const matchesKey = Boolean(normKey && itemKeyNorm && (itemKeyNorm === normKey || itemKeyNorm.startsWith(normKey + "_") || normKey.startsWith(itemKeyNorm + "_")));
        if (matchesLink || matchesKey) {
            pushAll(item);
        }
    }
    return urls;
}

function findMatchingDownloadKeys(downloads: Record<string, DownloadServer[]>, qualityKey?: string, linkUrl?: string): string[] {
    const keys = Object.keys(downloads || {});
    if (keys.length === 0) return [];
    const matched = new Set<string>();

    if (qualityKey && downloads[qualityKey]?.length > 0) {
        matched.add(qualityKey);
    }

    if (linkUrl) {
        for (const k of keys) {
            if (downloads[k]?.some(s => s.download_url === linkUrl)) {
                matched.add(k);
            }
        }
    }

    if (qualityKey) {
        const normTarget = normalizeFormatKeySlug(qualityKey);
        const epMatch = normTarget.match(/^episode_(\d+)_([a-z0-9]+)/);
        const resMatch = qualityKey.match(/\b(2160p|4k|1080p|720p|480p)\b/i);
        const isBatch = qualityKey.toLowerCase().includes("batch");

        for (const k of keys) {
            const normK = normalizeFormatKeySlug(k);
            if (normK === normTarget || normK.startsWith(normTarget) || normTarget.startsWith(normK)) {
                matched.add(k);
            } else if (epMatch) {
                const kEpMatch = normK.match(/^episode_(\d+)_([a-z0-9]+)/);
                if (kEpMatch && kEpMatch[1] === epMatch[1] && kEpMatch[2] === epMatch[2]) {
                    matched.add(k);
                }
            } else if (isBatch && k.toLowerCase().includes("batch") && resMatch && k.toLowerCase().includes(resMatch[1].toLowerCase())) {
                matched.add(k);
            } else if (!isBatch && !normTarget.startsWith("episode_") && resMatch && k.toLowerCase().includes(resMatch[1].toLowerCase())) {
                if (matched.size === 0) matched.add(k);
            }
        }
    }

    return Array.from(matched);
}

/**
 * Resolves ONLY the specific format or video link selected by the user,
 * trying all available mirror links before falling back to full page extraction.
 */
export async function resolveSpecificFormatLink(
    targetUrl: string,
    qualityKey?: string,
    linkUrl?: string
): Promise<{ name: string; servers: DownloadServer[]; fileSize?: string }> {
    if (!targetUrl && !linkUrl) {
        throw new Error("Target URL or Link URL is required to resolve download links");
    }

    const triedCandidateUrls = new Set<string>();
    const allAliveServers: DownloadServer[] = [];
    let resolvedName = "Direct Download File";
    let resolvedSize = "";

    const absorbResult = (res: { name: string; servers: DownloadServer[]; fileSize: string }) => {
        if (res.name && res.name !== "Direct Download File" && res.name !== "Movie Download File" && resolvedName === "Direct Download File") {
            resolvedName = res.name;
        }
        if (res.fileSize && !resolvedSize) resolvedSize = res.fileSize;
        for (const s of res.servers) {
            if (s.download_url && !allAliveServers.some(e => e.download_url === s.download_url)) {
                allAliveServers.push(s);
            }
        }
    };

    const tryCandidateBatch = async (urls: string[]) => {
        const toTry = Array.from(new Set(urls.map(u => (u || "").trim()).filter(Boolean)))
            .filter(u => !triedCandidateUrls.has(u) && !isBareHomepageUrl(u));
        if (toTry.length === 0) return;

        toTry.forEach(u => triedCandidateUrls.add(u));
        const results = await Promise.all(toTry.map(u => resolveCandidateUrlToAliveServers(u, resolvedName)));
        results.forEach(absorbResult);
    };

    const cacheKey = targetUrl?.trim();

    // 1. Instant Cache Check (downloadLinksCache + mediaDetailsFormatCache)
    if (cacheKey) {
        const cached = downloadLinksCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS && cached.data?.downloads) {
            if (cached.data.name) resolvedName = cached.data.name;
            const matchedKeys = findMatchingDownloadKeys(cached.data.downloads, qualityKey, linkUrl);
            const cachedServers = matchedKeys.flatMap(k => cached.data.downloads[k] || []);

            if (cachedServers.length > 0) {
                const directCached = cachedServers.filter(s => s.download_url && isDirectCdnStreamUrl(s.download_url));
                if (directCached.length > 0) {
                    const aliveDirect = await verifyServersAlive(directCached);
                    if (aliveDirect.length > 0) {
                        const sorted = sortServersByPriority(aliveDirect);
                        const sz = sorted.map(s => cleanFileSize(s.file_size || "") || cleanFileSize(s.server_name || "")).find(Boolean) || sorted[0]?.file_size || "";
                        return { name: cached.data.name || resolvedName, servers: sorted, fileSize: sz };
                    }
                }

                // Resolve all intermediate cached mirror URLs concurrently (never just index 0)
                await tryCandidateBatch(cachedServers.map(s => s.download_url));
                if (allAliveServers.length > 0) {
                    const sorted = sortServersByPriority(allAliveServers);
                    return { name: resolvedName, servers: sorted, fileSize: resolvedSize || cachedServers[0]?.file_size || "" };
                }
            }
        }

        const cachedParsed = mediaDetailsFormatCache.get(cacheKey);
        if (cachedParsed && Date.now() - cachedParsed.timestamp < CACHE_TTL_MS) {
            if (cachedParsed.data.name) resolvedName = cachedParsed.data.name;
            const parsedMirrors = collectFormatMirrorsFromParsed(cachedParsed.data, qualityKey, linkUrl);
            if (parsedMirrors.length > 0) {
                await tryCandidateBatch(parsedMirrors);
                if (allAliveServers.length > 0) {
                    return { name: resolvedName, servers: sortServersByPriority(allAliveServers), fileSize: resolvedSize };
                }
            }
        }
    }

    // 2. Direct single-link fast resolution (if linkUrl provided and not already tried)
    if (linkUrl && !triedCandidateUrls.has(linkUrl.trim())) {
        await tryCandidateBatch([linkUrl]);
        const hasFastRangeCdn = allAliveServers.some(s => /r2\.cloudflarestorage\.com|r2\.dev|cdn\.cocktail|cdn\.bunker|cdn\.pongala/i.test(s.download_url || ""));
        if (allAliveServers.length > 0 && (hasFastRangeCdn || !targetUrl)) {
            return { name: resolvedName, servers: sortServersByPriority(allAliveServers), fileSize: resolvedSize };
        }
    }

    // 3. Full page fallback: query /download WITHOUT failed link_url so scraper returns ALL page options & mirrors
    if (targetUrl) {
        try {
            const fullDetails = await getDownloadLinks(targetUrl, allAliveServers.length === 0, 1);
            if (fullDetails?.name) resolvedName = fullDetails.name;

            let candidateUrls: string[] = [];
            if (fullDetails?.downloads && Object.keys(fullDetails.downloads).length > 0) {
                const matchedKeys = findMatchingDownloadKeys(fullDetails.downloads, qualityKey, linkUrl);
                const keysToInspect = matchedKeys.length > 0 ? matchedKeys : Object.keys(fullDetails.downloads);
                const fallbackSrvs = keysToInspect.flatMap(k => fullDetails.downloads[k] || []);

                const alreadyDirect = fallbackSrvs.filter(s => s.download_url && isDirectCdnStreamUrl(s.download_url) && !triedCandidateUrls.has(s.download_url));
                if (alreadyDirect.length > 0) {
                    const alive = await verifyServersAlive(alreadyDirect);
                    alive.forEach(s => {
                        if (!allAliveServers.some(e => e.download_url === s.download_url)) allAliveServers.push(s);
                    });
                }

                candidateUrls = fallbackSrvs.map(s => s.download_url).filter(Boolean);
            }

            if (candidateUrls.length === 0 && (fullDetails as any)?.download_options) {
                const parsed = parseRawScrapedDetails(fullDetails, targetUrl);
                candidateUrls = collectFormatMirrorsFromParsed(parsed, qualityKey, linkUrl);
            }

            if (allAliveServers.length === 0 && candidateUrls.length > 0) {
                await tryCandidateBatch(candidateUrls);
            }

            // If exact format link still failed (e.g. mediator/host down), try sibling same-resolution movie/batch mirrors from page
            if (allAliveServers.length === 0 && fullDetails?.downloads) {
                const normTarget = normalizeFormatKeySlug(qualityKey);
                const resMatch = (qualityKey || "").match(/\b(2160p|4k|1080p|720p|480p)\b/i);
                const isEp = /^episode_/.test(normTarget);
                const isBatch = normTarget.includes("batch");
                if (!isEp && resMatch) {
                    const resToken = resMatch[1].toLowerCase();
                    const siblingKeys = Object.keys(fullDetails.downloads).filter(k => {
                        const nk = normalizeFormatKeySlug(k);
                        return nk.includes(resToken) && (!isBatch || nk.includes("batch"));
                    });
                    const siblingUrls = siblingKeys.flatMap(k => (fullDetails.downloads[k] || []).map(s => s.download_url).filter(Boolean));
                    if (siblingUrls.length > 0) {
                        await tryCandidateBatch(siblingUrls);
                    }
                }
            }
        } catch (err: any) {
            console.warn(`[DL-API] Full page fallback error for ${targetUrl}: ${err?.message}`);
        }
    }

    const sortedServers = sortServersByPriority(allAliveServers);
    if (sortedServers.length === 0) {
        throw new Error("This download link is currently unavailable or has expired on the upstream server. Please try selecting another quality or release.");
    }

    if (!resolvedSize) {
        for (const s of sortedServers) {
            const sSize = cleanFileSize(s.file_size || "") || cleanFileSize(s.server_name || "");
            if (sSize) { resolvedSize = sSize; break; }
        }
    }

    return {
        name: resolvedName,
        servers: sortedServers,
        fileSize: resolvedSize
    };
}

/**
 * Normalizes direct streamable URLs (e.g. Pixeldrain /u/ID -> /api/file/ID)
 */
export function normalizeDirectStreamUrl(url: string): string {
    if (!url) return url;
    let cur = url.trim();
    for (let hop = 0; hop < 2; hop++) {
        // Extract inner direct link if wrapped in dl.php?link=... (gamerxyt, cryptonewz, etc.)
        if (/dl\.php/i.test(cur) || /[?&]link=https?(?:%3A|:)/i.test(cur)) {
            try {
                const parsed = new URL(cur);
                const innerParam = parsed.searchParams.get("link");
                if (innerParam && innerParam.startsWith("http")) {
                    cur = innerParam.trim();
                    continue;
                }
            } catch {
                const parts = cur.split("link=");
                if (parts.length > 1) {
                    const inner = decodeURIComponent(parts.slice(1).join("link=").split("&")[0]);
                    if (inner.startsWith("http")) {
                        cur = inner.trim();
                        continue;
                    }
                }
            }
        }
        break;
    }
    // Convert pixeldrain /u/ID to direct streamable API endpoint /api/file/ID
    const pdMatch = cur.match(/pixeldrain\.(?:dev|com)\/u\/([a-zA-Z0-9_-]+)/i);
    if (pdMatch) {
        return `https://pixeldrain.com/api/file/${pdMatch[1]}`;
    }
    return cur;
}

/**
 * Sorts server list by speed and reliability priority:
 * 1. Cloudflare R2 / FSL Direct Range CDNs (*.r2.cloudflarestorage.com, *.r2.dev) - supports 4-conn parallel Range + resume
 * 2. Fast direct Range CDNs (cdn.cocktail.beer, cdn.bunker.monster, cdn.pongala.life)
 * 3. Cloudflare Workers direct endpoints (*.workers.dev without ?id= redirector)
 * 4. Google Video CDN (*.googleusercontent.com, *.googleapis.com) - fast initial burst but no Range resume
 * 5. Pixeldrain (/api/file) & Other Direct Servers
 */
export function sortServersByPriority(servers: DownloadServer[]): DownloadServer[] {
    if (!servers || !Array.isArray(servers)) return [];

    const scored = servers.map(srv => {
        let score = 0;
        const name = (srv.server_name || "").toLowerCase();
        const type = (srv.server_type || "").toLowerCase();
        const url = (srv.download_url || "").toLowerCase();

        if (url.includes("r2.cloudflarestorage.com") || url.includes("r2.dev")) score += 160;
        if (url.includes("cdn.cocktail.beer") || url.includes("cdn.bunker.monster") || url.includes("cdn.pongala.life")) score += 130;
        if (url.includes("workers.dev")) score += url.includes("?id=") ? -40 : 100;
        if (url.includes("googleusercontent.com") || url.includes("googleapis.com")) score += 80;
        if (url.includes("dl.php")) score -= 60;

        if (name.includes("fslv2")) score += 45;
        else if (name.includes("fsl")) score += 25;
        else if (type.includes("fast cdn")) score += 20;

        if (url.includes("t3apac") || url.includes("apac")) score += 15;
        else if (url.includes("t3weur") || url.includes("t3bweur") || url.includes("t3wnam")) score -= 15;

        if (name.includes("10gbps") || type.includes("10gbps")) score += 10;
        if (url.includes("pixeldrain")) score += 75;
        if (url.includes("hubcdn") || url.includes("fuckingfast")) score += 35;
        if (url.includes("hubcloud")) score += 20;
        if (url.includes("hubdrive")) score += 10;

        return { srv, score };
    });

    // Sort descending by score
    scored.sort((a, b) => b.score - a.score);

    // Deduplicate normalized URLs
    const seen = new Set<string>();
    const result: DownloadServer[] = [];

    for (const item of scored) {
        const directUrl = normalizeDirectStreamUrl(item.srv.download_url);
        if (directUrl && !seen.has(directUrl)) {
            seen.add(directUrl);
            result.push({
                ...item.srv,
                download_url: directUrl
            });
        }
    }

    return result;
}

/**
 * Autonomously selects the best 720p quality download option
 * - For TV Series: Prefers 720p batch pack, else all 720p individual episodes
 * - For Movies: Prefers format_720p_h264 / format_720p_hevc / 720p
 */
export function selectBest720pQuality(details: DownloadDetails): SelectedQualityResult | null {
    if (!details || !details.downloads) return null;

    const downloadKeys = Object.keys(details.downloads);
    if (downloadKeys.length === 0) return null;

    // Check if it's a TV Series (has batch_season_pack or episode_ keys)
    const isSeries = downloadKeys.some(k => k.startsWith("batch_") || k.startsWith("episode_") || k.startsWith("bonus_"));

    if (isSeries) {
        // 1. Try to find a 720p HEVC Batch Season Pack first (1.8GB compact direct file), then standard 720p Batch Pack
        const batch720Key = downloadKeys.find(k => k.startsWith("batch_") && (k.includes("720p_hevc") || k.includes("720p_x265")))
            || downloadKeys.find(k => k.startsWith("batch_") && k.includes("720p"));

        if (batch720Key && details.downloads[batch720Key]?.length > 0) {
            const servers = sortServersByPriority(details.downloads[batch720Key]);
            const fileSize = servers[0]?.file_size || details.downloads[batch720Key][0]?.file_size;
            return {
                qualityKey: batch720Key,
                isBatchPack: true,
                isEpisodeList: false,
                servers,
                fileSize,
                title: details.name
            };
        }

        // 2. Try any other Batch Season Pack if 720p not available (1080p, 480p, 4k)
        const anyBatchKey = downloadKeys.find(k => k.startsWith("batch_") && (k.includes("1080p") || k.includes("480p") || k.includes("4k")));
        if (anyBatchKey && details.downloads[anyBatchKey]?.length > 0) {
            const servers = sortServersByPriority(details.downloads[anyBatchKey]);
            const fileSize = servers[0]?.file_size || details.downloads[anyBatchKey][0]?.file_size;
            return {
                qualityKey: anyBatchKey,
                isBatchPack: true,
                isEpisodeList: false,
                servers,
                fileSize,
                title: details.name
            };
        }

        // 3. Extract all 720p episodes chronologically (deduplicate by episode number)
        const ep720Keys = downloadKeys.filter(k => k.startsWith("episode_") && k.includes("720p"));
        if (ep720Keys.length > 0) {
            const epMap = new Map<number, { key: string; servers: DownloadServer[] }>();
            for (const k of ep720Keys) {
                const epNum = parseInt((k.match(/\d+/) || ["1"])[0], 10);
                const current = epMap.get(epNum);
                const srvs = sortServersByPriority(details.downloads[k]);
                if (!current) {
                    epMap.set(epNum, { key: k, servers: srvs });
                } else {
                    // Combine unique servers
                    const existingUrls = new Set(current.servers.map(s => s.download_url));
                    for (const s of srvs) {
                        if (!existingUrls.has(s.download_url)) {
                            current.servers.push(s);
                            existingUrls.add(s.download_url);
                        }
                    }
                }
            }

            const sortedEpNums = Array.from(epMap.keys()).sort((a, b) => a - b);
            const episodes = sortedEpNums.map(num => {
                const item = epMap.get(num)!;
                return {
                    episodeKey: item.key,
                    episodeNum: num,
                    servers: sortServersByPriority(item.servers)
                };
            });

            return {
                qualityKey: "episodes_720p",
                isBatchPack: false,
                isEpisodeList: true,
                servers: episodes[0]?.servers || [],
                episodes,
                title: details.name
            };
        }

        // 4. Fallback: all episodes of any quality available
        const allEpKeys = downloadKeys.filter(k => k.startsWith("episode_"));
        if (allEpKeys.length > 0) {
            // Group by episode number, preferring 1080p over 480p
            const epMap = new Map<number, { key: string; servers: DownloadServer[] }>();
            for (const k of allEpKeys) {
                const epNum = parseInt((k.match(/\d+/) || ["1"])[0], 10);
                const current = epMap.get(epNum);
                if (!current || k.includes("1080p")) {
                    epMap.set(epNum, { key: k, servers: sortServersByPriority(details.downloads[k]) });
                }
            }

            const sortedEpNums = Array.from(epMap.keys()).sort((a, b) => a - b);
            const episodes = sortedEpNums.map(num => {
                const item = epMap.get(num)!;
                return {
                    episodeKey: item.key,
                    episodeNum: num,
                    servers: item.servers
                };
            });

            return {
                qualityKey: "episodes_all",
                isBatchPack: false,
                isEpisodeList: true,
                servers: episodes[0]?.servers || [],
                episodes,
                title: details.name
            };
        }
    }

    // Movie Handling: Look for 720p keys
    // Priority: format_720p_hevc > format_720p_h264 > 720p > format_1080p_hevc > format_1080p_h264 > 480p
    const preferredMovieKeys = [
        downloadKeys.find(k => k.includes("720p") && (k.includes("hevc") || k.includes("x265"))),
        downloadKeys.find(k => k.includes("720p") && (k.includes("h264") || k.includes("x264") || !k.includes("hevc"))),
        downloadKeys.find(k => k.includes("720p")),
        downloadKeys.find(k => k.includes("1080p") && (k.includes("hevc") || k.includes("x265"))),
        downloadKeys.find(k => k.includes("1080p")),
        downloadKeys.find(k => k.includes("480p")),
        downloadKeys[0]
    ].filter(Boolean) as string[];

    const chosenKey = preferredMovieKeys[0];
    if (chosenKey && details.downloads[chosenKey]?.length > 0) {
        const servers = sortServersByPriority(details.downloads[chosenKey]);
        const fileSize = servers[0]?.file_size || details.downloads[chosenKey][0]?.file_size;
        return {
            qualityKey: chosenKey,
            isBatchPack: false,
            isEpisodeList: false,
            servers,
            fileSize,
            title: details.name
        };
    }

    return null;
}

export interface ParsedMovieFormat {
    qualityKey: string;
    label: string;
    resolution: string;
    fileSize: string;
    isRecommended: boolean;
    serverCount: number;
    linkUrl?: string;
    mirrorUrls?: string[];
}

export interface ParsedSeriesBatch {
    qualityKey: string;
    label: string;
    resolution: string;
    fileSize: string;
    isRecommended: boolean;
    serverCount: number;
    linkUrl?: string;
    mirrorUrls?: string[];
}

export interface ParsedSeriesEpisodeQuality {
    qualityKey: string;
    label: string;
    resolution: string;
    fileSize: string;
    serverCount: number;
    linkUrl?: string;
    mirrorUrls?: string[];
}

export interface ParsedSeriesEpisode {
    episodeNum: number;
    title: string;
    qualities: ParsedSeriesEpisodeQuality[];
}

export interface ParsedMediaDetails {
    name: string;
    url: string;
    thumbnail?: string;
    synopsis?: string;
    category?: string[];
    isSeries: boolean;
    source?: string;
    movieFormats?: ParsedMovieFormat[];
    seriesBatches?: ParsedSeriesBatch[];
    seriesEpisodes?: ParsedSeriesEpisode[];
}

/**
 * Parses all download keys into structured movie formats or series batch/episode collections
 */
export function cleanFileSize(rawSize: string): string {
    if (!rawSize) return "";

    // Bracketed file size like [2.57 GB] (ignoring speed tags like [10Gbps])
    const bracketMatch = rawSize.match(/\[\s*([\d\.]+\s*(?:GB|MB|KB))(?!\s*ps)\s*\]/i);
    if (bracketMatch) return bracketMatch[1].toUpperCase();

    const cleanMatch = rawSize.trim().match(/^([\d\.]+\s*(?:GB|MB|KB))(?!\s*ps)$/i);
    if (cleanMatch) return cleanMatch[1].toUpperCase();

    // Look for file size prefixes like "file size: 1.2 GB" or standalone "1.2 GB" not followed by ps
    const sizeMatch = rawSize.match(/(?:file\s*size:?\s*|size:?\s*)([\d\.]+\s*(?:gb|mb|kb))(?!\s*ps)\b/i)
        || rawSize.match(/(?:^|[^\w])([\d\.]+\s*(?:gb|mb|kb))(?!\s*ps)\b/i);
    if (sizeMatch) return sizeMatch[1].toUpperCase();

    return "";
}

/**
 * Parses all download keys into structured movie formats or series batch/episode collections
 */
export function parseAvailableMediaFormats(details: DownloadDetails): ParsedMediaDetails | null {
    if (!details || !details.downloads) return null;
    const downloadKeys = Object.keys(details.downloads);
    if (downloadKeys.length === 0) return null;

    const isSeries = downloadKeys.some(k => k.startsWith("batch_") || k.includes("_batch") || k.includes("season_pack") || k.includes("full_season") || k.startsWith("episode_") || k.startsWith("bonus_"));

    if (isSeries) {
        // Parse batches: check keys starting with batch_ or containing batch/season_pack/full_season
        const batchKeys = downloadKeys.filter(k => k.startsWith("batch_") || k.includes("_batch") || k.includes("batch_") || k.includes("season_pack") || k.includes("full_season"));
        const seriesBatches: ParsedSeriesBatch[] = batchKeys.map(k => {
            const srvs = details.downloads[k] || [];
            let fileSize = "";
            for (const s of srvs) {
                const sSize = cleanFileSize(s.file_size || "") || cleanFileSize(s.server_name || "");
                if (sSize) {
                    fileSize = sSize;
                    break;
                }
            }
            if (!fileSize) {
                fileSize = cleanFileSize(k);
            }

            let res = "720p";
            if (k.includes("4k") || k.includes("2160p")) res = "4K";
            else if (k.includes("1080p")) res = "1080p";
            else if (k.includes("480p")) res = "480p";

            let label = `${res} Season Batch`;
            if (k.includes("720p_hevc") || k.includes("720p_x265")) label = "720p HEVC Season Batch (Compact)";
            else if (k.includes("720p")) label = "720p Season Batch";
            else if (k.includes("1080p_hevc") || k.includes("1080p_x265")) label = "1080p HEVC Season Batch";
            else if (k.includes("1080p")) label = "1080p Full HD Season Batch";
            else if (k.includes("480p")) label = "480p Season Batch";
            else if (k.includes("4k")) label = "4K UHD Season Batch";

            return {
                qualityKey: k,
                label,
                resolution: res,
                fileSize,
                isRecommended: k.includes("720p_hevc") || (k.includes("720p") && !batchKeys.some(b => b.includes("720p_hevc"))),
                serverCount: srvs.length,
                linkUrl: srvs[0]?.download_url || (srvs[0] as any)?.link_url || "",
                mirrorUrls: srvs.map(s => s.download_url || (s as any)?.link_url || "").filter(Boolean)
            };
        });

        const resOrder: Record<string, number> = { "4K": 4, "1080p": 3, "720p": 2, "480p": 1 };
        seriesBatches.sort((a, b) => (resOrder[b.resolution] || 0) - (resOrder[a.resolution] || 0));

        // Parse episodes
        const epKeys = downloadKeys.filter(k => k.startsWith("episode_"));
        const epMap = new Map<number, ParsedSeriesEpisodeQuality[]>();
        for (const k of epKeys) {
            const match = k.match(/episode_(\d+)/i);
            const epNum = match ? parseInt(match[1], 10) : 1;
            const srvs = details.downloads[k] || [];
            let fileSize = "";
            for (const s of srvs) {
                const sSize = cleanFileSize(s.file_size || "") || cleanFileSize(s.server_name || "");
                if (sSize) {
                    fileSize = sSize;
                    break;
                }
            }
            if (!fileSize) fileSize = cleanFileSize(k);

            const rawSrvText = srvs[0]?.file_size || "";
            const raw = (k + " " + rawSrvText + " " + (srvs[0]?.download_url || "")).toLowerCase();

            let resolution = "720p";
            let label = "720p HD";

            if (raw.includes("4k") || raw.includes("2160p")) {
                resolution = "4K";
                label = "4K UHD";
            } else if (raw.includes("1080p")) {
                resolution = "1080p";
                label = (raw.includes("hevc") || raw.includes("x265")) ? "1080p HEVC" : "1080p FHD";
            } else if (raw.includes("720p")) {
                resolution = "720p";
                label = (raw.includes("hevc") || raw.includes("x265")) ? "720p HEVC" : "720p HD";
            } else if (raw.includes("480p")) {
                resolution = "480p";
                label = "480p SD";
            }

            if (!epMap.has(epNum)) {
                epMap.set(epNum, []);
            }
            const existing = epMap.get(epNum)!;
            const qualMatch = existing.find(q => q.label === label);
            const srvUrls = srvs.map(s => s.download_url || (s as any)?.link_url || "").filter(Boolean);
            if (!qualMatch) {
                existing.push({
                    qualityKey: k,
                    label,
                    resolution,
                    fileSize,
                    serverCount: srvs.length,
                    linkUrl: srvUrls[0] || "",
                    mirrorUrls: srvUrls
                });
            } else {
                const merged = new Set([...(qualMatch.mirrorUrls || []), ...srvUrls]);
                qualMatch.mirrorUrls = Array.from(merged);
                qualMatch.serverCount = qualMatch.mirrorUrls.length;
            }
        }

        for (const [, quals] of epMap) {
            const qualOrder: Record<string, number> = { "4K": 4, "1080p": 3, "720p": 2, "480p": 1 };
            quals.sort((a, b) => (qualOrder[b.resolution] || 0) - (qualOrder[a.resolution] || 0));
        }

        const sortedEpNums = Array.from(epMap.keys()).sort((a, b) => a - b);
        const seriesEpisodes: ParsedSeriesEpisode[] = sortedEpNums.map(num => ({
            episodeNum: num,
            title: `Episode ${num}`,
            qualities: epMap.get(num)!
        }));

        return {
            name: details.name,
            url: details.url,
            thumbnail: details.thumbnail,
            synopsis: details.synopsis,
            category: details.category,
            isSeries: true,
            seriesBatches,
            seriesEpisodes
        };
    } else {
        // Movies: Group and deduplicate format keys (e.g. format_1080p and format_1080p_h264 merge into format_1080p)
        const formatGroups = new Map<string, {
            groupKey: string;
            primaryKey: string;
            res: string;
            label: string;
            servers: DownloadServer[];
            isRecommended: boolean;
        }>();

        const getCanonicalGroup = (k: string): { groupKey: string; res: string; label: string } => {
            if (k.includes("4k") || k.includes("2160p")) {
                return { groupKey: "4k", res: "4K", label: "4K Ultra HD HDR" };
            }
            if (k.includes("1080p_hevc") || k.includes("1080p_x265")) {
                return { groupKey: "1080p_hevc", res: "1080p", label: "1080p Full HD HEVC" };
            }
            if (k.includes("1080p_60fps")) {
                return { groupKey: "1080p_60fps", res: "1080p", label: "1080p 60FPS High Frame" };
            }
            if (k.includes("1080p")) {
                return { groupKey: "1080p", res: "1080p", label: "1080p Full HD" };
            }
            if (k.includes("720p_hevc") || k.includes("720p_x265")) {
                return { groupKey: "720p_hevc", res: "720p", label: "720p HEVC (10-Bit x265)" };
            }
            if (k.includes("720p")) {
                return { groupKey: "720p", res: "720p", label: "720p HD" };
            }
            if (k.includes("480p")) {
                return { groupKey: "480p", res: "480p", label: "480p SD (Compact)" };
            }
            return {
                groupKey: k,
                res: "Direct",
                label: k.replace(/^format_/, "").replace(/_/g, " ").toUpperCase()
            };
        };

        for (const k of downloadKeys) {
            const { groupKey, res, label } = getCanonicalGroup(k);
            const srvs = details.downloads[k] || [];
            if (!formatGroups.has(groupKey)) {
                formatGroups.set(groupKey, {
                    groupKey,
                    primaryKey: k,
                    res,
                    label,
                    servers: [...srvs],
                    isRecommended: false
                });
            } else {
                const group = formatGroups.get(groupKey)!;
                for (const s of srvs) {
                    if (!group.servers.some(existing => existing.download_url === s.download_url)) {
                        group.servers.push(s);
                    }
                }
                // Keep both keys in sync in details.downloads
                details.downloads[group.primaryKey] = group.servers;
                details.downloads[k] = group.servers;
            }
        }

        const has720pHevc = formatGroups.has("720p_hevc");
        const movieFormats: ParsedMovieFormat[] = Array.from(formatGroups.values()).map(group => {
            // Find size from ANY server in this merged group
            let fileSize = "";
            for (const s of group.servers) {
                const sSize = cleanFileSize(s.file_size || "") || cleanFileSize(s.server_name || "");
                if (sSize) {
                    fileSize = sSize;
                    break;
                }
            }

            // Propagate discovered fileSize to all servers in this group
            if (fileSize) {
                for (const s of group.servers) {
                    if (!s.file_size) s.file_size = fileSize;
                }
                details.downloads[group.primaryKey] = group.servers;
            }

            const isRec = group.groupKey === "720p_hevc" || (group.groupKey === "720p" && !has720pHevc);

            return {
                qualityKey: group.primaryKey,
                label: group.label,
                resolution: group.res,
                fileSize,
                isRecommended: isRec,
                serverCount: group.servers.length,
                linkUrl: group.servers[0]?.download_url || (group.servers[0] as any)?.link_url || "",
                mirrorUrls: group.servers.map(s => s.download_url || (s as any)?.link_url || "").filter(Boolean)
            };
        });

        return {
            name: details.name,
            url: details.url,
            thumbnail: details.thumbnail,
            synopsis: details.synopsis,
            category: details.category,
            isSeries: false,
            movieFormats
        };
    }
}

const mediaDetailsFormatCache = new Map<string, { data: ParsedMediaDetails; timestamp: number }>();

export function parseRawScrapedDetails(raw: any, targetUrl: string): ParsedMediaDetails | null {
    if (!raw) return null;
    const options: any[] = raw.download_options || raw.download_links || [];
    if (options.length === 0) return null;

    const isSeries = Boolean(
        raw.is_tv_series ||
        options.some(o => o.is_batch || o.category_type === 'batch_pack' || o.category_type === 'episode' || /episode|season|batch/i.test(o.label || ''))
    );

    const title = raw.title || raw.name || "Media";

    const qualOrder: Record<string, number> = { "4K": 4, "1080p": 3, "720p": 2, "480p": 1 };

    if (isSeries) {
        // 1. Batches (Deduplicate and sort 4K -> 1080p -> 720p -> 480p)
        const collectOptMirrors = (o: any): string[] => {
            const list: string[] = [];
            if (o.link_url) list.push(o.link_url);
            if (Array.isArray(o.mirror_urls)) {
                for (const m of o.mirror_urls) {
                    if (m && !list.includes(m)) list.push(m);
                }
            }
            return list;
        };

        const batchOpts = options.filter(o => o.is_batch || o.category_type === 'batch_pack' || /batch|pack|zip/i.test(o.label || ''));
        const batchMap = new Map<string, ParsedSeriesBatch>();
        const seriesBatches: ParsedSeriesBatch[] = [];

        for (const b of batchOpts) {
            let res = b.quality || "720p";
            if (/4k|2160p/i.test(b.label || "")) res = "4K";
            else if (/1080p/i.test(b.label || "")) res = "1080p";
            else if (/720p/i.test(b.label || "")) res = "720p";
            else if (/480p/i.test(b.label || "")) res = "480p";

            const sz = b.size || cleanFileSize(b.label);
            const bKey = `${res}_${sz}_${b.label}`.toLowerCase();
            const optMirrors = collectOptMirrors(b);
            const existingBatch = batchMap.get(bKey);
            if (existingBatch) {
                const merged = new Set([...(existingBatch.mirrorUrls || []), ...optMirrors]);
                existingBatch.mirrorUrls = Array.from(merged);
                existingBatch.serverCount = existingBatch.mirrorUrls.length;
                continue;
            }

            const qKey = "batch_" + (b.label || "pack").toLowerCase().replace(/[^a-z0-9]/g, "_");
            const isRec = /720p.*hevc|hevc.*720p/i.test(b.label) || (!batchOpts.some(x => /hevc/i.test(x.label)) && /720p/i.test(b.label));

            const batchObj: ParsedSeriesBatch = {
                qualityKey: qKey,
                label: b.label,
                resolution: res,
                fileSize: sz,
                isRecommended: isRec,
                serverCount: Math.max(1, optMirrors.length),
                linkUrl: optMirrors[0] || "",
                mirrorUrls: optMirrors
            };
            batchMap.set(bKey, batchObj);
            seriesBatches.push(batchObj);
        }

        seriesBatches.sort((a, b) => (qualOrder[b.resolution] || 0) - (qualOrder[a.resolution] || 0));

        // 2. Episodes (Preserve all mirror URLs per episode/quality and sort 4K -> 1080p -> 720p -> 480p)
        const epOpts = options.filter(o => o.category_type === 'episode' || /episode\s*\d+/i.test(o.label || ''));
        const epMap = new Map<number, ParsedSeriesEpisode>();

        for (const ep of epOpts) {
            const m = (ep.label || "").match(/episode\s*(\d+)/i) || (ep.episode_num ? [null, String(ep.episode_num)] : null);
            const epNum = m ? parseInt(m[1], 10) : (ep.episode_num || 1);
            const epStr = epNum < 10 ? "0" + epNum : String(epNum);
            if (!epMap.has(epNum)) {
                epMap.set(epNum, {
                    episodeNum: epNum,
                    title: `Episode ${epStr}`,
                    qualities: []
                });
            }

            let res = ep.quality || "720p";
            if (/4k|2160p/i.test(ep.label || "")) res = "4K";
            else if (/1080p/i.test(ep.label || "")) res = "1080p";
            else if (/720p/i.test(ep.label || "")) res = "720p";
            else if (/480p/i.test(ep.label || "")) res = "480p";

            const epMirrors = collectOptMirrors(ep);
            const existingQuals = epMap.get(epNum)!.qualities;
            const existingQual = existingQuals.find(q => q.resolution === res);
            if (!existingQual) {
                const qKey = `episode_${epStr}_` + res.toLowerCase().replace(/[^a-z0-9]/g, "_");
                existingQuals.push({
                    qualityKey: qKey,
                    label: res,
                    resolution: res,
                    fileSize: ep.size || cleanFileSize(ep.label),
                    serverCount: Math.max(1, epMirrors.length),
                    linkUrl: epMirrors[0] || "",
                    mirrorUrls: epMirrors
                });
            } else {
                const merged = new Set([...(existingQual.mirrorUrls || []), ...epMirrors]);
                existingQual.mirrorUrls = Array.from(merged);
                existingQual.serverCount = existingQual.mirrorUrls.length;
            }
        }

        // Sort episode qualities
        for (const [, epObj] of epMap) {
            epObj.qualities.sort((a, b) => (qualOrder[b.resolution] || 0) - (qualOrder[a.resolution] || 0));
        }

        const sortedEpisodes = Array.from(epMap.values()).sort((a, b) => a.episodeNum - b.episodeNum);

        return {
            name: title,
            url: targetUrl,
            thumbnail: raw.poster || raw.thumbnail,
            synopsis: raw.synopsis,
            category: raw.category,
            isSeries: true,
            source: raw.source || raw.source_name || "",
            seriesBatches,
            seriesEpisodes: sortedEpisodes
        };
    } else {
        // Movie formats (Preserve all mirror URLs and sort 4K -> 1080p -> 720p -> 480p)
        const collectOptMirrors = (o: any): string[] => {
            const list: string[] = [];
            if (o.link_url) list.push(o.link_url);
            if (Array.isArray(o.mirror_urls)) {
                for (const m of o.mirror_urls) {
                    if (m && !list.includes(m)) list.push(m);
                }
            }
            return list;
        };
        const movieFormatMap = new Map<string, ParsedMovieFormat>();
        const movieFormats: ParsedMovieFormat[] = [];

        options.forEach((opt, idx) => {
            let res = opt.quality || "1080p";
            if (/4k|2160p/i.test(opt.label || "")) res = "4K";
            else if (/1080p/i.test(opt.label || "")) res = "1080p";
            else if (/720p/i.test(opt.label || "")) res = "720p";
            else if (/480p/i.test(opt.label || "")) res = "480p";

            const sz = opt.size || cleanFileSize(opt.label);
            const mKey = `${res}_${sz}_${opt.label}`.toLowerCase();
            const optMirrors = collectOptMirrors(opt);
            const existingFmt = movieFormatMap.get(mKey);
            if (existingFmt) {
                const merged = new Set([...(existingFmt.mirrorUrls || []), ...optMirrors]);
                existingFmt.mirrorUrls = Array.from(merged);
                existingFmt.serverCount = existingFmt.mirrorUrls.length;
                return;
            }

            const qKey = "format_" + (opt.label || `opt_${idx}`).toLowerCase().replace(/[^a-z0-9]/g, "_");
            const isRec = /720p.*hevc|hevc.*720p/i.test(opt.label) || (!options.some(x => /hevc/i.test(x.label)) && /720p/i.test(opt.label));

            const fmtObj: ParsedMovieFormat = {
                qualityKey: qKey,
                label: opt.label,
                resolution: res,
                fileSize: sz,
                isRecommended: isRec,
                serverCount: Math.max(1, optMirrors.length),
                linkUrl: optMirrors[0] || "",
                mirrorUrls: optMirrors
            };
            movieFormatMap.set(mKey, fmtObj);
            movieFormats.push(fmtObj);
        });

        movieFormats.sort((a, b) => (qualOrder[b.resolution] || 0) - (qualOrder[a.resolution] || 0));

        return {
            name: title,
            url: targetUrl,
            thumbnail: raw.poster || raw.thumbnail,
            synopsis: raw.synopsis,
            category: raw.category,
            isSeries: false,
            source: raw.source || raw.source_name || "",
            movieFormats
        };
    }
}

/**
 * Fast resolution of format/download options for a media release.
 * Tries the lightweight /details endpoint (1s), falling back to full /download if unavailable.
 */
export async function getMediaFormatDetails(targetUrl: string, bypassCache = false): Promise<ParsedMediaDetails | null> {
    if (!targetUrl) return null;
    const cacheKey = targetUrl.trim();

    if (!bypassCache) {
        const cached = mediaDetailsFormatCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
            console.log(`[DL-API] Returning cached format details for: ${cacheKey}`);
            return cached.data;
        }
    }

    // 1. Try lightweight /details endpoint (1-2s response time)
    try {
        const detailsUrl = `${DL_API_BASE_URL}/details?param=${encodeURIComponent(targetUrl)}`;
        console.log(`[DL-API] Fetching fast page details: ${detailsUrl}`);
        const res = await fetch(detailsUrl, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept": "application/json"
            },
            signal: AbortSignal.timeout(12000)
        });

        if (res.ok) {
            const parsedRaw = await safeReadJson<any>(res, "Scraper details");
            if (!parsedRaw.ok || !parsedRaw.data) {
                throw new Error(parsedRaw.error || "Scraper details endpoint returned non-JSON response");
            }
            const rawData = parsedRaw.data;
            const parsed = parseRawScrapedDetails(rawData, targetUrl);
            if (parsed && ((parsed.seriesBatches && parsed.seriesBatches.length > 0) || (parsed.seriesEpisodes && parsed.seriesEpisodes.length > 0) || (parsed.movieFormats && parsed.movieFormats.length > 0))) {
                mediaDetailsFormatCache.set(cacheKey, { data: parsed, timestamp: Date.now() });
                console.log(`[DL-API] Fast page details resolved successfully (${(parsed.seriesBatches?.length || 0) + (parsed.seriesEpisodes?.length || 0) + (parsed.movieFormats?.length || 0)} options)`);
                return parsed;
            }
        }
    } catch (fastErr: any) {
        console.warn(`[DL-API] Fast details extraction fallback: ${fastErr.message}`);
    }

    // 2. Fallback to full getDownloadLinks
    try {
        console.log(`[DL-API] Falling back to standard getDownloadLinks for: ${targetUrl}`);
        const fullDetails = await getDownloadLinks(targetUrl, bypassCache);
        const parsed = parseAvailableMediaFormats(fullDetails);
        if (parsed) {
            mediaDetailsFormatCache.set(cacheKey, { data: parsed, timestamp: Date.now() });
        }
        return parsed;
    } catch (e: any) {
        console.error(`[DL-API] getMediaFormatDetails failed:`, e.message);
        throw e;
    }
}

export interface ScraperAvailabilityCheckItem {
    key: string;
    title: string;
    originalTitle?: string;
    year?: string;
    ottYear?: string;
    mediaType?: "movie" | "series" | string;
}

export interface ScraperAvailabilityEntry {
    available: boolean;
    matchedSources: string[];
    sampleTitle?: string;
}

/**
 * Batch verifies media availability against the enabled scraper sources via Python scraper service.
 */
export async function checkScraperBatchAvailability(
    items: ScraperAvailabilityCheckItem[],
    sources?: ScraperSourceConfig[],
    deepCheck = false
): Promise<Record<string, ScraperAvailabilityEntry>> {
    if (!items || items.length === 0) return {};

    const results: Record<string, ScraperAvailabilityEntry> = {};
    const chunkSize = 75;
    const mappedSources = Array.isArray(sources) && sources.length > 0
        ? sources.map(s => ({
            name: s.name,
            type: s.type,
            base_url: s.baseUrl,
            enabled: s.enabled,
        }))
        : undefined;

    for (let i = 0; i < items.length; i += chunkSize) {
        const chunk = items.slice(i, i + chunkSize);
        const endpoint = `${DL_API_BASE_URL}/api/scrape/check-availability`;
        const res = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            body: JSON.stringify({
                items: chunk,
                sources: mappedSources,
                deepCheck,
            }),
            signal: AbortSignal.timeout(deepCheck ? 25000 : 15000),
        });

        const parsed = await safeReadJson<{ success?: boolean; results?: Record<string, ScraperAvailabilityEntry>; error?: string; detail?: string }>(
            res,
            "Scraper availability check"
        );
        if (!res.ok || !parsed.ok || !parsed.data?.results) {
            throw new Error(
                parsed.data?.detail ||
                parsed.data?.error ||
                parsed.error ||
                `Scraper availability check failed (HTTP ${res.status})`
            );
        }

        Object.assign(results, parsed.data.results);
    }

    return results;
}

/**
 * Filters an array of media items down to only those verified available in configured scrapers.
 */
export async function filterMediaItemsByScraperAvailability<
    T extends {
        tmdbId?: number | string;
        mediaType?: string;
        title: string;
        originalTitle?: string;
        year?: string;
        ottReleaseDate?: string;
        releaseDate?: string;
    }
>(items: T[], sources?: ScraperSourceConfig[], deepCheck = false): Promise<T[]> {
    if (!items || items.length === 0) return [];
    if (Array.isArray(sources) && sources.filter(s => s.enabled !== false).length === 0) {
        return [];
    }

    const payload: ScraperAvailabilityCheckItem[] = items.map((it, idx) => {
        const mediaType = it.mediaType === "series" ? "series" : "movie";
        const key = `${mediaType}:${it.tmdbId ?? idx}:${it.title}`;
        return {
            key,
            title: it.title || "",
            originalTitle: it.originalTitle || "",
            year: (it.year || (it.releaseDate || "").slice(0, 4) || "").slice(0, 4),
            ottYear: ((it.ottReleaseDate || "").slice(0, 4) || "").slice(0, 4),
            mediaType,
        };
    });

    const availMap = await checkScraperBatchAvailability(payload, sources, deepCheck);
    return items.filter((it, idx) => {
        const key = payload[idx].key;
        const entry = availMap[key];
        return Boolean(entry?.available);
    });
}


