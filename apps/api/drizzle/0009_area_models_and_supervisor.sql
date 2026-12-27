ALTER TABLE "checklist_items" ADD COLUMN "supervisor" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_cell_checks" ADD COLUMN "area_models" jsonb DEFAULT '{}'::jsonb NOT NULL;