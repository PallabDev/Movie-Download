import { db, schema } from "../../common/db/index.js";
import { eq, or } from "drizzle-orm";
import {
    getMoviePath,
    getSeriesPath,
    getBatchPackPath,
    cleanSeriesTitleAndSeason,
    downloadHttpStream,
    formatBytes,
    type DownloadProgress
} from "../download/downloader.js";
import {
    searchMedia,
    getMediaFormatDetails,
    getDownloadLinks,
    resolveSpecificFormatLink,
    selectBest720pQuality,
    sortServersByPriority,
    type DownloadServer,
    type ScraperSourceConfig
} from "../download/api-client.js";
import { broadcastDownloadProgress, broadcastDownloadComplete } from "../web/ws.js";
import { lookupMedia, cleanMediaTitle } from "../../common/tmdb/client.js";
import { parseMediaWithAI } from "../ai/cleaner.js";

export interface DownloadJobData {
    requestId: string;
    type: "movie" | "series";
    title: string;
    year?: string;
    season?: number;
    episode?: number;
    quality?: string;
    fileSize?: string;
    qualityKey?: string;
    targetUrl?: string;
    downloadUrl?: string;
    servers?: DownloadServer[];
    isBatchPack?: boolean;
    fileName?: string;
    fileSizeBytes?: number;
    cleanTitle?: string;
    linkUrl?: string;
    flickRequestId?: string;
    forceReResolve?: boolean;
    // Legacy compatibility fields
    bot?: string;
    btnMsgId?: number;
    buttonText?: string;
    optionIndex?: number;
    page?: number;
    buttonRow?: number;
    buttonCol?: number;
    savedMsgId?: number;
}

export function buildPersistedJobMeta(data: Partial<DownloadJobData>): Record<string, any> {
    return {
        ...(data.targetUrl ? { targetUrl: data.targetUrl } : {}),
        ...(data.qualityKey ? { qualityKey: data.qualityKey } : {}),
        ...(data.linkUrl ? { linkUrl: data.linkUrl } : {}),
        ...(data.downloadUrl ? { downloadUrl: data.downloadUrl } : {}),
        ...(Array.isArray(data.servers) && data.servers.length > 0 ? { servers: data.servers } : {}),
        ...(typeof data.isBatchPack === "boolean" ? { isBatchPack: data.isBatchPack } : {}),
        ...(data.fileName ? { fileName: data.fileName } : {}),
        ...(data.cleanTitle ? { cleanTitle: data.cleanTitle } : {}),
        ...(data.quality ? { quality: data.quality } : {}),
    };
}

export interface Job {
    id: string;
    data: DownloadJobData;
    status: "waiting" | "active" | "paused" | "completed" | "failed" | "cancelled";
    createdAt: Date;
}

const activeJobSignals = new Map<string, { paused: boolean; cancelled: boolean; abortController?: AbortController }>();
const activeJobTargetPaths = new Map<string, string>();

class MemoryQueue {
    private jobs: Map<string, Job> = new Map();
    private processor: ((job: Job) => Promise<void>) | null = null;
    private processing = false;

    setProcessor(fn: (job: Job) => Promise<void>) { this.processor = fn; }

    addJob(data: DownloadJobData): Job {
        const hasRecoveryFields = Boolean(data.targetUrl || data.linkUrl || data.downloadUrl || (data.servers && data.servers.length > 0));
        if (hasRecoveryFields) {
            updateDB(data.requestId, { jobMeta: buildPersistedJobMeta(data) }).catch(() => {});
        }

        // 1. If job with same requestId already exists, reuse and merge updated recovery fields
        const existing = Array.from(this.jobs.values()).find(j => j.data.requestId === data.requestId);
        if (existing) {
            for (const [k, v] of Object.entries(data)) {
                if (v !== undefined) {
                    (existing.data as any)[k] = v;
                }
            }
            existing.status = "waiting";
            activeJobSignals.set(data.requestId, { paused: false, cancelled: false, abortController: new AbortController() });
            console.log(`[QUEUE] Reusing existing job for "${data.title}" (requestId: ${data.requestId})`);
            setTimeout(() => this.runNext(), 0);
            return existing;
        }

        // 2. Prevent duplicate jobs for the same title and type if already active or waiting in queue
        const duplicate = Array.from(this.jobs.values()).find(j =>
            (j.status === "active" || j.status === "waiting") &&
            j.data.title.toLowerCase().trim() === data.title.toLowerCase().trim() &&
            j.data.type === data.type &&
            j.data.season === data.season &&
            j.data.episode === data.episode
        );
        if (duplicate) {
            console.log(`[QUEUE DEDUP] Ignored duplicate job for "${data.title}" - already ${duplicate.status} (Job ID: ${duplicate.id})`);
            if (data.requestId && data.requestId !== duplicate.data.requestId) {
                db.delete(schema.downloads).where(eq(schema.downloads.requestId, data.requestId)).catch(() => {});
            }
            return duplicate;
        }

        const id = `job_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        const job: Job = {
            id,
            data,
            status: "waiting",
            createdAt: new Date(),
        };
        this.jobs.set(id, job);
        activeJobSignals.set(data.requestId, { paused: false, cancelled: false, abortController: new AbortController() });
        console.log(`[QUEUE] Job added: "${data.title}" (${data.type}) [Queue size: ${this.jobs.size}]`);
        setTimeout(() => this.runNext(), 0);
        return job;
    }

    pauseJob(requestId: string): boolean {
        const job = Array.from(this.jobs.values()).find(j => j.data.requestId === requestId);
        const signal = activeJobSignals.get(requestId) || { paused: false, cancelled: false };
        signal.paused = true;
        if (signal.abortController) {
            try { signal.abortController.abort(); } catch {}
        }
        activeJobSignals.set(requestId, signal);
        if (job) job.status = "paused";
        updateDB(requestId, { status: "paused" }).catch(() => {});
        console.log(`[QUEUE] Job paused: "${job?.data.title || requestId}"`);
        return true;
    }

    resumeJob(requestId: string): boolean {
        const job = Array.from(this.jobs.values()).find(j => j.data.requestId === requestId);
        if (!job) return false;
        job.status = "waiting";
        const signal = { paused: false, cancelled: false, abortController: new AbortController() };
        activeJobSignals.set(requestId, signal);
        updateDB(requestId, { status: "queued" }).catch(() => {});
        console.log(`[QUEUE] Job resumed: "${job.data.title}"`);
        setTimeout(() => this.runNext(), 0);
        return true;
    }

    retryJob(requestId: string): boolean {
        const job = Array.from(this.jobs.values()).find(j => j.data.requestId === requestId);
        if (job) {
            job.status = "waiting";
            job.data.forceReResolve = true;
            activeJobSignals.set(requestId, { paused: false, cancelled: false, abortController: new AbortController() });
            updateDB(requestId, { status: "queued", error: null }).catch(() => {});
            console.log(`[QUEUE] Job retrying (re-resolving links): "${job.data.title}"`);
            setTimeout(() => this.runNext(), 0);
            return true;
        }
        return false;
    }

    getJobTargetPath(requestId: string): string | undefined {
        return activeJobTargetPaths.get(requestId);
    }

    cancelJob(requestId: string, markCancelledInDb = true): boolean {
        const job = Array.from(this.jobs.values()).find(j => j.data.requestId === requestId);
        const signal = activeJobSignals.get(requestId) || { paused: false, cancelled: false };
        signal.cancelled = true;
        if (signal.abortController) {
            try { signal.abortController.abort(); } catch {}
        }
        activeJobSignals.set(requestId, signal);
        if (job) {
            job.status = "cancelled";
            this.jobs.delete(job.id);
        }
        if (markCancelledInDb) {
            updateDB(requestId, { status: "cancelled" }).catch(() => {});
        }
        console.log(`[QUEUE] Job cancelled: "${job?.data.title || requestId}"`);
        return true;
    }

    clearFailed(): number {
        let count = 0;
        for (const [k, v] of this.jobs) {
            if (v.status === "failed" || v.status === "cancelled") {
                this.jobs.delete(k);
                count++;
            }
        }
        return count;
    }

    getJob(requestId: string): Job | undefined {
        return Array.from(this.jobs.values()).find(j => j.data.requestId === requestId);
    }

    private async runNext() {
        if (this.processing || !this.processor) return;
        const waiting = Array.from(this.jobs.values()).find((j) => j.status === "waiting");
        if (!waiting) return;
        this.processing = true;
        waiting.status = "active";
        try {
            await this.processor(waiting);
            if (waiting.status === "active") {
                waiting.status = "completed";
            }
        } catch (err) {
            const currentStatus = waiting.status as string;
            if (currentStatus !== "paused" && currentStatus !== "cancelled") {
                waiting.status = "failed";
                console.error(`[QUEUE] Job ${waiting.id} failed:`, err);
            }
        } finally {
            this.processing = false;
            setTimeout(() => this.runNext(), 100);
        }
    }

    getStats() {
        const all = Array.from(this.jobs.values());
        return {
            waiting: all.filter((j) => j.status === "waiting").length,
            active: all.filter((j) => j.status === "active").length,
            paused: all.filter((j) => j.status === "paused").length,
            completed: all.filter((j) => j.status === "completed").length,
            failed: all.filter((j) => j.status === "failed").length,
        };
    }
}

export const downloadQueue = new MemoryQueue();

async function updateDB(requestId: string, updates: Record<string, any>) {
    try {
        await db.update(schema.downloads).set({ ...updates, updatedAt: new Date() }).where(eq(schema.downloads.requestId, requestId));
    } catch (err) {
        console.error("[DB] Update error:", err);
    }
}

/**
 * Backward compatibility stub
 */
export async function secureBotFileToSavedMessages(..._args: any[]): Promise<any> {
    return null;
}

async function getEnabledScraperSourcesForWorker(): Promise<ScraperSourceConfig[] | undefined> {
    try {
        const rows = await db.select().from(schema.scraperSources)
            .where(eq(schema.scraperSources.enabled, true))
            .orderBy(schema.scraperSources.priority);
        if (rows && rows.length > 0) {
            return rows.map((r) => ({
                name: r.name,
                type: r.type,
                baseUrl: r.baseUrl,
                enabled: Boolean(r.enabled),
                priority: r.priority,
            }));
        }
    } catch {}
    return undefined;
}

function normalizeRetryMatchText(val: string): string {
    return (val || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

async function recoverServersViaScraperSearch(data: DownloadJobData): Promise<DownloadServer[]> {
    const rawTitle = data.cleanTitle || data.title || "";
    const strippedRaw = rawTitle
        .replace(/\((?:full\s*batch|full\s*season|batch\s*pack|all\s*episodes|19\d{2}|20\d{2}|season\s*\d+)\)/gi, " ")
        .replace(/[-–—]\s*season\s*\d+/gi, " ")
        .replace(/\bS\d{1,2}(?:[-._\s]*E\d{1,3})?\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    const cleaned = cleanMediaTitle(strippedRaw || rawTitle);
    const searchQuery = cleaned.title || strippedRaw || rawTitle;
    if (!searchQuery || searchQuery.length < 2) return [];

    console.log(`[WORKER RECOVERY] Searching scrapers to recover links for "${data.title}" (query="${searchQuery}", type=${data.type}, size="${data.fileSize || ""}")`);
    const sources = await getEnabledScraperSourcesForWorker();
    let hits = await searchMedia(searchQuery, sources);
    if ((!hits || hits.length === 0) && data.year) {
        hits = await searchMedia(`${searchQuery} ${data.year}`, sources);
    }
    if (!hits || hits.length === 0) return [];

    const targetTokens = normalizeRetryMatchText(searchQuery).split(" ").filter(t => t.length >= 2);
    const normWantedSize = normalizeRetryMatchText(data.fileSize || "");
    const targetSeason = data.season || cleaned.season || 1;

    const scoredHits = hits.map((hit) => {
        const hitText = normalizeRetryMatchText(hit.name || "");
        let score = 0;
        for (const tok of targetTokens) {
            if (hitText.includes(tok)) score += 10;
        }
        if (data.year && (hit.name || "").includes(String(data.year))) score += 5;
        const isHitSeries = /\b(?:season|s\d{1,2}|episodes|batch)\b/i.test(hit.name || "");
        if (data.type === "series" && isHitSeries) score += 6;
        if (data.type === "movie" && !isHitSeries) score += 4;
        return { hit, score };
    })
        .filter(x => x.score >= Math.min(10, targetTokens.length * 5))
        .sort((a, b) => b.score - a.score);

    const candidatesToTry = (scoredHits.length > 0 ? scoredHits.map(x => x.hit) : hits).slice(0, 3);

    for (const candidate of candidatesToTry) {
        try {
            const parsed = await getMediaFormatDetails(candidate.url);
            if (parsed) {
                const candidateFormats: Array<{ qualityKey?: string; linkUrl?: string; resolution?: string; fileSize?: string; label?: string; season?: number; isRecommended?: boolean }> = [];
                if (data.type === "series") {
                    if (data.episode !== undefined && data.episode !== null && Array.isArray(parsed.seriesEpisodes)) {
                        const ep = parsed.seriesEpisodes.find(e => e.episodeNum === data.episode);
                        if (ep?.qualities?.length) {
                            candidateFormats.push(...ep.qualities);
                        }
                    }
                    if (Array.isArray(parsed.seriesBatches) && parsed.seriesBatches.length > 0) {
                        const seasonRegex = new RegExp(`(?:season\\s*0?${targetSeason}\\b|\\bs0?${targetSeason}\\b)`, "i");
                        const seasonMatches = parsed.seriesBatches.filter(b => seasonRegex.test(`${b.label || ""} ${b.qualityKey || ""}`));
                        const pool = seasonMatches.length > 0 ? seasonMatches : parsed.seriesBatches;
                        candidateFormats.push(...pool);
                    }
                } else if (Array.isArray(parsed.movieFormats)) {
                    candidateFormats.push(...parsed.movieFormats);
                }

                // Rank exact size/quality match first, then 720p/recommended
                const rankedFormats = candidateFormats
                    .filter(f => f && (f.linkUrl || f.qualityKey))
                    .sort((a, b) => {
                        const scoreFmt = (f: typeof a) => {
                            let s = 0;
                            if (normWantedSize && normalizeRetryMatchText(f.fileSize || f.label || "").includes(normWantedSize)) s += 30;
                            if (data.quality && normalizeRetryMatchText(f.resolution || f.label || "").includes(normalizeRetryMatchText(data.quality))) s += 15;
                            if (/720p/i.test(f.resolution || f.label || "")) s += 6;
                            if (f.isRecommended) s += 4;
                            return s;
                        };
                        return scoreFmt(b) - scoreFmt(a);
                    });

                for (const fmt of rankedFormats.slice(0, 3)) {
                    try {
                        const resolved = await resolveSpecificFormatLink(candidate.url, fmt.qualityKey, fmt.linkUrl);
                        if (resolved.servers && resolved.servers.length > 0) {
                            data.targetUrl = candidate.url;
                            data.qualityKey = fmt.qualityKey || data.qualityKey;
                            data.linkUrl = fmt.linkUrl || data.linkUrl;
                            data.servers = resolved.servers;
                            updateDB(data.requestId, { jobMeta: buildPersistedJobMeta(data) }).catch(() => {});
                            console.log(`[WORKER RECOVERY] Recovered ${resolved.servers.length} CDN server(s) from "${candidate.name}"`);
                            return resolved.servers;
                        }
                    } catch {}
                }
            }

            // Full page fallback via getDownloadLinks + selectBest720pQuality
            const fullDetails = await getDownloadLinks(candidate.url);
            const best = selectBest720pQuality(fullDetails);
            if (best) {
                let recoveredServers = best.servers || [];
                if (best.isEpisodeList && best.episodes && best.episodes.length > 0) {
                    const ep = data.episode ? best.episodes.find(e => e.episodeNum === data.episode) : best.episodes[0];
                    recoveredServers = ep ? ep.servers : best.episodes[0].servers;
                }
                if (recoveredServers.length > 0) {
                    data.targetUrl = candidate.url;
                    data.qualityKey = best.qualityKey || data.qualityKey;
                    data.servers = recoveredServers;
                    updateDB(data.requestId, { jobMeta: buildPersistedJobMeta(data) }).catch(() => {});
                    console.log(`[WORKER RECOVERY] Recovered ${recoveredServers.length} fallback server(s) from "${candidate.name}"`);
                    return recoveredServers;
                }
            }
        } catch (err: any) {
            console.warn(`[WORKER RECOVERY] Candidate "${candidate.name}" failed: ${err?.message}`);
        }
    }

    return [];
}

export function createDownloadWorker() {
    console.log("[QUEUE] High-speed HTTP direct download worker initialized");

    // Handle pending downloads from DB on startup
    setTimeout(async () => {
        try {
            const pending = await db.select().from(schema.downloads).where(
                or(eq(schema.downloads.status, "downloading"), eq(schema.downloads.status, "queued"))
            );
            for (const row of pending) {
                console.log(`[QUEUE STARTUP] Resetting interrupted in-flight download "${row.title}" (ID: ${row.requestId})...`);
                await db.update(schema.downloads)
                    .set({
                        status: "failed",
                        error: "Interrupted by server restart. Please click Download again.",
                        speed: "0 MB/s",
                        updatedAt: new Date()
                    })
                    .where(eq(schema.downloads.requestId, row.requestId));
            }
        } catch (e: any) {
            console.log(`[QUEUE STARTUP] Pending job restore notice: ${e?.message || e}`);
        }
    }, 2500);

    downloadQueue.setProcessor(async (job) => {
        const data = job.data;

        try {
            console.log(`[WORKER] Starting download job: "${data.title}" (Type: ${data.type})`);
            await updateDB(data.requestId, { status: "downloading", error: null });

            let cachedServers: DownloadServer[] = [...(data.servers || [])];
            const shouldForceRefresh = Boolean(data.forceReResolve);
            data.forceReResolve = false;
            let servers: DownloadServer[] = shouldForceRefresh ? [] : [...cachedServers];

            // If servers not yet resolved (or forced refresh on Retry) and targetUrl/linkUrl exist, resolve fresh links
            if (servers.length === 0 && (data.targetUrl || data.linkUrl)) {
                if (data.qualityKey || data.linkUrl) {
                    console.log(`[WORKER] Resolving specific format: quality="${data.qualityKey}", url="${data.targetUrl || data.linkUrl}"`);
                    try {
                        const resolved = await resolveSpecificFormatLink(data.targetUrl || "", data.qualityKey, data.linkUrl);
                        servers = resolved.servers;
                        if (!data.fileSize && resolved.fileSize) {
                            data.fileSize = resolved.fileSize;
                            updateDB(data.requestId, { fileSize: resolved.fileSize }).catch(() => {});
                        }
                    } catch (err: any) {
                        console.warn(`[WORKER] Fast format resolve warning: ${err.message}`);
                    }
                }

                if (servers.length === 0 && data.targetUrl) {
                    console.log(`[WORKER] Falling back to full download link resolution for: ${data.targetUrl}`);
                    try {
                        const details = await getDownloadLinks(data.targetUrl, shouldForceRefresh);
                        const quality = selectBest720pQuality(details);
                        if (quality) {
                            if (quality.isEpisodeList && quality.episodes && quality.episodes.length > 0) {
                                const ep = data.episode ? quality.episodes.find(e => e.episodeNum === data.episode) : quality.episodes[0];
                                servers = ep ? ep.servers : quality.episodes[0].servers;
                            } else {
                                servers = quality.servers;
                            }
                        }
                    } catch (err: any) {
                        console.warn(`[WORKER] Full link resolution warning: ${err.message}`);
                    }
                }
            }

            // If a single direct downloadUrl was given and no fresh resolution succeeded yet
            if (servers.length === 0 && !shouldForceRefresh && data.downloadUrl) {
                servers = [{
                    server_name: "Direct CDN Server",
                    server_type: "💾 Direct Fast CDN",
                    download_url: data.downloadUrl,
                    file_size: data.fileSize
                }];
            }

            // Auto-recover from enabled scrapers if no links exist (e.g. retried after restart or expired URLs)
            let ranScraperRecovery = false;
            if (servers.length === 0) {
                ranScraperRecovery = true;
                servers = await recoverServersViaScraperSearch(data);
            }

            // Last resort: use previously cached servers or direct downloadUrl if search recovery failed
            if (servers.length === 0 && cachedServers.length > 0) {
                servers = cachedServers;
            } else if (servers.length === 0 && data.downloadUrl) {
                servers = [{
                    server_name: "Direct CDN Server",
                    server_type: "💾 Direct Fast CDN",
                    download_url: data.downloadUrl,
                    file_size: data.fileSize
                }];
            }

            if (servers.length > 0) {
                data.servers = servers;
                updateDB(data.requestId, { jobMeta: buildPersistedJobMeta(data) }).catch(() => {});
            }

            if (servers.length === 0) {
                throw new Error(`Could not find working upstream download links for "${data.title}". Try selecting another quality or release from Media Catalog.`);
            }

            // 1. Strict series detection: preserve series classification and check archives/keywords
            const hasArchiveExt = Boolean(data.fileName && /\.(?:zip|rar|tar|gz)$/i.test(data.fileName)) ||
                                  Boolean(data.downloadUrl && /\.(?:zip|rar|tar|gz)(?:\?|$)/i.test(data.downloadUrl));
            const hasSeriesKeywords = /\b(?:season\s*\d{1,2}|s\d{1,2}[-._\s]*e\d{1,3}|ep(?:isode)?\s*\d{1,3}|full\s*batch|full\s*season|batch\s*pack|all\s*episodes|oad|ova|specials?)\b/i.test(
                `${data.title || ""} ${data.cleanTitle || ""} ${data.fileName || ""}`
            );
            const isExplicitSeries = (data.type === "series" ||
                                     (data.type as string) === "tv" ||
                                     (data.type as string) === "show" ||
                                     Boolean(data.isBatchPack) ||
                                     (data.season !== undefined && data.season !== null && data.type !== "movie") ||
                                     (data.episode !== undefined && data.episode !== null && data.type !== "movie") ||
                                     hasArchiveExt ||
                                     (hasSeriesKeywords && data.type !== "movie"));

            let isBatch = Boolean(data.isBatchPack || hasArchiveExt);
            let mediaType: "movie" | "series" = isExplicitSeries ? "series" : (data.type === "series" ? "series" : "movie");

            // Determine target download file path using clean metadata
            let cleanTitle: string = data.cleanTitle || data.title || "Media";
            let cleanYear = data.year && /^\d{4}$/.test(String(data.year).trim()) ? String(data.year).trim() : undefined;
            let cleanSeason = data.season !== undefined && data.season !== null ? data.season : 1;
            let cleanEpisode = data.episode;

            // ALWAYS use the AI cleaner harness to resolve canonical TMDB/IMDb title and release year
            const rawNameToParse = [cleanTitle, cleanYear, data.fileName].filter(Boolean).join(" ");
            const aiMeta = await parseMediaWithAI(rawNameToParse);
            if (aiMeta && aiMeta.title && aiMeta.title !== "Unknown Media") {
                cleanTitle = aiMeta.title;
                if (aiMeta.year) cleanYear = aiMeta.year;

                if (data.type === "movie" && !hasArchiveExt) {
                    // Explicit movie requests must ALWAYS remain in movie folder
                    mediaType = "movie";
                    cleanSeason = 1;
                    cleanEpisode = undefined;
                    isBatch = false;
                } else if (isExplicitSeries || mediaType === "series") {
                    // NEVER allow a series to be downgraded to a movie
                    mediaType = "series";
                    if (aiMeta.season !== undefined && aiMeta.season !== null && data.season === undefined) cleanSeason = aiMeta.season;
                    if (aiMeta.episode !== undefined && aiMeta.episode !== null && data.episode === undefined) cleanEpisode = aiMeta.episode;
                    if (aiMeta.isBatch) isBatch = true;
                } else {
                    if (aiMeta.type === "series" || aiMeta.isBatch) {
                        mediaType = "series";
                        if (aiMeta.season !== undefined && aiMeta.season !== null) cleanSeason = aiMeta.season;
                        if (aiMeta.episode !== undefined && aiMeta.episode !== null) cleanEpisode = aiMeta.episode;
                        if (aiMeta.isBatch) isBatch = true;
                    } else {
                        mediaType = "movie";
                    }
                }
            }

            // Final safeguard: Archive files (.zip, .rar, etc.) are always series batch packs
            if (hasArchiveExt) {
                mediaType = "series";
                isBatch = true;
            }

            let targetPath: string;
            if (mediaType === "series") {
                if (isBatch || cleanEpisode === undefined || cleanEpisode === null) {
                    targetPath = getBatchPackPath(cleanTitle, cleanSeason, data.fileName);
                } else {
                    targetPath = getSeriesPath(cleanTitle, cleanSeason, cleanEpisode, data.fileName);
                }
            } else {
                if (cleanYear && data.year !== cleanYear) {
                    data.year = cleanYear;
                    updateDB(data.requestId, { year: cleanYear }).catch(() => {});
                }
                targetPath = getMoviePath(cleanTitle, cleanYear, data.fileName);
            }

            console.log(`[WORKER] Downloading to destination: ${targetPath}`);

            const signalInfo = activeJobSignals.get(data.requestId) || { paused: false, cancelled: false };
            if (signalInfo.cancelled || signalInfo.paused) {
                console.log(`[WORKER] Job ${signalInfo.paused ? "paused" : "cancelled"} before streaming: "${data.title}"`);
                return;
            }
            activeJobTargetPaths.set(data.requestId, targetPath);
            await updateDB(data.requestId, { downloadPath: targetPath });
            const abortController = signalInfo.abortController || new AbortController();
            signalInfo.abortController = abortController;
            activeJobSignals.set(data.requestId, signalInfo);

            let lastDbUpdateTime = 0;
            const handleDownloadProgress = (prog: DownloadProgress) => {
                const now = Date.now();
                // Update database every 3 seconds to avoid DB write thrashing
                if (now - lastDbUpdateTime >= 3000) {
                    lastDbUpdateTime = now;
                    updateDB(data.requestId, {
                        progress: prog.percent,
                        speed: prog.speed,
                        eta: prog.eta,
                        fileSize: prog.totalStr,
                        downloadPath: targetPath,
                    }).catch(() => {});
                }

                // Broadcast real-time WebSocket progress
                broadcastDownloadProgress(data.requestId, {
                    title: data.title,
                    percent: prog.percent,
                    speed: prog.speed,
                    eta: prog.eta,
                    downloaded: prog.downloadedStr,
                    total: prog.totalStr,
                    status: "downloading"
                });
            };

            let dlResult = await downloadHttpStream(
                servers,
                targetPath,
                handleDownloadProgress,
                abortController.signal,
                { resetStalePartialOnSwitch: shouldForceRefresh }
            );

            // Live failover recovery: if all initial/retried servers failed mid-stream or were dead HTML, search alternate mirrors once before failing
            if (!dlResult.success && !signalInfo.paused && !signalInfo.cancelled && !ranScraperRecovery) {
                const failedUrls = new Set(servers.map(s => s.download_url));
                console.log(`[WORKER RECOVERY] Initial servers failed for "${data.title}" (${dlResult.error}). Searching scrapers for fresh working mirrors...`);
                const fallbackServers = await recoverServersViaScraperSearch(data);
                const freshFallback = fallbackServers.filter(s => s.download_url && !failedUrls.has(s.download_url));
                const nextPool = freshFallback.length > 0 ? freshFallback : fallbackServers;
                if (nextPool.length > 0) {
                    dlResult = await downloadHttpStream(
                        nextPool,
                        targetPath,
                        handleDownloadProgress,
                        abortController.signal,
                        { resetStalePartialOnSwitch: true }
                    );
                }
            }

            activeJobTargetPaths.delete(data.requestId);
            if (!dlResult.success) {
                if (signalInfo.paused || signalInfo.cancelled) {
                    console.log(`[WORKER] Job ${signalInfo.paused ? "paused" : "cancelled"}: "${data.title}"`);
                    return;
                }
                throw new Error(dlResult.error || "Streaming download failed");
            }

            if (signalInfo.cancelled || signalInfo.paused) {
                console.log(`[WORKER] Job ${signalInfo.paused ? "paused" : "cancelled"} after streaming: "${data.title}"`);
                return;
            }

            // Mark completed in database
            await updateDB(data.requestId, {
                status: "completed",
                progress: 100,
                speed: "0 MB/s",
                eta: "0s",
                downloadPath: targetPath,
                fileSize: formatBytes(dlResult.totalBytes),
                error: null
            });

            broadcastDownloadComplete(data.requestId, {
                title: data.title,
                type: data.type,
                path: targetPath,
                success: true
            });

            // Proactively notify media manager that a new download finished
            try {
                const mediaManagerUrl = process.env.MEDIA_MANAGER_URL || "http://localhost:5687";
                fetch(`${mediaManagerUrl}/api/media/analyze`).catch(() => {});
            } catch {}

            // Trigger Jellyfin library refresh so new media is immediately scanned
            try {
                const { refreshJellyfinLibrary } = await import("../../common/jellyfin/client.js");
                await refreshJellyfinLibrary();
            } catch (jfErr: any) {
                console.warn("[WORKER] Jellyfin refresh warning:", jfErr?.message);
            }

            // Check if this download is tied to a Flick request and deliver inlibrary webhook
            let flickId = data.flickRequestId;
            if (!flickId) {
                try {
                    const [dbRow] = await db.select({ flickRequestId: schema.downloads.flickRequestId })
                        .from(schema.downloads)
                        .where(eq(schema.downloads.requestId, data.requestId))
                        .limit(1);
                    if (dbRow?.flickRequestId) {
                        flickId = dbRow.flickRequestId;
                    }
                } catch {}
            }

            if (!flickId && data.cleanTitle) {
                try {
                    const candidateReqs = await db.select().from(schema.requestedMedia)
                        .where(eq(schema.requestedMedia.title, data.cleanTitle))
                        .limit(1);
                    if (candidateReqs && candidateReqs.length > 0 && candidateReqs[0].flickRequestId) {
                        flickId = candidateReqs[0].flickRequestId;
                    }
                } catch {}
            }

            if (flickId) {
                try {
                    const { notifyFlickWebhook } = await import("../flick/webhook.js");
                    await notifyFlickWebhook({
                        id: flickId,
                        status: "inlibrary",
                        note: `Import complete! "${data.title}" is ready to watch on Jellyfin.`,
                    });
                    await db.update(schema.requestedMedia).set({
                        status: "inlibrary",
                        note: `Imported to library: ${data.title}`,
                        updatedAt: new Date(),
                    }).where(eq(schema.requestedMedia.flickRequestId, flickId));
                    console.log(`[WORKER] Delivered "inlibrary" webhook to Flick for request ${flickId}`);
                } catch (webhookErr: any) {
                    console.warn(`[WORKER] Flick inlibrary webhook error:`, webhookErr?.message);
                }
            }

            console.log(`[WORKER] Successfully completed download for "${data.title}" -> ${targetPath}`);

        } catch (err: any) {
            const errorMsg = err?.message || String(err);
            console.error(`[WORKER] Job error for "${data.title}":`, errorMsg);

            await updateDB(data.requestId, {
                status: "failed",
                error: errorMsg
            });

            broadcastDownloadComplete(data.requestId, {
                title: data.title,
                type: data.type,
                path: "",
                success: false,
                error: errorMsg
            });
        }
    });
}
