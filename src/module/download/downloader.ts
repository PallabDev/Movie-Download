import { existsSync, mkdirSync, statSync, readdirSync, createWriteStream, unlinkSync, rmdirSync, renameSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { open as fsOpen } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import { resolve, join, extname, basename, dirname, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { getHarness } from "../../../command/harness.js";
import { safeReadJson } from "../../common/utils/http.js";
import { normalizeDirectStreamUrl, type DownloadServer, DL_API_BASE_URL } from "./api-client.js";

// Force IPv4 keep-alive agents to avoid Docker/Node undici IPv6 dial stalls
const httpDownloadAgent = new http.Agent({ keepAlive: true, maxSockets: 24, family: 4 } as any);
const httpsDownloadAgent = new https.Agent({ keepAlive: true, maxSockets: 24, family: 4 } as any);

const DOWNLOAD_ROOT = resolve(process.cwd(), "download");

function isIntermediateUrl(url: string): boolean {
    if (!url || !url.startsWith("http")) return false;
    try {
        const parsed = new URL(url);
        const host = parsed.hostname.toLowerCase();
        const path = parsed.pathname.toLowerCase();
        const search = parsed.search.toLowerCase();
        if (path.includes("dl.php") || host.includes("cryptonewz")) return true;
        if ((host.startsWith("gpdl.") || host.endsWith(".workers.dev")) && search.includes("id=")) return true;
        const hostPath = `${host}${path}`;
        if (/r2\.cloudflarestorage|r2\.dev|pixeldrain\.com|storage\.googleapis|video-downloads\.googleusercontent|\.mkv$|\.mp4$|\.avi$/i.test(hostPath)) {
            return false;
        }
        return /hubcloud|hubdrive|hubcdn|greenmount|greenmotors|unblockedgames|leechpro|modpro|links\.|techmny|fastdl|fast-dl|vcloud|hdstream4u|hblinks|inventoryidea|multicloudlinks|multidownload|gamerxyt/i.test(hostPath);
    } catch {
        return /hubcloud|hubdrive|hubcdn|greenmount|greenmotors|unblockedgames|leechpro|modpro|links\.|techmny|fastdl|fast-dl|vcloud|hdstream4u|hblinks|inventoryidea|multicloudlinks|multidownload/i.test(url);
    }
}

async function resolveIntermediateLink(url: string): Promise<DownloadServer[]> {
    try {
        const resolveApi = `${DL_API_BASE_URL}/api/resolve?url=${encodeURIComponent(url)}`;
        console.log(`[DOWNLOAD-STREAM] Resolving intermediate link via Scraper API: ${resolveApi}`);
        const res = await fetch(resolveApi, {
            headers: { "Accept": "application/json" },
            signal: AbortSignal.timeout(20000)
        });
        if (res.ok) {
            const parsed = await safeReadJson<any>(res, "Scraper resolve");
            const data: any = parsed.ok ? parsed.data : {};
            const rawServers: DownloadServer[] = data.final_downloads || [];
            if (rawServers.length > 0) {
                console.log(`[DOWNLOAD-STREAM] Successfully resolved ${rawServers.length} direct CDN servers for intermediate URL`);
                return rawServers;
            }
        }
    } catch (e: any) {
        console.warn(`[DOWNLOAD-STREAM] Failed to resolve intermediate link (${url}):`, e?.message);
    }
    return [];
}

export function ensureDir(dir: string) {
    if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
    }
}

// Ensure base download subdirectories exist
ensureDir(join(DOWNLOAD_ROOT, "movies"));
ensureDir(join(DOWNLOAD_ROOT, "shows"));

function toTitleCase(str: string): string {
    const minorWords = new Set(["of", "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "is", "it"]);
    return str
        .replace(/_/g, " ")
        .split(/\s+/)
        .map((word, wIdx) => {
            return word
                .split("-")
                .map((part, pIdx) => {
                    if (!part) return part;
                    const lower = part.toLowerCase();
                    if (minorWords.has(lower) && (wIdx > 0 || pIdx > 0)) {
                        return lower;
                    }
                    return part.charAt(0).toUpperCase() + part.slice(1);
                })
                .join("-");
        })
        .join(" ")
        .replace(/\b\w/g, (c, i) => (i === 0 ? c.toUpperCase() : c));
}

function sanitizeFilename(name: string): string {
    return name
        .replace(/[<>:"/\\|?*]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

export function getMoviePath(title: string, year?: string, originalFileName?: string): string {
    let detectedYear = (year && year !== "unknown" && /^\d{4}$/.test(String(year).trim())) ? String(year).trim() : "";
    let rawTitle = (title || "Movie").trim();

    // 1. Check title for year in parentheses: (1999) or (2016)
    const parenMatch = rawTitle.match(/\((19\d{2}|20\d{2})\)/);
    if (parenMatch) {
        if (!detectedYear) detectedYear = parenMatch[1];
        rawTitle = rawTitle.substring(0, parenMatch.index).trim();
    } else {
        // 2. Check title for standalone year boundary: 1999 or 2016
        const wordMatch = rawTitle.match(/\b(19\d{2}|20\d{2})\b/);
        if (wordMatch) {
            if (!detectedYear) detectedYear = wordMatch[1];
            rawTitle = rawTitle.substring(0, wordMatch.index).trim();
        }
    }

    // 3. If year still not detected, check originalFileName
    if (!detectedYear && originalFileName) {
        const fileYearMatch = originalFileName.match(/(?:\(|\b)(19\d{2}|20\d{2})(?:\)|\b)/);
        if (fileYearMatch) {
            detectedYear = fileYearMatch[1];
        }
    }

    // 4. Clean leftover release format noise from movie title (DO NOT truncate hyphens!)
    rawTitle = rawTitle
        .replace(/\b(?:4k|2160p|1080p|720p|480p|hdrip|ds4k|web[-_.\s]*dl|webrip|bluray|brrip|dvdrip|x264|x265|hevc|10bit|dual audio|hindi|english|org|dd5\.1|esubs?|full movie|complete)\b.*$/i, "")
        .replace(/\[.*?\]/g, "")
        .replace(/\s*\(\s*\)/g, "")
        .replace(/\s*[-–—|:]\s*$/g, "")
        .replace(/[:]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    // Preserve original casing if title is already mixed/properly cased (e.g. from TMDB)
    let cleanTitle = sanitizeFilename(rawTitle);
    if (cleanTitle === cleanTitle.toLowerCase() || cleanTitle === cleanTitle.toUpperCase()) {
        cleanTitle = toTitleCase(cleanTitle);
    }
    cleanTitle = cleanTitle || "Movie";
    const ext = originalFileName && extname(originalFileName) ? extname(originalFileName) : ".mkv";

    const folderName = detectedYear ? `${cleanTitle} (${detectedYear})` : cleanTitle;
    const fileName = detectedYear ? `${cleanTitle} (${detectedYear})${ext}` : `${cleanTitle}${ext}`;

    const folder = join(DOWNLOAD_ROOT, "movies", folderName);
    ensureDir(folder);
    return join(folder, fileName);
}

export function cleanSeriesTitleAndSeason(raw: string, fallbackSeason?: number): { title: string; season: number } {
    let s = (raw || "Series").trim();

    const isSpecial = /\b(?:oad|ova|specials?)\b/i.test(s);
    let season = fallbackSeason !== undefined ? fallbackSeason : (isSpecial ? 0 : 1);

    const seasonMatch = s.match(/[\(\[\{]?\b(?:season|s)\s*[-._]?\s*(\d{1,2})\b[\)\]\}]?/i);
    if (!isSpecial && seasonMatch) {
        season = parseInt(seasonMatch[1], 10);
    } else if (isSpecial) {
        season = 0;
    }

    // Cut off everything from season marker onwards
    if (seasonMatch && seasonMatch.index !== undefined) {
        s = s.substring(0, seasonMatch.index).trim();
    } else {
        // Cut off year if present: (2024) or 2024
        const yearMatch = s.match(/(?:\(|\b)(19\d{2}|20\d{2})(?:\)|\b)/);
        if (yearMatch && yearMatch.index !== undefined) {
            s = s.substring(0, yearMatch.index).trim();
        }
    }

    // Clean release tags, resolutions, brackets, and extra junk (DO NOT truncate hyphens!)
    s = s
        .replace(/\b(?:4k|2160p|1080p|720p|480p|hdrip|ds4k|web[-_.\s]*dl|webrip|bluray|brrip|dvdrip|x264|x265|hevc|10bit|dual audio|hindi|english|org|dd5\.1|esubs?|complete|full\s*season(?:\s*batch)?|all\s*episodes|primevideo|netflix|nf|hotstar|disney|zee5|sonyliv|series|hdhub4u.*|oad|ova|specials?)\b.*$/i, "")
        .replace(/\[.*?\]/g, "")
        .replace(/\(.*?\)/g, "")
        .replace(/\s*[-–—|:]\s*$/g, "")
        .replace(/[:]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    let cleanTitle = sanitizeFilename(s);
    if (cleanTitle === cleanTitle.toLowerCase() || cleanTitle === cleanTitle.toUpperCase()) {
        cleanTitle = toTitleCase(cleanTitle);
    }
    cleanTitle = cleanTitle || "Series";
    return { title: cleanTitle, season };
}

export function getSeriesPath(
    title: string,
    season: number,
    episode: number,
    originalFileName?: string
): string {
    const { title: cleanTitle, season: cleanSeason } = cleanSeriesTitleAndSeason(title, season);
    const ext = originalFileName && extname(originalFileName) ? extname(originalFileName) : ".mkv";
    const seasonDir = `Season ${String(cleanSeason).padStart(2, "0")}`;
    const episodeFile = `${cleanTitle} - S${String(cleanSeason).padStart(2, "0")}E${String(episode).padStart(2, "0")}${ext}`;
    const folder = join(DOWNLOAD_ROOT, "shows", cleanTitle, seasonDir);
    ensureDir(folder);
    return join(folder, episodeFile);
}

export function getBatchPackPath(
    title: string,
    season?: number,
    originalFileName?: string
): string {
    const { title: cleanTitle, season: cleanSeason } = cleanSeriesTitleAndSeason(title, season);
    const ext = originalFileName && extname(originalFileName) ? extname(originalFileName) : ".zip";
    const folder = join(DOWNLOAD_ROOT, "shows", cleanTitle);
    ensureDir(folder);
    return join(folder, `${cleanTitle} - Season ${String(cleanSeason).padStart(2, "0")} (Full Season)${ext}`);
}

function resolvePathInsideDownloadRoot(filePath?: string | null): string | null {
    if (!filePath || typeof filePath !== "string") return null;
    const trimmed = filePath.trim();
    if (!trimmed) return null;

    const resolved = resolve(DOWNLOAD_ROOT, trimmed);
    const rootPrefix = DOWNLOAD_ROOT.endsWith(sep) ? DOWNLOAD_ROOT : DOWNLOAD_ROOT + sep;
    if (resolved === DOWNLOAD_ROOT || !resolved.startsWith(rootPrefix)) {
        return null;
    }
    return resolved;
}

function getTempFileCandidates(resolvedPath: string): string[] {
    return [resolvedPath, `${resolvedPath}.part`, `${resolvedPath}.tmp`];
}

/**
 * Checks whether the downloaded or partial temp file (including .part/.tmp) exists inside DOWNLOAD_ROOT.
 */
export function isDownloadPathOnDisk(filePath?: string | null): boolean {
    const resolved = resolvePathInsideDownloadRoot(filePath);
    if (!resolved) return false;

    for (const candidate of [...getTempFileCandidates(resolved), `${resolved}.part.meta`]) {
        try {
            if (existsSync(candidate) && statSync(candidate).isFile()) {
                return true;
            }
        } catch {
            // Ignore transient stat failures
        }
    }
    return false;
}

/**
 * Safely unlinks a downloaded/partial file inside DOWNLOAD_ROOT (and .part/.tmp variants)
 * and prunes empty movie/show subdirectories without removing DOWNLOAD_ROOT, movies/, or shows/.
 */
export function deleteDownloadedFile(filePath?: string | null): {
    deleted: boolean;
    deletedPaths: string[];
    error?: string;
} {
    const resolved = resolvePathInsideDownloadRoot(filePath);
    if (!resolved) {
        return {
            deleted: false,
            deletedPaths: [],
            error: filePath ? "Path is outside DOWNLOAD_ROOT" : undefined,
        };
    }

    const moviesRoot = join(DOWNLOAD_ROOT, "movies");
    const showsRoot = join(DOWNLOAD_ROOT, "shows");
    if (resolved === moviesRoot || resolved === showsRoot) {
        return { deleted: false, deletedPaths: [], error: "Cannot delete protected download root folder" };
    }

    const deletedPaths: string[] = [];
    const errors: string[] = [];

    for (const candidate of [...getTempFileCandidates(resolved), `${resolved}.part.meta`]) {
        try {
            if (existsSync(candidate) && statSync(candidate).isFile()) {
                unlinkSync(candidate);
                deletedPaths.push(candidate);
            }
        } catch (err: any) {
            errors.push(`${candidate}: ${err?.message || String(err)}`);
        }
    }

    const rootPrefix = DOWNLOAD_ROOT.endsWith(sep) ? DOWNLOAD_ROOT : DOWNLOAD_ROOT + sep;
    let currentDir = dirname(resolved);
    while (
        currentDir !== DOWNLOAD_ROOT &&
        currentDir !== moviesRoot &&
        currentDir !== showsRoot &&
        currentDir.startsWith(rootPrefix)
    ) {
        try {
            if (!existsSync(currentDir)) break;
            const entries = readdirSync(currentDir);
            if (entries.length > 0) break;
            rmdirSync(currentDir);
            currentDir = dirname(currentDir);
        } catch {
            break;
        }
    }

    return {
        deleted: deletedPaths.length > 0,
        deletedPaths,
        error: errors.length > 0 ? errors.join("; ") : undefined,
    };
}

export function getExistingDownloads(): { movies: string[]; shows: string[] } {
    const moviesDir = join(DOWNLOAD_ROOT, "movies");
    const showsDir = join(DOWNLOAD_ROOT, "shows");

    const movies = existsSync(moviesDir)
        ? readdirSync(moviesDir).filter((f) => statSync(join(moviesDir, f)).isDirectory())
        : [];

    const shows = existsSync(showsDir)
        ? readdirSync(showsDir).filter((f) => statSync(join(showsDir, f)).isDirectory())
        : [];

    return { movies, shows };
}

export function formatBytes(bytes: number): string {
    if (!bytes || bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export function formatSpeed(bytesPerSec: number): string {
    if (!bytesPerSec || bytesPerSec <= 0) return "0 MB/s";
    return `${formatBytes(bytesPerSec)}/s`;
}

export function formatEta(seconds: number): string {
    if (!seconds || !isFinite(seconds) || seconds <= 0) return "0s";
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    if (m < 60) return `${m}m ${s}s`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}h ${remM}m`;
}

export interface DownloadProgress {
    percent: number;
    speed: string;
    eta: string;
    downloadedBytes: number;
    totalBytes: number;
    downloadedStr: string;
    totalStr: string;
}

function buildDownloadHeaders(directUrl: string): Record<string, string> {
    const headers: Record<string, string> = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "*/*",
    };
    if (directUrl.includes("workers.dev") || directUrl.includes("hubcloud") || directUrl.includes("hubdrive")) {
        headers["Referer"] = "https://gamerxyt.com/";
    } else if (directUrl.includes("fast-dl") || directUrl.includes("nexdrive") || directUrl.includes("gdflix")) {
        headers["Referer"] = "https://vegamoviess.foo/";
    } else if (directUrl.includes("pixeldrain")) {
        headers["Referer"] = "https://pixeldrain.com/";
    }
    return headers;
}

interface HttpStreamResponse {
    statusCode: number;
    headers: http.IncomingHttpHeaders;
    stream: http.IncomingMessage;
    finalUrl: string;
    destroy: () => void;
}

/**
 * Performs an IPv4-pinned HTTP(S) GET with redirect support and socket stall detection.
 */
function openHttpGetStream(
    rawUrl: string,
    headers: Record<string, string>,
    stallTimeoutMs: number,
    abortSignal?: AbortSignal,
    maxRedirects = 5
): Promise<HttpStreamResponse> {
    return new Promise((resolvePromise, rejectPromise) => {
        if (abortSignal?.aborted) {
            return rejectPromise(Object.assign(new Error("Download aborted by user"), { name: "AbortError" }));
        }

        let currentReq: http.ClientRequest | null = null;
        let settled = false;

        const onAbort = () => {
            try { currentReq?.destroy(Object.assign(new Error("Download aborted by user"), { name: "AbortError" })); } catch {}
            if (!settled) {
                settled = true;
                rejectPromise(Object.assign(new Error("Download aborted by user"), { name: "AbortError" }));
            }
        };
        abortSignal?.addEventListener("abort", onAbort, { once: true });

        const cleanupAbort = () => {
            abortSignal?.removeEventListener("abort", onAbort);
        };

        const issue = (targetUrl: string, redirectsLeft: number) => {
            const unwrappedTarget = normalizeDirectStreamUrl(targetUrl);
            let parsed: URL;
            try {
                parsed = new URL(unwrappedTarget);
            } catch (e: any) {
                cleanupAbort();
                if (!settled) {
                    settled = true;
                    rejectPromise(e);
                }
                return;
            }

            const isHttps = parsed.protocol === "https:";
            const transport = isHttps ? https : http;
            const agent = isHttps ? httpsDownloadAgent : httpDownloadAgent;
            const reqHeaders: Record<string, string> = { ...headers };

            const req = transport.get(
                parsed,
                { agent, family: 4, headers: reqHeaders },
                (res) => {
                    const statusCode = res.statusCode || 0;
                    const location = res.headers.location;
                    if ([301, 302, 303, 307, 308].includes(statusCode) && location && redirectsLeft > 0) {
                        res.resume();
                        const nextUrl = normalizeDirectStreamUrl(new URL(location, parsed).toString());
                        issue(nextUrl, redirectsLeft - 1);
                        return;
                    }

                    res.setTimeout(stallTimeoutMs, () => {
                        res.destroy(new Error(`Upstream read stalled for ${Math.round(stallTimeoutMs / 1000)}s`));
                    });
                    res.once("close", cleanupAbort);

                    if (!settled) {
                        settled = true;
                        resolvePromise({
                            statusCode,
                            headers: res.headers,
                            stream: res,
                            finalUrl: parsed.toString(),
                            destroy: () => {
                                cleanupAbort();
                                try { req.destroy(); } catch {}
                                try { res.destroy(); } catch {}
                            }
                        });
                    }
                }
            );
            currentReq = req;

            req.setTimeout(stallTimeoutMs, () => {
                req.destroy(new Error(`Upstream request timed out after ${Math.round(stallTimeoutMs / 1000)}s`));
            });

            req.on("error", (err) => {
                cleanupAbort();
                if (!settled) {
                    settled = true;
                    rejectPromise(err);
                }
            });
        };

        issue(rawUrl, maxRedirects);
    });
}

function parseTotalBytesFromHeaders(headers: http.IncomingHttpHeaders, rangeStartOffset = 0): { totalBytes: number; supportsRange: boolean } {
    const contentRange = String(headers["content-range"] || "");
    const contentLength = String(headers["content-length"] || "");
    const acceptRanges = String(headers["accept-ranges"] || "").toLowerCase();

    if (contentRange) {
        const match = contentRange.match(/\/(\d+)/);
        if (match) {
            return { totalBytes: parseInt(match[1], 10), supportsRange: true };
        }
    }

    const parsedLen = contentLength ? parseInt(contentLength, 10) : 0;
    return {
        totalBytes: parsedLen > 0 ? rangeStartOffset + parsedLen : 0,
        supportsRange: acceptRanges === "bytes"
    };
}

interface ProbeResult {
    srv: DownloadServer;
    directUrl: string;
    finalUrl?: string;
    bytesPerSec: number;
    totalBytes: number;
    supportsRange: boolean;
    isHtml: boolean;
    error?: string;
}

const PROBE_SAMPLE_BYTES = 512 * 1024;

async function probeMirrorSpeed(srv: DownloadServer, directUrl: string, abortSignal?: AbortSignal): Promise<ProbeResult> {
    const headers = {
        ...buildDownloadHeaders(directUrl),
        Range: `bytes=0-${PROBE_SAMPLE_BYTES - 1}`
    };
    const t0 = Date.now();
    let conn: HttpStreamResponse | null = null;
    try {
        conn = await openHttpGetStream(directUrl, headers, 6000, abortSignal);
        const ct = String(conn.headers["content-type"] || "").toLowerCase();
        const cd = String(conn.headers["content-disposition"] || "");
        const resolvedFinalUrl = conn.finalUrl || directUrl;
        if (conn.statusCode === 416) {
            conn.destroy();
            return { srv, directUrl, finalUrl: resolvedFinalUrl, bytesPerSec: 0, totalBytes: 0, supportsRange: true, isHtml: false, error: "HTTP 416" };
        }
        if (conn.statusCode !== 200 && conn.statusCode !== 206) {
            conn.destroy();
            return { srv, directUrl, finalUrl: resolvedFinalUrl, bytesPerSec: 0, totalBytes: 0, supportsRange: false, isHtml: false, error: `HTTP ${conn.statusCode}` };
        }
        if (ct.includes("text/html") && !cd) {
            conn.destroy();
            return { srv, directUrl, finalUrl: resolvedFinalUrl, bytesPerSec: 0, totalBytes: 0, supportsRange: false, isHtml: true, error: `HTML response (${ct})` };
        }

        const { totalBytes, supportsRange: hdrRange } = parseTotalBytesFromHeaders(conn.headers, 0);
        const supportsRange = conn.statusCode === 206 || hdrRange;

        const received = await new Promise<number>((resolveBytes, rejectBytes) => {
            let n = 0;
            let done = false;
            const finish = (err?: any) => {
                if (done) return;
                done = true;
                try { conn?.destroy(); } catch {}
                if (err && n === 0) rejectBytes(err);
                else resolveBytes(n);
            };
            conn!.stream.on("data", (chunk: Buffer) => {
                n += chunk.length;
                if (n >= PROBE_SAMPLE_BYTES) {
                    finish();
                }
            });
            conn!.stream.once("end", () => finish());
            conn!.stream.once("error", (err) => finish(err));
        });

        const elapsedSec = Math.max(0.05, (Date.now() - t0) / 1000);
        return {
            srv,
            directUrl,
            finalUrl: resolvedFinalUrl,
            bytesPerSec: received / elapsedSec,
            totalBytes,
            supportsRange,
            isHtml: false
        };
    } catch (err: any) {
        try { conn?.destroy(); } catch {}
        return {
            srv,
            directUrl,
            bytesPerSec: 0,
            totalBytes: 0,
            supportsRange: false,
            isHtml: false,
            error: err?.message || String(err)
        };
    }
}

interface ChunkMetaFile {
    totalBytes: number;
    chunkSize: number;
    completed: number[];
}

function loadOrInitChunkMeta(metaPath: string, partPath: string, totalBytes: number, chunkSize: number): Set<number> {
    if (existsSync(metaPath) && existsSync(partPath)) {
        try {
            const parsed = JSON.parse(readFileSync(metaPath, "utf8")) as ChunkMetaFile;
            if (parsed.totalBytes === totalBytes && parsed.chunkSize === chunkSize && Array.isArray(parsed.completed)) {
                return new Set(parsed.completed);
            }
        } catch {}
    }
    return new Set<number>();
}

function saveChunkMeta(metaPath: string, totalBytes: number, chunkSize: number, completed: Set<number>) {
    try {
        const payload: ChunkMetaFile = {
            totalBytes,
            chunkSize,
            completed: Array.from(completed)
        };
        writeFileSync(metaPath, JSON.stringify(payload));
    } catch {}
}

/**
 * Multi-connection HTTP Range downloader (IDM-style parallel segments) writing into `.part` + `.part.meta`.
 */
async function downloadParallelRanges(
    directUrl: string,
    targetPath: string,
    totalBytes: number,
    onProgress?: (progress: DownloadProgress) => void,
    abortSignal?: AbortSignal
): Promise<{ success: boolean; totalBytes: number; partialBytesCompleted: number }> {
    const partPath = `${targetPath}.part`;
    const metaPath = `${partPath}.meta`;
    const chunkSize = totalBytes > 4 * 1024 * 1024 * 1024 ? 16 * 1024 * 1024 : 8 * 1024 * 1024;
    const totalChunks = Math.ceil(totalBytes / chunkSize);
    const concurrency = Math.min(4, totalChunks);

    const completedChunks = loadOrInitChunkMeta(metaPath, partPath, totalBytes, chunkSize);
    const inFlightBytes = new Map<number, number>();
    let baseCompletedBytes = 0;
    for (const idx of completedChunks) {
        const st = idx * chunkSize;
        const en = Math.min(totalBytes - 1, (idx + 1) * chunkSize - 1);
        baseCompletedBytes += (en - st + 1);
    }

    const fileExists = existsSync(partPath) && completedChunks.size > 0;
    const fh = await fsOpen(partPath, fileExists ? "r+" : "w");

    let nextChunkIdx = 0;
    let fatalError: Error | null = null;
    const activeConns = new Set<HttpStreamResponse>();

    let lastSpeedTime = Date.now();
    let lastBytesSnapshot = baseCompletedBytes;
    let currentSpeed = 0;
    let lastBroadcastTime = 0;

    const getDownloadedNow = () => {
        let inflight = 0;
        for (const v of inFlightBytes.values()) inflight += v;
        return Math.min(totalBytes, baseCompletedBytes + inflight);
    };

    const emitProgress = (force = false) => {
        if (!onProgress) return;
        const now = Date.now();
        const dlNow = getDownloadedNow();
        const speedDelta = now - lastSpeedTime;
        if (speedDelta >= 1000) {
            const bytesDelta = Math.max(0, dlNow - lastBytesSnapshot);
            currentSpeed = (bytesDelta / speedDelta) * 1000;
            lastBytesSnapshot = dlNow;
            lastSpeedTime = now;
        }
        if (force || now - lastBroadcastTime >= 500) {
            lastBroadcastTime = now;
            const percent = totalBytes > 0 ? Math.min(100, Math.round((dlNow / totalBytes) * 100)) : 0;
            const remainingBytes = Math.max(0, totalBytes - dlNow);
            const etaSeconds = currentSpeed > 0 ? remainingBytes / currentSpeed : 0;
            onProgress({
                percent,
                speed: formatSpeed(currentSpeed),
                eta: formatEta(etaSeconds),
                downloadedBytes: dlNow,
                totalBytes,
                downloadedStr: formatBytes(dlNow),
                totalStr: formatBytes(totalBytes)
            });
        }
    };

    const onAbort = () => {
        for (const c of activeConns) {
            try { c.destroy(); } catch {}
        }
    };
    abortSignal?.addEventListener("abort", onAbort, { once: true });

    const headersBase = buildDownloadHeaders(directUrl);
    const FLUSH_THRESHOLD = 1024 * 1024; // 1 MB coalesced pwrite buffer

    const downloadSingleChunk = async (chunkIdx: number) => {
        const chunkStart = chunkIdx * chunkSize;
        const chunkEnd = Math.min(totalBytes - 1, (chunkIdx + 1) * chunkSize - 1);
        const chunkLen = chunkEnd - chunkStart + 1;
        let writtenInChunk = 0;

        for (let attempt = 1; attempt <= 5; attempt++) {
            if (abortSignal?.aborted || fatalError) {
                throw Object.assign(new Error("Download aborted"), { name: "AbortError" });
            }

            const rangeStart = chunkStart + writtenInChunk;
            let conn: HttpStreamResponse | null = null;
            try {
                conn = await openHttpGetStream(
                    directUrl,
                    { ...headersBase, Range: `bytes=${rangeStart}-${chunkEnd}` },
                    20_000,
                    abortSignal
                );
                activeConns.add(conn);

                if (conn.statusCode !== 206 && !(conn.statusCode === 200 && rangeStart === 0 && totalChunks === 1)) {
                    throw new Error(`HTTP ${conn.statusCode} on range chunk`);
                }

                const pendingBufs: Buffer[] = [];
                let pendingLen = 0;

                const flushPending = async () => {
                    if (pendingLen === 0) return;
                    const merged = pendingBufs.length === 1 ? pendingBufs[0] : Buffer.concat(pendingBufs, pendingLen);
                    pendingBufs.length = 0;
                    pendingLen = 0;
                    const remainingCapacity = chunkLen - writtenInChunk;
                    const toWrite = merged.length > remainingCapacity ? merged.subarray(0, remainingCapacity) : merged;
                    if (toWrite.length > 0) {
                        await fh.write(toWrite, 0, toWrite.length, chunkStart + writtenInChunk);
                        writtenInChunk += toWrite.length;
                        inFlightBytes.set(chunkIdx, writtenInChunk);
                        emitProgress();
                    }
                };

                for await (const rawChunk of conn.stream) {
                    if (abortSignal?.aborted || fatalError) {
                        throw Object.assign(new Error("Download aborted"), { name: "AbortError" });
                    }
                    const buf = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
                    pendingBufs.push(buf);
                    pendingLen += buf.length;
                    if (pendingLen >= FLUSH_THRESHOLD) {
                        await flushPending();
                    }
                    if (writtenInChunk >= chunkLen) break;
                }
                await flushPending();

                activeConns.delete(conn);
                conn.destroy();

                if (writtenInChunk >= chunkLen) {
                    inFlightBytes.delete(chunkIdx);
                    completedChunks.add(chunkIdx);
                    baseCompletedBytes += chunkLen;
                    saveChunkMeta(metaPath, totalBytes, chunkSize, completedChunks);
                    emitProgress();
                    return;
                }
                throw new Error(`Short chunk read (${writtenInChunk}/${chunkLen})`);
            } catch (err: any) {
                if (conn) {
                    activeConns.delete(conn);
                    try { conn.destroy(); } catch {}
                }
                if (abortSignal?.aborted || err?.name === "AbortError") throw err;
                if (attempt >= 5) throw err;
                await new Promise(r => setTimeout(r, Math.min(3000, attempt * 600)));
            }
        }
    };

    try {
        await fh.truncate(totalBytes);
        emitProgress(true);

        const worker = async () => {
            while (!fatalError && !abortSignal?.aborted) {
                let targetChunk = -1;
                while (nextChunkIdx < totalChunks) {
                    const candidate = nextChunkIdx++;
                    if (!completedChunks.has(candidate)) {
                        targetChunk = candidate;
                        break;
                    }
                }
                if (targetChunk === -1) return;
                try {
                    await downloadSingleChunk(targetChunk);
                } catch (err: any) {
                    if (!fatalError) fatalError = err;
                    onAbort();
                    return;
                }
            }
        };

        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        if (abortSignal?.aborted) {
            saveChunkMeta(metaPath, totalBytes, chunkSize, completedChunks);
            throw Object.assign(new Error("Download aborted by user"), { name: "AbortError" });
        }
        if (fatalError) {
            saveChunkMeta(metaPath, totalBytes, chunkSize, completedChunks);
            throw fatalError;
        }

        await fh.sync().catch(() => {});
        await fh.close();
        try { rmSync(metaPath, { force: true }); } catch {}
        renameSync(partPath, targetPath);

        if (onProgress) {
            onProgress({
                percent: 100,
                speed: "0 MB/s",
                eta: "0s",
                downloadedBytes: totalBytes,
                totalBytes,
                downloadedStr: formatBytes(totalBytes),
                totalStr: formatBytes(totalBytes)
            });
        }
        return { success: true, totalBytes, partialBytesCompleted: totalBytes };
    } catch (err) {
        try { await fh.close(); } catch {}
        throw err;
    } finally {
        abortSignal?.removeEventListener("abort", onAbort);
    }
}

/**
 * Downloads a single stream via IPv4 keep-alive with 4 MB write buffer and up to 3 transparent Range retries.
 */
async function downloadSequentialWithResume(
    directUrl: string,
    targetPath: string,
    onProgress?: (progress: DownloadProgress) => void,
    abortSignal?: AbortSignal
): Promise<{ success: boolean; totalBytes: number; isHtmlFallback?: boolean; resolvedFallbacks?: DownloadServer[] }> {
    let totalBytes = 0;

    for (let attempt = 1; attempt <= 4; attempt++) {
        if (abortSignal?.aborted) {
            throw Object.assign(new Error("Download aborted by user"), { name: "AbortError" });
        }

        let existingBytes = 0;
        if (existsSync(targetPath)) {
            existingBytes = statSync(targetPath).size;
        }

        const headers = buildDownloadHeaders(directUrl);
        if (existingBytes > 0) {
            headers["Range"] = `bytes=${existingBytes}-`;
        }

        let conn: HttpStreamResponse | null = null;
        try {
            conn = await openHttpGetStream(directUrl, headers, 25_000, abortSignal);

            if (conn.statusCode === 416 && existingBytes > 0) {
                const cr = String(conn.headers["content-range"] || "");
                const crMatch = cr.match(/\/(\d+)/);
                const serverTotal = crMatch ? parseInt(crMatch[1], 10) : existingBytes;
                conn.destroy();
                if (serverTotal > 0 && existingBytes === serverTotal) {
                    return { success: true, totalBytes: serverTotal };
                }
                console.warn(`[DOWNLOAD-STREAM] Stale partial file on 416 (disk=${existingBytes}, server=${serverTotal}). Restarting cleanly...`);
                try { unlinkSync(targetPath); } catch {}
                continue;
            }

            if (conn.statusCode !== 200 && conn.statusCode !== 206) {
                const code = conn.statusCode;
                conn.destroy();
                throw new Error(`HTTP status ${code}`);
            }

            const contentType = String(conn.headers["content-type"] || "").toLowerCase();
            if (contentType.includes("text/html") && !conn.headers["content-disposition"]) {
                conn.destroy();
                console.warn(`[DOWNLOAD-STREAM] Server returned HTML content-type (${contentType}). Attempting on-the-fly resolution...`);
                const resolved = await resolveIntermediateLink(directUrl);
                if (resolved.length > 0) {
                    return { success: false, totalBytes: 0, isHtmlFallback: true, resolvedFallbacks: resolved };
                }
                throw new Error(`Server returned HTML web page instead of media stream`);
            }

            const parsedInfo = parseTotalBytesFromHeaders(conn.headers, existingBytes);
            if (parsedInfo.totalBytes > 0) totalBytes = parsedInfo.totalBytes;

            if (totalBytes > 0 && existingBytes > totalBytes) {
                conn.destroy();
                console.warn(`[DOWNLOAD-STREAM] Stale oversized file on disk (${existingBytes} > ${totalBytes}). Removing stale file and restarting cleanly...`);
                try { unlinkSync(targetPath); } catch {}
                continue;
            }
            if (totalBytes > 0 && existingBytes === totalBytes) {
                conn.destroy();
                return { success: true, totalBytes };
            }

            const writeFlag = (conn.statusCode === 206 && existingBytes > 0) ? "a" : "w";
            let downloadedBytes = writeFlag === "a" ? existingBytes : 0;

            const writeStream = createWriteStream(targetPath, {
                flags: writeFlag,
                highWaterMark: 4 * 1024 * 1024
            });

            let lastSpeedCalcTime = Date.now();
            let bytesSinceLastCalc = 0;
            let currentSpeed = 0;
            let lastBroadcastTime = 0;

            conn.stream.on("data", (chunk: Buffer) => {
                downloadedBytes += chunk.length;
                bytesSinceLastCalc += chunk.length;

                const now = Date.now();
                const delta = now - lastSpeedCalcTime;

                if (delta >= 1000) {
                    currentSpeed = (bytesSinceLastCalc / delta) * 1000;
                    bytesSinceLastCalc = 0;
                    lastSpeedCalcTime = now;
                }

                if (now - lastBroadcastTime >= 500 && onProgress) {
                    lastBroadcastTime = now;
                    const percent = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
                    const remainingBytes = Math.max(0, totalBytes - downloadedBytes);
                    const etaSeconds = currentSpeed > 0 ? remainingBytes / currentSpeed : 0;

                    onProgress({
                        percent,
                        speed: formatSpeed(currentSpeed),
                        eta: formatEta(etaSeconds),
                        downloadedBytes,
                        totalBytes,
                        downloadedStr: formatBytes(downloadedBytes),
                        totalStr: formatBytes(totalBytes)
                    });
                }
            });

            try {
                await pipeline(conn.stream, writeStream, { signal: abortSignal });
            } catch (streamErr: any) {
                try { writeStream.destroy(); } catch {}
                try { conn.destroy(); } catch {}
                throw streamErr;
            }

            if (onProgress) {
                onProgress({
                    percent: 100,
                    speed: "0 MB/s",
                    eta: "0s",
                    downloadedBytes: totalBytes || downloadedBytes,
                    totalBytes: totalBytes || downloadedBytes,
                    downloadedStr: formatBytes(totalBytes || downloadedBytes),
                    totalStr: formatBytes(totalBytes || downloadedBytes)
                });
            }

            return { success: true, totalBytes: downloadedBytes };
        } catch (err: any) {
            try { conn?.destroy(); } catch {}
            if (abortSignal?.aborted || err?.name === "AbortError") throw err;
            const supportsServerRange = conn?.headers?.["accept-ranges"] === "bytes" || conn?.statusCode === 206;
            const maxRetryForMirror = supportsServerRange ? 4 : 2;
            const canRetrySameMirror = attempt < maxRetryForMirror && (supportsServerRange || /stall|reset|ECONN|ETIMEDOUT|terminated|Short/i.test(err?.message || ""));
            if (!canRetrySameMirror) throw err;
            console.warn(`[DOWNLOAD-STREAM] Transient drop on attempt ${attempt}/${maxRetryForMirror} (${err.message}). Resuming cleanly...`);
            await new Promise(r => setTimeout(r, Math.min(3000, attempt * 750)));
        }
    }

    throw new Error("Download stream failed after retries");
}

/**
 * Downloads a file via multi-mirror speed probing, IPv4 parallel HTTP Range chunks, and Range resume fallback
 */
export async function downloadHttpStream(
    servers: DownloadServer[],
    targetPath: string,
    onProgress?: (progress: DownloadProgress) => void,
    abortSignal?: AbortSignal,
    options?: { resetStalePartialOnSwitch?: boolean }
): Promise<{ success: boolean; finalPath: string; totalBytes: number; error?: string }> {
    ensureDir(dirname(targetPath));

    if (!servers || servers.length === 0) {
        return { success: false, finalPath: targetPath, totalBytes: 0, error: "No available download servers provided" };
    }

    let lastError = "Download failed";
    const serverList: DownloadServer[] = [];
    const seenUrls = new Set<string>();

    const enqueueServers = (items: DownloadServer[], insertAt?: number): number => {
        const fresh: DownloadServer[] = [];
        for (const item of items) {
            if (!item?.download_url || !item.download_url.startsWith("http")) continue;
            const norm = normalizeDirectStreamUrl(item.download_url);
            if (!norm || seenUrls.has(norm)) continue;
            seenUrls.add(norm);
            fresh.push({ ...item, download_url: norm });
        }
        if (fresh.length === 0) return 0;
        if (insertAt !== undefined) {
            serverList.splice(insertAt, 0, ...fresh);
        } else {
            serverList.push(...fresh);
        }
        return fresh.length;
    };

    enqueueServers(servers);

    // Resolve any initial intermediate links cleanly before probing direct mirror speeds
    for (let i = 0; i < serverList.length; i++) {
        if (abortSignal?.aborted) {
            return { success: false, finalPath: targetPath, totalBytes: 0, error: "Download aborted by user" };
        }
        if (isIntermediateUrl(serverList[i].download_url)) {
            const rawUrl = serverList[i].download_url;
            console.log(`[DOWNLOAD-STREAM] Resolving intermediate URL (${rawUrl.substring(0, 60)}...)...`);
            const resolved = await resolveIntermediateLink(rawUrl);
            if (resolved.length > 0) {
                serverList.splice(i, 1);
                const added = enqueueServers(resolved, i);
                if (added > 0) i--;
            }
        }
    }

    // Probe direct candidate mirrors in parallel so we always pick the fastest working CDN first
    const directCandidates = serverList.filter(s => !isIntermediateUrl(s.download_url)).slice(0, 6);
    const probedMap = new Map<string, ProbeResult>();
    if (directCandidates.length >= 2) {
        console.log(`[DOWNLOAD-STREAM] Probing ${directCandidates.length} mirrors for fastest throughput...`);
        const results = await Promise.all(
            directCandidates.map(s => probeMirrorSpeed(s, s.download_url, abortSignal))
        );
        for (const r of results) {
            probedMap.set(r.directUrl, r);
            if (!r.error && !r.isHtml) {
                console.log(`[DOWNLOAD-STREAM]   Mirror "${r.srv.server_name}" -> ${formatSpeed(r.bytesPerSec)} (${r.supportsRange ? "Range OK" : "Single Stream"})`);
            } else {
                console.warn(`[DOWNLOAD-STREAM]   Mirror "${r.srv.server_name}" skipped/slow probe: ${r.error}`);
            }
        }

        const fastHealthy = results
            .filter(r => !r.error && !r.isHtml && r.bytesPerSec > 0)
            .sort((a, b) => {
                // Parallel 4-conn Range + resume reliability strongly beats non-Range single-stream (e.g. Google CDN stalls)
                if (a.supportsRange !== b.supportsRange) return a.supportsRange ? -1 : 1;
                return b.bytesPerSec - a.bytesPerSec;
            })
            .map(r => r.srv);
        const fastSet = new Set(fastHealthy.map(s => s.download_url));
        const untestedOrFallback = serverList.filter(s => !fastSet.has(s.download_url) && !probedMap.get(s.download_url)?.isHtml && !probedMap.get(s.download_url)?.error);
        const erroredFallback = serverList.filter(s => Boolean(probedMap.get(s.download_url)?.error) && !probedMap.get(s.download_url)?.isHtml);
        const htmlFallback = serverList.filter(s => Boolean(probedMap.get(s.download_url)?.isHtml));
        serverList.length = 0;
        serverList.push(...fastHealthy, ...untestedOrFallback, ...erroredFallback, ...htmlFallback);
    }

    for (let srvIdx = 0; srvIdx < serverList.length; srvIdx++) {
        const srv = serverList[srvIdx];
        const directUrl = srv.download_url;
        if (!directUrl || !directUrl.startsWith("http")) continue;

        if (isIntermediateUrl(directUrl)) {
            const resolved = await resolveIntermediateLink(directUrl);
            if (resolved.length > 0 && enqueueServers(resolved, srvIdx + 1) > 0) {
                continue;
            }
        }

        console.log(`[DOWNLOAD-STREAM] Attempting server [${srvIdx + 1}/${serverList.length}]: ${srv.server_name} (${srv.server_type}) -> ${directUrl.substring(0, 70)}...`);

        try {
            if (abortSignal?.aborted) {
                return { success: false, finalPath: targetPath, totalBytes: 0, error: "Download aborted by user" };
            }

            let probe = probedMap.get(directUrl);
            if (!probe) {
                probe = await probeMirrorSpeed(srv, directUrl, abortSignal);
                probedMap.set(directUrl, probe);
            }

            if (probe.isHtml) {
                let added = 0;
                const unwrappedFinal = probe.finalUrl ? normalizeDirectStreamUrl(probe.finalUrl) : "";
                if (unwrappedFinal && unwrappedFinal !== directUrl) {
                    added += enqueueServers([{ ...srv, download_url: unwrappedFinal }], srvIdx + 1);
                }
                if (added === 0) {
                    const resolved = await resolveIntermediateLink(directUrl);
                    added += enqueueServers(resolved, srvIdx + 1);
                }
                if (added > 0) {
                    continue;
                }
                throw new Error(probe.error || "Server returned HTML page instead of media stream");
            }

            let existingSequentialBytes = existsSync(targetPath) ? statSync(targetPath).size : 0;
            if (probe.totalBytes > 0 && existingSequentialBytes > probe.totalBytes) {
                console.warn(`[DOWNLOAD-STREAM] Removing oversized partial file (${existingSequentialBytes} > ${probe.totalBytes}) before retry`);
                try { unlinkSync(targetPath); } catch {}
                existingSequentialBytes = 0;
            }
            if (probe.totalBytes > 0 && existingSequentialBytes === probe.totalBytes) {
                console.log(`[DOWNLOAD-STREAM] File already complete on disk: ${formatBytes(probe.totalBytes)}`);
                return { success: true, finalPath: targetPath, totalBytes: probe.totalBytes };
            }

            // When retrying after a failed attempt, prefer switching a legacy partial raw file (< totalBytes) to 4-conn parallel Range R2/FSL
            const canSwitchToParallelOnRetry =
                Boolean(options?.resetStalePartialOnSwitch) &&
                !probe.error &&
                probe.supportsRange &&
                probe.totalBytes >= 16 * 1024 * 1024 &&
                existingSequentialBytes > 0 &&
                !existsSync(`${targetPath}.part`);

            if (canSwitchToParallelOnRetry) {
                console.log(`[DOWNLOAD-STREAM] Clearing partial legacy stream (${formatBytes(existingSequentialBytes)}) on Retry to use 4-connection parallel Range engine`);
                try { unlinkSync(targetPath); } catch {}
                existingSequentialBytes = 0;
            }

            // Use 4-connection parallel HTTP Range downloader for files >= 16 MB unless continuing a legacy non-.part file
            const canUseParallelRanges =
                !probe.error &&
                probe.supportsRange &&
                probe.totalBytes >= 16 * 1024 * 1024 &&
                existingSequentialBytes === 0;

            if (canUseParallelRanges) {
                console.log(`[DOWNLOAD-STREAM] Using 4-connection parallel Range engine (${formatBytes(probe.totalBytes)})`);
                const parallelRes = await downloadParallelRanges(directUrl, targetPath, probe.totalBytes, onProgress, abortSignal);
                console.log(`[DOWNLOAD-STREAM] Parallel download completed: ${targetPath} (${formatBytes(parallelRes.totalBytes)})`);
                return { success: true, finalPath: targetPath, totalBytes: parallelRes.totalBytes };
            }

            const seqRes = await downloadSequentialWithResume(directUrl, targetPath, onProgress, abortSignal);
            if (seqRes.isHtmlFallback && seqRes.resolvedFallbacks) {
                if (enqueueServers(seqRes.resolvedFallbacks, srvIdx + 1) > 0) {
                    continue;
                }
                throw new Error("Server returned HTML page instead of media stream");
            }
            console.log(`[DOWNLOAD-STREAM] Download completed successfully: ${targetPath} (${formatBytes(seqRes.totalBytes)})`);
            return { success: true, finalPath: targetPath, totalBytes: seqRes.totalBytes };

        } catch (err: any) {
            if (abortSignal?.aborted || err?.name === "AbortError") {
                return { success: false, finalPath: targetPath, totalBytes: 0, error: "Download aborted by user" };
            }
            lastError = err?.message || String(err);
            console.warn(`[DOWNLOAD-STREAM] Server [${srvIdx + 1}] failed (${srv.server_name}): ${lastError}. Attempting next server...`);
        }
    }

    return { success: false, finalPath: targetPath, totalBytes: 0, error: `All ${serverList.length} download servers failed. Last error: ${lastError}` };
}
