ALTER TABLE "songs" ALTER COLUMN "price_cents" SET DEFAULT 129;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "album_slug" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "album_title" text;--> statement-breakpoint
UPDATE "songs" SET "price_cents" = 129;