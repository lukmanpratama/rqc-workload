CREATE TABLE "md_areas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	CONSTRAINT "md_areas_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "md_buildings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	CONSTRAINT "md_buildings_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "md_calibration_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machine_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"calibration_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "md_calibration_sessions_machine_user_date_uq" UNIQUE("machine_id","user_id","calibration_date")
);
--> statement-breakpoint
CREATE TABLE "md_calibration_slot_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slot_id" uuid NOT NULL,
	"storage_key" varchar(200) NOT NULL,
	"mime_type" varchar(50) NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "md_calibration_slot_photos_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "md_calibration_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"start_time" varchar(5) NOT NULL,
	"end_time" varchar(5) NOT NULL,
	"started_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"acrylic" varchar(10),
	"ferrous" varchar(10),
	"ferrous_acrylic" varchar(10),
	"non_ferrous" varchar(10),
	"conditional_machine" varchar(10),
	"remarks" text DEFAULT '' NOT NULL,
	CONSTRAINT "md_calibration_slots_session_number_uq" UNIQUE("session_id","number")
);
--> statement-breakpoint
CREATE TABLE "md_cells" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	CONSTRAINT "md_cells_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "md_machines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"serial_number" varchar(100) NOT NULL,
	"qr_code" varchar(255) NOT NULL,
	"type_mesin" varchar(100) NOT NULL,
	"building_id" uuid NOT NULL,
	"cell_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	CONSTRAINT "md_machines_serial_number_unique" UNIQUE("serial_number"),
	CONSTRAINT "md_machines_qr_code_unique" UNIQUE("qr_code")
);
--> statement-breakpoint
ALTER TABLE "md_calibration_sessions" ADD CONSTRAINT "md_calibration_sessions_machine_id_md_machines_id_fk" FOREIGN KEY ("machine_id") REFERENCES "public"."md_machines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "md_calibration_sessions" ADD CONSTRAINT "md_calibration_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "md_calibration_slot_photos" ADD CONSTRAINT "md_calibration_slot_photos_slot_id_md_calibration_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."md_calibration_slots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "md_calibration_slots" ADD CONSTRAINT "md_calibration_slots_session_id_md_calibration_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."md_calibration_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "md_machines" ADD CONSTRAINT "md_machines_building_id_md_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."md_buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "md_machines" ADD CONSTRAINT "md_machines_cell_id_md_cells_id_fk" FOREIGN KEY ("cell_id") REFERENCES "public"."md_cells"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "md_machines" ADD CONSTRAINT "md_machines_area_id_md_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."md_areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "md_calibration_slot_photos_slot_idx" ON "md_calibration_slot_photos" USING btree ("slot_id");--> statement-breakpoint
CREATE INDEX "md_calibration_slots_session_idx" ON "md_calibration_slots" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "md_machines_serial_number_idx" ON "md_machines" USING btree ("serial_number");
--> statement-breakpoint
INSERT INTO "md_buildings" ("name") VALUES
	('Factory 1'),
	('Factory 2'),
	('Factory 3'),
	('Factory 4'),
	('Bottom 1'),
	('Bottom 2'),
	('Inhouse'),
	('FGWH')
ON CONFLICT ("name") DO NOTHING;
--> statement-breakpoint
INSERT INTO "md_areas" ("name") VALUES
	('Assembly'),
	('Gramasi'),
	('Hotpress'),
	('Stockfitt'),
	('Buffing'),
	('FG Loading In'),
	('FG Loading Out')
ON CONFLICT ("name") DO NOTHING;