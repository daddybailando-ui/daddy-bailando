import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/** PRD section 10: all tables have id (uuid), created_at and updated_at. Money is cents plus currency. */
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date());

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const songStatus = pgEnum("song_status", ["draft", "scheduled", "published"]);
/** A single belongs on the public lists. An album track belongs on its album page (FR-LIB-01, FR-HOME-08). */
export const catalogueRoleKind = pgEnum("catalogue_role", ["single", "album_track"]);
export const endingType = pgEnum("ending_type", ["fade", "cold"]);
export const orderStatus = pgEnum("order_status", [
  "created",
  "paid",
  "failed",
  "refunded",
  "disputed",
]);
export const paymentProvider = pgEnum("payment_provider", ["stripe", "paypal"]);
export const accountRole = pgEnum("account_role", ["listener", "admin", "station"]);
export const requestStatus = pgEnum("request_status", [
  "new",
  "replied",
  "approved",
  "declined",
  "closed",
]);
export const jobStatus = pgEnum("job_status", ["queued", "running", "done", "failed"]);
export const notifyPurpose = pgEnum("notify_purpose", ["plans", "release", "newsletter"]);

export const songs = pgTable(
  "songs",
  {
    id: id(),
    slug: text("slug").notNull(),
    catalogueId: text("catalogue_id").notNull(),
    title: text("title").notNull(),
    status: songStatus("status").default("draft").notNull(),
    releaseAt: timestamp("release_at", { withTimezone: true }),
    style: text("style").notNull(),
    mood: text("mood"),
    language: text("language").default("en").notNull(),
    lengthSeconds: integer("length_seconds").default(0).notNull(),
    story: text("story"),
    lyrics: text("lyrics"),
    productionType: text("production_type"),
    isrc: text("isrc"),
    explicit: boolean("explicit").default(false).notNull(),
    introSeconds: integer("intro_seconds"),
    endingType: endingType("ending_type"),
    coverKey: text("cover_key"),
    originalKey: text("original_key"),
    streamKey: text("stream_key"),
    previewKey: text("preview_key"),
    peaksKey: text("peaks_key"),
    /** Download masters per format with title, artist, ISRC and cover embedded (FR-SHOP-15). */
    masterKeys: jsonb("master_keys").$type<Record<string, string>>().default(sql`'{}'::jsonb`).notNull(),
    /** Integrated loudness of the original in LUFS, measured by the audio worker. */
    loudnessLufs: real("loudness_lufs"),
    priceCents: integer("price_cents").default(129).notNull(),
    formats: text("formats").array().default(sql`ARRAY['m4a','mp3']::text[]`).notNull(),
    cdPriceCents: integer("cd_price_cents"),
    featured: boolean("featured").default(false).notNull(),
    rightsConfirmed: boolean("rights_confirmed").default(false).notNull(),
    rightsDocumentKey: text("rights_document_key"),
    rightsHolder: text("rights_holder"),
    youtubeId: text("youtube_id"),
    /** FR-SONG-17: a song can have versions (edit, extended, discofox and so on). */
    versionLabel: text("version_label"),
    parentSongId: uuid("parent_song_id").references((): AnyPgColumn => songs.id, {
      onDelete: "set null",
    }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    /** Public lists show singles. Album tracks stay on the album page, including when all versions is on. */
    catalogueRole: catalogueRoleKind("catalogue_role").default("single").notNull(),
    /** Postgres full-text vector over title (A), style (B) and lyrics (C). */
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(style, '')), 'B') || setweight(to_tsvector('simple', coalesce(lyrics, '')), 'C')`,
    ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("songs_slug_key").on(t.slug),
    uniqueIndex("songs_catalogue_id_key").on(t.catalogueId),
    index("songs_status_release_idx").on(t.status, t.releaseAt),
    index("songs_parent_idx").on(t.parentSongId),
    index("songs_search_idx").using("gin", t.searchVector),
    index("songs_title_trgm_idx").using("gin", sql`${t.title} gin_trgm_ops`),
    index("songs_style_trgm_idx").using("gin", sql`${t.style} gin_trgm_ops`),
  ],
);

export const songCredits = pgTable("song_credits", {
  id: id(),
  songId: uuid("song_id")
    .notNull()
    .references(() => songs.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  name: text("name").notNull(),
  position: integer("position").default(0).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const platformLinks = pgTable(
  "platform_links",
  {
    id: id(),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    url: text("url").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("platform_links_song_platform_key").on(t.songId, t.platform)],
);

export const collections = pgTable(
  "collections",
  {
    id: id(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    coverKey: text("cover_key"),
    description: text("description"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("collections_slug_key").on(t.slug)],
);

export const collectionSongs = pgTable(
  "collection_songs",
  {
    id: id(),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    position: integer("position").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("collection_songs_key").on(t.collectionId, t.songId)],
);

export const shortLinks = pgTable(
  "short_links",
  {
    id: id(),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    visits: integer("visits").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("short_links_code_key").on(t.code), uniqueIndex("short_links_song_key").on(t.songId)],
);

export const shortLinkVisits = pgTable("short_link_visits", {
  id: id(),
  shortLinkId: uuid("short_link_id")
    .notNull()
    .references(() => shortLinks.id, { onDelete: "cascade" }),
  /** qr, radio, youtube or other, from the address parameter. */
  source: text("source").default("other").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    /** Supabase auth.users id. Only name, email and picture are stored; no passwords. */
    authUserId: uuid("auth_user_id"),
    email: text("email").notNull(),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    locale: text("locale").default("en").notNull(),
    role: accountRole("role").default("listener").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("accounts_auth_user_key").on(t.authUserId), index("accounts_email_idx").on(t.email)],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    /** Hash of the private order page token (/orders/[token]). */
    tokenHash: text("token_hash").notNull(),
    email: text("email").notNull(),
    status: orderStatus("status").default("created").notNull(),
    provider: paymentProvider("provider").notNull(),
    providerOrderId: text("provider_order_id").notNull(),
    providerCaptureId: text("provider_capture_id"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").default("EUR").notNull(),
    vatCents: integer("vat_cents").default(0).notNull(),
    albumSlug: text("album_slug"),
    albumTitle: text("album_title"),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    locale: text("locale").default("en").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("orders_token_hash_key").on(t.tokenHash),
    // Decision 5: unique on (provider, provider_capture_id) so one capture never makes two orders.
    uniqueIndex("orders_provider_capture_key").on(t.provider, t.providerCaptureId),
    uniqueIndex("orders_provider_order_key").on(t.provider, t.providerOrderId),
    index("orders_email_idx").on(t.email),
  ],
);

export const orderItems = pgTable("order_items", {
  id: id(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  songId: uuid("song_id")
    .notNull()
    .references(() => songs.id),
  format: text("format").notNull(),
  priceCents: integer("price_cents").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const downloadTokens = pgTable(
  "download_tokens",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id),
    format: text("format").notNull(),
    /** Only the hash of the token is stored. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    downloadsLeft: integer("downloads_left").notNull(),
    revoked: boolean("revoked").default(false).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("download_tokens_hash_key").on(t.tokenHash)],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    provider: paymentProvider("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("webhook_events_key").on(t.provider, t.eventId)],
);

export const playlists = pgTable("playlists", {
  id: id(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  position: integer("position").default(0).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const playlistItems = pgTable(
  "playlist_items",
  {
    id: id(),
    playlistId: uuid("playlist_id")
      .notNull()
      .references(() => playlists.id, { onDelete: "cascade" }),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    position: integer("position").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("playlist_items_key").on(t.playlistId, t.songId)],
);

export const plans = pgTable(
  "plans",
  {
    id: id(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    priceMonthCents: integer("price_month_cents").default(0).notNull(),
    priceYearCents: integer("price_year_cents").default(0).notNull(),
    /** Null means unlimited. All limits live here. */
    playlistLimit: integer("playlist_limit"),
    playlistSongLimit: integer("playlist_song_limit"),
    fullPlay: boolean("full_play").default(false).notNull(),
    adFree: boolean("ad_free").default(false).notNull(),
    downloadDiscountPercent: integer("download_discount_percent").default(0).notNull(),
    features: text("features").array().default(sql`ARRAY[]::text[]`).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("plans_key_key").on(t.key)],
);

export const subscriptions = pgTable("subscriptions", {
  id: id(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  planId: uuid("plan_id")
    .notNull()
    .references(() => plans.id),
  providerSubscriptionId: text("provider_subscription_id").notNull(),
  status: text("status").notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }),
  cancelAt: timestamp("cancel_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const licenceRequests = pgTable("licence_requests", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  organisation: text("organisation"),
  country: text("country").notNull(),
  songIds: uuid("song_ids").array().default(sql`ARRAY[]::uuid[]`).notNull(),
  use: text("use").notNull(),
  territory: text("territory"),
  startDate: text("start_date"),
  message: text("message"),
  status: requestStatus("status").default("new").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const stations = pgTable("stations", {
  id: id(),
  name: text("name").notNull(),
  website: text("website"),
  type: text("type").notNull(),
  country: text("country").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  /** Set when Carl revokes access (FR-IND-12). The row and its play reports stay; the sign-in goes. */
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** FR-IND-11: what a station played and when, sent through the play report form in the station area. */
export const stationPlayReports = pgTable(
  "station_play_reports",
  {
    id: id(),
    stationId: uuid("station_id")
      .notNull()
      .references(() => stations.id, { onDelete: "cascade" }),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    /** Day of broadcast (no time of day is asked for). */
    playedOn: date("played_on", { mode: "string" }).notNull(),
    plays: integer("plays").default(1).notNull(),
    programme: text("programme"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("station_play_reports_station_idx").on(t.stationId, t.playedOn)],
);

export const stationRegistrations = pgTable("station_registrations", {
  id: id(),
  name: text("name").notNull(),
  website: text("website"),
  type: text("type").notNull(),
  country: text("country").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  playlistUrl: text("playlist_url"),
  message: text("message"),
  status: requestStatus("status").default("new").notNull(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const stationDownloads = pgTable(
  "station_downloads",
  {
    id: id(),
    stationId: uuid("station_id")
      .notNull()
      .references(() => stations.id, { onDelete: "cascade" }),
    songIds: uuid("song_ids").array().notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("station_downloads_hash_key").on(t.tokenHash)],
);

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  topic: text("topic").notNull(),
  message: text("message").notNull(),
  orderNumber: text("order_number"),
  status: text("status").default("new").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const notifySignups = pgTable(
  "notify_signups",
  {
    id: id(),
    email: text("email").notNull(),
    purpose: notifyPurpose("purpose").notNull(),
    /** Double opt-in: stays null until the confirmation link is used. */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmTokenHash: text("confirm_token_hash"),
    consentAt: timestamp("consent_at", { withTimezone: true }).defaultNow().notNull(),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    locale: text("locale").default("en").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("notify_signups_key").on(t.email, t.purpose)],
);

export const playEvents = pgTable(
  "play_events",
  {
    id: id(),
    songId: uuid("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    /** Anonymous session id; no personal data. */
    sessionId: text("session_id").notNull(),
    seconds: integer("seconds").notNull(),
    source: text("source"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("play_events_song_created_idx").on(t.songId, t.createdAt)],
);

export const partners = pgTable("partners", {
  id: id(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  description: text("description").notNull(),
  url: text("url").notNull(),
  logoKey: text("logo_key"),
  position: integer("position").default(0).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const settings = pgTable(
  "settings",
  {
    id: id(),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("settings_key_key").on(t.key)],
);

export const pages = pgTable(
  "pages",
  {
    id: id(),
    key: text("key").notNull(),
    locale: text("locale").default("en").notNull(),
    title: text("title"),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("pages_key_locale_key").on(t.key, t.locale)],
);

export const auditLog = pgTable("audit_log", {
  id: id(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  target: text("target"),
  details: jsonb("details"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Status of audio processing jobs shown in admin (FR-ADM-03). */
export const audioJobs = pgTable("audio_jobs", {
  id: id(),
  songId: uuid("song_id")
    .notNull()
    .references(() => songs.id, { onDelete: "cascade" }),
  /** "audio" (preview, stream copy, peaks) or "cover" (320, 640 and 960 px AVIF and WebP). */
  kind: text("kind").default("audio").notNull(),
  /** Storage key of the uploaded source file for this job. */
  payload: text("payload"),
  status: jobStatus("status").default("queued").notNull(),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type SongRow = typeof songs.$inferSelect;
export type NewSongRow = typeof songs.$inferInsert;
export type OrderRow = typeof orders.$inferSelect;
