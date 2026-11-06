ALTER TABLE "audio_jobs" ADD COLUMN "kind" text DEFAULT 'audio' NOT NULL;--> statement-breakpoint
ALTER TABLE "audio_jobs" ADD COLUMN "payload" text;