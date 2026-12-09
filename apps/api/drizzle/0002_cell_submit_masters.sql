CREATE TABLE "defect_masters" (
	"id" serial PRIMARY KEY NOT NULL,
	"area" varchar(50) NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	CONSTRAINT "defect_masters_area_name_uq" UNIQUE("area","name")
);
--> statement-breakpoint
CREATE TABLE "po_masters" (
	"id" serial PRIMARY KEY NOT NULL,
	"po_number" varchar(30) NOT NULL,
	"article" varchar(30) NOT NULL,
	"model" varchar(100) NOT NULL,
	"destination" varchar(100) NOT NULL,
	"factory_code" varchar(10) DEFAULT '' NOT NULL,
	"cell_code" varchar(20) DEFAULT '' NOT NULL,
	CONSTRAINT "po_masters_po_article_uq" UNIQUE("po_number","article")
);
--> statement-breakpoint
ALTER TABLE "daily_cell_checks" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
-- Checklist yang sudah dikirim sebelum ada kirim per Cell: semua Cell-nya ikut terkirim.
UPDATE "daily_cell_checks" AS c SET "submitted_at" = d."submitted_at"
FROM "daily_checklists" AS d
WHERE d."id" = c."daily_checklist_id" AND d."status" = 'SUBMITTED';--> statement-breakpoint
CREATE INDEX "po_masters_cell_code_idx" ON "po_masters" USING btree ("cell_code");