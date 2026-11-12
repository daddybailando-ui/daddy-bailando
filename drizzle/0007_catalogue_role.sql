CREATE TYPE "public"."catalogue_role" AS ENUM('single', 'album_track');--> statement-breakpoint
ALTER TABLE "songs" ADD COLUMN "catalogue_role" "catalogue_role" DEFAULT 'single' NOT NULL;--> statement-breakpoint
UPDATE "songs" AS song
SET "catalogue_role" = 'album_track'
WHERE EXISTS (
  SELECT 1 FROM "collection_songs" member
  JOIN "collections" album ON album."id" = member."collection_id"
  WHERE member."song_id" = song."id" AND album."slug" <> 'singles'
)
AND NOT EXISTS (
  SELECT 1 FROM "collection_songs" member
  JOIN "collections" single_collection ON single_collection."id" = member."collection_id"
  WHERE member."song_id" = song."id" AND single_collection."slug" = 'singles'
);--> statement-breakpoint
UPDATE "songs" SET "title" = 'This Is Love (Vocal Mix)' WHERE "title" = 'This is Love (Vocal Mix)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'Come and Dance with Me (Love in Bloom Edit)' WHERE "title" = 'Come and Dance with me (Love in Bloom Edit)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'Halloween Is Love (Moonlight Dance Edit)' WHERE "title" = 'Halloween is Love (Moonlight Dance Edit)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'This Is Love (Smooth Reggae Mix)' WHERE "title" = 'This is Love (Smooth Reggae Mix)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'I Can Dance (Radio Edit)' WHERE "title" = 'I can dance (Radio Edit)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'My China Lady (Disco Fox Edition)' WHERE "title" = 'My China Lady (Discofox Edition)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'I Cry for You (Two Hearts Apart Edit I)' WHERE "title" = 'I Cry for You (Two Hearts Apart Edit)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'Halloween Is Love (Spooky Dance Edit)' WHERE "title" = 'Halloween is love(Spooky Dance Edit)';--> statement-breakpoint
UPDATE "songs" SET "title" = 'Let''s Dance Reggae (Reggae Edit)' WHERE replace(replace("title", U&'\2019', ''''), ',', '') = 'Let''s Dance Reggae (Reggae Edit)';--> statement-breakpoint
INSERT INTO "collection_songs" ("collection_id", "song_id", "position")
SELECT album."id", song."id", track."position"
FROM (VALUES
  ('My China Lady (Disco Fox Edition)'::text, 3),
  ('Let''s Dance Reggae (Reggae Edit)'::text, 6),
  ('I Cry for You (Two Hearts Apart Edit I)'::text, 7),
  ('Halloween Is Love (Spooky Dance Edit)'::text, 13)
) AS track("title", "position")
JOIN "songs" song ON song."title" = track."title"
JOIN "collections" album ON album."slug" = 'bailando-27-daddy-bailando-2026'
ON CONFLICT ("collection_id", "song_id") DO UPDATE SET "position" = EXCLUDED."position";--> statement-breakpoint
UPDATE "songs" SET "catalogue_role" = 'album_track'
WHERE "title" IN (
  'My China Lady (Disco Fox Edition)',
  'Let''s Dance Reggae (Reggae Edit)',
  'I Cry for You (Two Hearts Apart Edit I)',
  'Halloween Is Love (Spooky Dance Edit)',
  'Ding ding dong, this is my song (Neuafnahme 27)'
);--> statement-breakpoint
UPDATE "songs" AS child
SET "catalogue_role" = 'album_track'
FROM "songs" AS parent
WHERE child."parent_song_id" = parent."id"
  AND parent."catalogue_role" = 'album_track';
