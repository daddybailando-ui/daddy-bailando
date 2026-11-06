CREATE TABLE "station_play_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"station_id" uuid NOT NULL,
	"song_id" uuid NOT NULL,
	"played_on" date NOT NULL,
	"plays" integer DEFAULT 1 NOT NULL,
	"programme" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stations" ADD COLUMN "revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "station_play_reports" ADD CONSTRAINT "station_play_reports_station_id_stations_id_fk" FOREIGN KEY ("station_id") REFERENCES "public"."stations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "station_play_reports" ADD CONSTRAINT "station_play_reports_song_id_songs_id_fk" FOREIGN KEY ("song_id") REFERENCES "public"."songs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "station_play_reports_station_idx" ON "station_play_reports" USING btree ("station_id","played_on");
--> statement-breakpoint
SELECT public.enable_rls_on_all_tables();
