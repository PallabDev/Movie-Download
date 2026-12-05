import {
    pgTable,
    serial,
    varchar,
    text,
    timestamp,
    boolean,
    integer,
    bigint,
    jsonb,
    real,
} from "drizzle-orm/pg-core";

// Users table
export const users = pgTable("users", {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    password: varchar("password", { length: 255 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("user"), // "user" | "admin"
    createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Downloads table
export const downloads = pgTable("downloads", {
    id: serial("id").primaryKey(),
    requestId: varchar("request_id", { length: 100 }).notNull().unique(),
    title: varchar("title", { length: 500 }).notNull(),
    year: varchar("year", { length: 10 }),
    type: varchar("type", { length: 20 }).notNull(), // "movie" | "series"
    status: varchar("status", { length: 30 }).notNull().default("pending"),
    // pending | analyzing | searching | clicking | downloading | completed | failed | skipped
    quality: varchar("quality", { length: 20 }),
    fileSize: varchar("file_size", { length: 50 }),
    downloadPath: text("download_path"),
    season: integer("season"),
    episode: integer("episode"),
    totalEpisodes: integer("total_episodes"),
    jellyfinExists: boolean("jellyfin_exists").default(false),
    error: text("error"),
    progress: integer("progress").default(0), // 0-100
    speed: varchar("speed", { length: 50 }),
    eta: varchar("eta", { length: 50 }),
    requestedBy: integer("requested_by").references(() => users.id, { onDelete: "set null" }),
    flickRequestId: varchar("flick_request_id", { length: 100 }),
    jobMeta: jsonb("job_meta"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Agent memory
export const agentMemory = pgTable("agent_memory", {
    id: serial("id").primaryKey(),
    sessionId: varchar("session_id", { length: 100 }).notNull(),
    role: varchar("role", { length: 20 }).notNull(), // "user" | "ai" | "tool" | "web"
    content: text("content").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Activity logs
export const activityLogs = pgTable("activity_logs", {
    id: serial("id").primaryKey(),
    level: varchar("level", { length: 20 }).notNull(), // "info" | "error" | "warn"
    message: text("message").notNull(),
    source: varchar("source", { length: 50 }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Requested Media Tracking table
export const requestedMedia = pgTable("requested_media", {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 500 }).notNull(),
    type: varchar("type", { length: 20 }).notNull().default("movie"), // "movie" | "series"
    year: varchar("year", { length: 10 }),
    status: varchar("status", { length: 50 }).notNull().default("requested"), // "requested" | "approved" | "downloading" | "inlibrary" | "rejected" | "deleted"
    season: integer("season"),
    episode: integer("episode"),
    metadata: jsonb("metadata"),
    requestedBy: varchar("requested_by", { length: 255 }),
    flickRequestId: varchar("flick_request_id", { length: 100 }),
    tmdbId: integer("tmdb_id"),
    posterUrl: text("poster_url"),
    overview: text("overview"),
    userEmail: varchar("user_email", { length: 255 }),
    userName: varchar("user_name", { length: 255 }),
    userId: varchar("user_id", { length: 100 }),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// OTT Releases table (Movies & Series across Bollywood, Tollywood, South, Hollywood & All)
export const ottReleases = pgTable("ott_releases", {
    id: serial("id").primaryKey(),
    tmdbId: integer("tmdb_id").notNull(),
    mediaType: varchar("media_type", { length: 20 }).default("movie").notNull(), // "movie" | "series"
    title: varchar("title", { length: 500 }).notNull(),
    originalTitle: varchar("original_title", { length: 500 }),
    originalLanguage: varchar("original_language", { length: 10 }).notNull(), // "hi" | "ta" | "te" | "ml" | "kn" | "bn" | "en"
    industry: varchar("industry", { length: 50 }).notNull(), // "Bollywood" | "Tollywood" | "Kollywood" | "Mollywood" | "Sandalwood" | "Hollywood" | "Bengali"
    releaseDate: varchar("release_date", { length: 20 }), // e.g. "2026-09-03"
    ottReleaseDate: varchar("ott_release_date", { length: 20 }), // exact OTT streaming release date
    year: varchar("year", { length: 10 }),
    overview: text("overview"),
    posterUrl: text("poster_url"),
    backdropUrl: text("backdrop_url"),
    rating: real("rating").default(0),
    voteCount: integer("vote_count").default(0),
    popularity: real("popularity").default(0),
    providers: jsonb("providers"), // array of { id, name, logoUrl, type }
    trailerKey: varchar("trailer_key", { length: 100 }), // YouTube video ID e.g. "dQw4w9WgXcQ"
    jellyfinExists: boolean("jellyfin_exists").default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Scraper Sources table
export const scraperSources = pgTable("scraper_sources", {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    type: varchar("type", { length: 50 }).notNull().default("custom"), // "hdhub4u" | "modlist" | "vegamovies" | "custom"
    baseUrl: text("base_url").notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    priority: integer("priority").default(1).notNull(),
    headers: jsonb("headers"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Shareable Removal Links (Admin creates link so Mods can mark movies/shows for removal)
export const removalShareLinks = pgTable("removal_share_links", {
    id: serial("id").primaryKey(),
    token: varchar("token", { length: 64 }).notNull().unique(),
    title: varchar("title", { length: 255 }).notNull(),
    note: text("note"),
    createdBy: integer("created_by").notNull(),
    createdByName: varchar("created_by_name", { length: 255 }),
    isActive: boolean("is_active").default(true).notNull(),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Physical Library Deletion Queue & Mod Marks (approved by Admin with 10s cancellation timer)
export const libraryDeletionRequests = pgTable("library_deletion_requests", {
    id: serial("id").primaryKey(),
    shareLinkId: integer("share_link_id"),
    jellyfinId: varchar("jellyfin_id", { length: 120 }),
    title: varchar("title", { length: 500 }).notNull(),
    mediaType: varchar("media_type", { length: 20 }).notNull().default("movie"), // "movie" | "series"
    year: varchar("year", { length: 10 }),
    tmdbId: integer("tmdb_id"),
    physicalPath: text("physical_path").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).default(0),
    sizeStr: varchar("size_str", { length: 50 }),
    reason: text("reason"),
    status: varchar("status", { length: 30 }).notNull().default("pending"), // "pending" | "scheduled" | "deleting" | "deleted" | "cancelled" | "rejected" | "failed"
    requestedBy: integer("requested_by"),
    requestedByName: varchar("requested_by_name", { length: 255 }),
    requestedByEmail: varchar("requested_by_email", { length: 255 }),
    approvedBy: integer("approved_by"),
    approvedByName: varchar("approved_by_name", { length: 255 }),
    batchId: varchar("batch_id", { length: 64 }),
    scheduledDeleteAt: timestamp("scheduled_delete_at"),
    deletedAt: timestamp("deleted_at"),
    freedBytes: bigint("freed_bytes", { mode: "number" }).default(0),
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});


