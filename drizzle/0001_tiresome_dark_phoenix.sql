ALTER TABLE "ride_requests" ADD COLUMN "seat_choices" text;--> statement-breakpoint
ALTER TABLE "rides" ADD COLUMN "women_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rides" ADD COLUMN "is_economy" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "gender" text;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "national_id_enc" text;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "national_id_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "student_profiles_national_id_uq" ON "student_profiles" USING btree ("national_id_hash");--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_gender_chk" CHECK ("student_profiles"."gender" IS NULL OR "student_profiles"."gender" IN ('female','male'));